import assert from 'node:assert/strict';

import type { D1Database } from '@cloudflare/workers-types';
import { Effect } from 'effect';
import { expect, test, vi } from 'vitest';

import { createD1Platform } from '../__tests__/d1';
import { toLayer } from '../db/connect';
import { MIGRATIONS } from '../db/migrate';
import { rebuildD1 } from '../db/migrations/7-optional-decision-jurisdiction';
import { c15tInstance } from '../instance';
import { createMigrator } from '../migrator';
import type { D1Database as BackendD1Database } from '../sql/d1';

const apiKey = 'c15t-local-d1-test-key';

const setup = async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;

	try {
		const migrator = createMigrator({
			db,
			dialect: 'd1',
		});

		try {
			await migrator.apply();
		} finally {
			await migrator.dispose();
		}

		return { db, platform };
	} catch (error) {
		await platform.dispose();
		throw error;
	}
};

const instance = (db: BackendD1Database, tenantId: string) =>
	c15tInstance({
		apiKeys: [apiKey],
		basePath: '/api/c15t',
		database: {
			db,
			dialect: 'd1',
		},
		tenantId,
	});

type Instance = ReturnType<typeof instance>;

const request = async (
	app: Instance,
	method: string,
	path: string,
	body: Record<string, unknown>,
	authenticated = true
) => {
	const headers: Record<string, string> = {
		'Content-Type': 'application/json',
	};

	if (authenticated) {
		headers.Authorization = `Bearer ${apiKey}`;
	}

	const response = await app.handler(
		new Request(`http://localhost/api/c15t${path}`, {
			body: JSON.stringify(body),
			headers,
			method,
		})
	);

	return {
		body: await response.json(),
		status: response.status,
	};
};

const patch = (
	app: Instance,
	subjectId: string,
	externalId: string,
	authenticated = true
) =>
	request(
		app,
		'PATCH',
		`/subjects/${subjectId}`,
		{ externalId, identityProvider: 'external' },
		authenticated
	);

test('D1: a resolved client layer migrates a fresh database', async () => {
	const platform = await createD1Platform();
	const db = platform.env.CONSENT_DB;
	const migrator = createMigrator(toLayer({ db, dialect: 'd1' }));
	try {
		const plan = await migrator.plan();
		assert.ok(plan.pending.length > 0);
		const applied = await migrator.apply();
		assert.deepEqual(applied.pending, plan.pending);
		assert.deepEqual((await migrator.plan()).pending, []);
	} finally {
		await migrator.dispose();
		await platform.dispose();
	}
});

test('D1: identity, tenants and audit rollback', async () => {
	const { db, platform } = await setup();

	try {
		const a = instance(db, 'tenant-A');
		const b = instance(db, 'tenant-B');

		const subjectId = 'sub_2jv6z8n4qB';

		// Link a verified identity.
		assert.equal((await patch(a, subjectId, 'alice')).status, 200);

		// Repeating the same link must not write another audit row.
		assert.equal((await patch(a, subjectId, 'alice')).status, 200);

		const auditCount = await db
			.prepare(`
      SELECT COUNT(*) AS total
      FROM auditLog
      WHERE subjectId = ?
        AND tenantId = 'tenant-A'
    `)
			.bind(subjectId)
			.first<{ total: number }>();

		assert.equal(auditCount?.total, 1);

		// An unauthenticated request cannot replace a verified identity.
		const forbidden = await patch(a, subjectId, 'attacker', false);

		assert.equal(forbidden.status, 409);

		// Another tenant cannot reuse this subjectId.
		const crossTenant = await patch(b, subjectId, 'bob');

		assert.equal(crossTenant.status, 409);

		expect(crossTenant.body).toMatchObject({
			cause: { code: 'SUBJECT_CONFLICT' },
		});

		const row = await db
			.prepare(`
      SELECT tenantId, externalId, verifiedExternalId
      FROM subject
      WHERE id = ?
    `)
			.bind(subjectId)
			.first<{
				tenantId: string;
				externalId: string;
				verifiedExternalId: string;
			}>();

		assert.equal(row?.tenantId, 'tenant-A');
		assert.equal(row?.externalId, 'alice');
		assert.equal(row?.verifiedExternalId, 'alice');

		// Make the audit insert fail and check that the subject creation is
		// rolled back with it.
		const rollbackId = 'sub_2jv6z8n4qD';

		await db
			.prepare(`
      CREATE TRIGGER reject_identity_audit
      BEFORE INSERT ON auditLog
      WHEN NEW.subjectId = 'sub_2jv6z8n4qD'
      BEGIN
        SELECT RAISE(ABORT, 'forced identity audit failure');
      END
    `)
			.run();

		const failed = await patch(a, rollbackId, 'must-not-be-saved');

		assert.equal(failed.status, 500);

		const nonexistent = await db
			.prepare(`
      SELECT id FROM subject WHERE id = ?
    `)
			.bind(rollbackId)
			.first();

		assert.equal(nonexistent, null);

		const orphanAudit = await db
			.prepare(`
      SELECT COUNT(*) AS total
      FROM auditLog
      WHERE subjectId = ?
    `)
			.bind(rollbackId)
			.first<{ total: number }>();

		assert.equal(orphanAudit?.total, 0);
	} finally {
		await platform.dispose();
	}
});

test('D1: legal document activation and rollback', async () => {
	const { db, platform } = await setup();

	try {
		const a = instance(db, 'tenant-A');
		const b = instance(db, 'tenant-B');

		const v1 = {
			effectiveDate: '2026-01-01T00:00:00.000Z',
			hash: 'a'.repeat(64),
			version: '1.0.0',
		};

		const v2 = {
			effectiveDate: '2026-02-01T00:00:00.000Z',
			hash: 'b'.repeat(64),
			version: '2.0.0',
		};

		const v3 = {
			effectiveDate: '2026-03-01T00:00:00.000Z',
			hash: 'c'.repeat(64),
			version: '3.0.0',
		};

		const sync = (app: Instance, release: typeof v1) =>
			request(app, 'PUT', '/legal-documents/terms/current', release);

		const policies = async (tenantId: string) =>
			(
				await db
					.prepare(`
          SELECT id, version, isActive
          FROM consentPolicy
          WHERE tenantId = ?
            AND type = 'terms'
          ORDER BY version
        `)
					.bind(tenantId)
					.all<{
						id: string;
						version: string;
						isActive: number;
					}>()
			).results;

		const activeVersion = (rows: Awaited<ReturnType<typeof policies>>) => {
			const active = rows.filter((row) => row.isActive === 1);
			assert.equal(active.length, 1);
			return active[0]?.version;
		};

		// Publish, then replace.
		assert.equal((await sync(a, v1)).status, 200);
		assert.equal((await sync(a, v2)).status, 200);

		assert.equal(activeVersion(await policies('tenant-A')), '2.0.0');

		// Reactivation is idempotent.
		assert.equal((await sync(a, v1)).status, 200);
		assert.equal((await sync(a, v1)).status, 200);

		const afterRepeat = await policies('tenant-A');

		assert.equal(afterRepeat.length, 2);
		assert.equal(activeVersion(afterRepeat), '1.0.0');

		// Conflicting release metadata.
		const conflict = await sync(a, {
			...v1,
			version: '99.0.0',
		});

		assert.equal(conflict.status, 400);
		expect(conflict.body).toMatchObject({ cause: { code: 'CONFLICT' } });

		// Tenant isolation.
		assert.equal((await sync(b, v2)).status, 200);

		assert.equal(activeVersion(await policies('tenant-A')), '1.0.0');

		assert.equal(activeVersion(await policies('tenant-B')), '2.0.0');

		// Two concurrent publications.
		const concurrent = await Promise.all([sync(a, v2), sync(a, v3)]);

		for (const response of concurrent) {
			assert.equal(response.status, 200);
		}

		const beforeRollback = await policies('tenant-A');

		activeVersion(beforeRollback);
		assert.equal(beforeRollback.length, 3);

		// Block deactivation to check that the batch rolls back.
		await db
			.prepare(`
      CREATE TRIGGER reject_policy_deactivation
      BEFORE UPDATE OF isActive ON consentPolicy
      WHEN OLD.tenantId = 'tenant-A'
        AND OLD.type = 'terms'
        AND OLD.isActive = 1
        AND NEW.isActive = 0
      BEGIN
        SELECT RAISE(ABORT, 'forced policy deactivation failure');
      END
    `)
			.run();

		const failed = await sync(a, {
			effectiveDate: '2026-04-01T00:00:00.000Z',
			hash: 'd'.repeat(64),
			version: '4.0.0',
		});

		assert.equal(failed.status, 500);

		assert.deepEqual(await policies('tenant-A'), beforeRollback);
	} finally {
		await platform.dispose();
	}
});

for (const action of ['INSERT', 'UPDATE OF isActive'] as const) {
	test(`D1: an ignored policy ${action} rolls back the entire replacement`, async () => {
		const { db, platform } = await setup();
		try {
			const app = instance(db, 'tenant-A');
			const sync = (version: string, hash: string) =>
				request(app, 'PUT', '/legal-documents/terms/current', {
					effectiveDate: '2026-01-01T00:00:00.000Z',
					hash: hash.repeat(64),
					version,
				});
			assert.equal((await sync('1.0.0', 'a')).status, 200);
			await db
				.prepare(`
				CREATE TRIGGER skip_policy_write BEFORE ${action} ON consentPolicy
				BEGIN SELECT RAISE(IGNORE); END
			`)
				.run();
			assert.equal((await sync('2.0.0', 'b')).status, 500);
			const rows = await db
				.prepare('SELECT version, isActive FROM consentPolicy')
				.all();
			assert.deepEqual(rows.results, [{ isActive: 1, version: '1.0.0' }]);
		} finally {
			await platform.dispose();
		}
	});
}

test('D1: migration 7 preserves existing data and foreign keys', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;

	try {
		// Minimal fixture of a legacy table that is referenced.
		await db.batch([
			db.prepare(`
        CREATE TABLE runtimePolicyDecision (
          id TEXT PRIMARY KEY,
          jurisdiction TEXT NOT NULL
        )
      `),
			db.prepare(`
        CREATE TABLE consent (
          id TEXT PRIMARY KEY,
          runtimePolicyDecisionId TEXT,
          FOREIGN KEY (runtimePolicyDecisionId)
            REFERENCES runtimePolicyDecision(id)
        )
      `),
			db.prepare(`
        CREATE INDEX idx_decision_jurisdiction
        ON runtimePolicyDecision(jurisdiction)
      `),
			db.prepare(`
        INSERT INTO runtimePolicyDecision
          (id, jurisdiction)
        VALUES ('decision_legacy', 'GDPR')
      `),
			db.prepare(`
        INSERT INTO consent
          (id, runtimePolicyDecisionId)
        VALUES ('consent_legacy', 'decision_legacy')
      `),
		]);

		const before = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			before.results.find((column) => column.name === 'jurisdiction')?.notnull,
			1
		);

		const definition = await db
			.prepare(`
          SELECT sql
          FROM sqlite_master
          WHERE type = 'table'
            AND name = 'runtimePolicyDecision'
        `)
			.first<{ sql: string }>();

		assert.ok(definition?.sql);

		await rebuildD1(db);

		const after = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			after.results.find((column) => column.name === 'jurisdiction')?.notnull,
			0
		);

		const decision = await db
			.prepare(`
        SELECT id, jurisdiction
        FROM runtimePolicyDecision
        WHERE id = 'decision_legacy'
      `)
			.first<{ id: string; jurisdiction: string }>();

		assert.deepEqual(decision, {
			id: 'decision_legacy',
			jurisdiction: 'GDPR',
		});

		const consent = await db
			.prepare(`
        SELECT id, runtimePolicyDecisionId
        FROM consent
        WHERE id = 'consent_legacy'
      `)
			.first<{
				id: string;
				runtimePolicyDecisionId: string;
			}>();

		assert.deepEqual(consent, {
			id: 'consent_legacy',
			runtimePolicyDecisionId: 'decision_legacy',
		});

		const violations = await db.prepare('PRAGMA foreign_key_check').all();

		assert.equal(violations.results.length, 0);

		const index = await db
			.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'index'
          AND name = 'idx_decision_jurisdiction'
      `)
			.first<{ name: string }>();

		assert.equal(index?.name, 'idx_decision_jurisdiction');

		// Check idempotence.
		await rebuildD1(db);

		const count = await db
			.prepare(`
        SELECT COUNT(*) AS total
        FROM runtimePolicyDecision
      `)
			.first<{ total: number }>();

		assert.equal(count?.total, 1);
	} finally {
		await platform.dispose();
	}
});

test('D1: migration 7 rejects conflicting tables without changing data', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;

	try {
		await db.batch([
			db.prepare(`
        CREATE TABLE runtimePolicyDecision (
          id TEXT PRIMARY KEY,
          jurisdiction TEXT NOT NULL
        )
      `),
			db.prepare(`
        CREATE TABLE consent (
          id TEXT PRIMARY KEY,
          runtimePolicyDecisionId TEXT,
          FOREIGN KEY (runtimePolicyDecisionId)
            REFERENCES runtimePolicyDecision(id)
        )
      `),
			db.prepare(`
        INSERT INTO runtimePolicyDecision
        VALUES ('decision_legacy', 'GDPR')
      `),
			db.prepare(`
        INSERT INTO consent
        VALUES ('consent_legacy', 'decision_legacy')
      `),
			db.prepare(`
        CREATE INDEX idx_decision_jurisdiction
        ON runtimePolicyDecision(jurisdiction)
      `),
		]);

		await db
			.prepare(`
      CREATE TABLE "_c15t_migration7_links" (
        id TEXT PRIMARY KEY
      )
    `)
			.run();

		await assert.rejects(
			() => rebuildD1(db),
			/D1 migration 7: migration table already exists/u
		);

		const before = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			before.results.find((column) => column.name === 'jurisdiction')?.notnull,
			1
		);

		const consent = await db
			.prepare(`
        SELECT runtimePolicyDecisionId
        FROM consent
        WHERE id = 'consent_legacy'
      `)
			.first<{ runtimePolicyDecisionId: string }>();

		assert.equal(consent?.runtimePolicyDecisionId, 'decision_legacy');

		const decision = await db
			.prepare(`
        SELECT jurisdiction
        FROM runtimePolicyDecision
        WHERE id = 'decision_legacy'
      `)
			.first<{ jurisdiction: string }>();

		assert.equal(decision?.jurisdiction, 'GDPR');

		const violations = await db.prepare('PRAGMA foreign_key_check').all();

		assert.equal(violations.results.length, 0);
	} finally {
		await platform.dispose();
	}
});

/** Runs `before` once, between the initial read and its batch. */
const interleave = (
	db: D1Database,
	before: () => Promise<unknown>
): Pick<D1Database, 'batch' | 'prepare'> => {
	let pending: (() => Promise<unknown>) | undefined = before;

	return {
		batch: async (statements) => {
			const run = pending;
			pending = undefined;
			await run?.();
			return db.batch(statements);
		},
		prepare: (query) => db.prepare(query),
	};
};

test('D1: migration 7 rolls back when restoring consent references fails', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;

	try {
		await db.batch([
			db.prepare(`
        CREATE TABLE runtimePolicyDecision (
          id TEXT PRIMARY KEY,
          jurisdiction TEXT NOT NULL
        )
      `),
			db.prepare(`
        CREATE TABLE consent (
          id TEXT PRIMARY KEY,
          runtimePolicyDecisionId TEXT,
          FOREIGN KEY (runtimePolicyDecisionId)
            REFERENCES runtimePolicyDecision(id)
        )
      `),
			db.prepare(
				'CREATE TABLE c15t_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, appliedAt TEXT NOT NULL)'
			),
			db.prepare(`
        CREATE INDEX idx_decision_jurisdiction
        ON runtimePolicyDecision(jurisdiction)
      `),
			db.prepare(`
        INSERT INTO runtimePolicyDecision
        VALUES ('decision_legacy', 'GDPR')
      `),
			db.prepare(`
        INSERT INTO consent
        VALUES ('consent_legacy', 'decision_legacy')
      `),
		]);

		// Simulate a trigger installed after the preflight check. The batch
		// must verify the restored links even when SQLite reports success.
		const racing = interleave(db, () =>
			db
				.prepare(`
			CREATE TRIGGER ignore_migration7_restore
			BEFORE UPDATE OF runtimePolicyDecisionId ON consent
			WHEN NEW.runtimePolicyDecisionId IS NOT NULL
			BEGIN SELECT RAISE(IGNORE); END
		`)
				.run()
		);

		await assert.rejects(() =>
			rebuildD1(racing, {
				appliedAt: '2026-01-01T00:00:00.000Z',
				id: 7,
				name: 'optional-decision-jurisdiction',
			})
		);

		// The ledger entry must roll back with the rebuild.
		const ledger = await db.prepare('SELECT id FROM c15t_migrations').all();
		assert.equal(ledger.results.length, 0);

		// The original NOT NULL constraint must still exist.
		const columns = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			columns.results.find((column) => column.name === 'jurisdiction')?.notnull,
			1
		);

		// The decision must be kept.
		const decision = await db
			.prepare(`
        SELECT jurisdiction
        FROM runtimePolicyDecision
        WHERE id = 'decision_legacy'
      `)
			.first<{ jurisdiction: string }>();

		assert.equal(decision?.jurisdiction, 'GDPR');

		// The consent must keep its original reference.
		const consent = await db
			.prepare(`
        SELECT runtimePolicyDecisionId
        FROM consent
        WHERE id = 'consent_legacy'
      `)
			.first<{ runtimePolicyDecisionId: string }>();

		assert.equal(consent?.runtimePolicyDecisionId, 'decision_legacy');

		// The original index must still be present.
		const index = await db
			.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'index'
          AND name = 'idx_decision_jurisdiction'
      `)
			.first<{ name: string }>();

		assert.equal(index?.name, 'idx_decision_jurisdiction');

		// No temporary table may be left behind.
		const temporaryTables = await db
			.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name IN (
            '_c15t_migration7_decision',
            '_c15t_migration7_links'
          )
      `)
			.all<{ name: string }>();

		assert.equal(temporaryTables.results.length, 0);

		// No foreign key violations.
		const violations = await db.prepare('PRAGMA foreign_key_check').all();

		assert.equal(violations.results.length, 0);
	} finally {
		await platform.dispose();
	}
});

test('D1: migration 7 records its ledger entry atomically', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;

	try {
		await db.batch([
			db.prepare(`
        CREATE TABLE runtimePolicyDecision (
          id TEXT PRIMARY KEY,
          jurisdiction TEXT NOT NULL
        )
      `),
			db.prepare(`
        CREATE TABLE consent (
          id TEXT PRIMARY KEY,
          runtimePolicyDecisionId TEXT,
          FOREIGN KEY (runtimePolicyDecisionId)
            REFERENCES runtimePolicyDecision(id)
        )
      `),
			db.prepare(`
        CREATE TABLE c15t_migrations (
          id INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          appliedAt TEXT NOT NULL
        )
      `),
			db.prepare(`
        INSERT INTO runtimePolicyDecision
        VALUES ('decision_legacy', 'GDPR')
      `),
			db.prepare(`
        INSERT INTO consent
        VALUES ('consent_legacy', 'decision_legacy')
      `),
		]);

		const ledger = {
			appliedAt: new Date().toISOString(),
			id: 7,
			name: '7-optional-decision-jurisdiction',
		};

		await rebuildD1(db, ledger);

		const entries = await db
			.prepare(`
        SELECT id, name
        FROM c15t_migrations
        WHERE id = 7
      `)
			.all<{ id: number; name: string }>();

		assert.deepEqual(entries.results, [{ id: 7, name: ledger.name }]);

		const columns = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			columns.results.find((column) => column.name === 'jurisdiction')?.notnull,
			0
		);

		const violations = await db.prepare('PRAGMA foreign_key_check').all();

		assert.equal(violations.results.length, 0);
	} finally {
		await platform.dispose();
	}
});

test('D1: migration 7 rolls back when ledger insert fails', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;

	try {
		await db.batch([
			db.prepare(`
        CREATE TABLE runtimePolicyDecision (
          id TEXT PRIMARY KEY,
          jurisdiction TEXT NOT NULL
        )
      `),
			db.prepare(`
        CREATE TABLE consent (
          id TEXT PRIMARY KEY,
          runtimePolicyDecisionId TEXT,
          FOREIGN KEY (runtimePolicyDecisionId)
            REFERENCES runtimePolicyDecision(id)
        )
      `),
			db.prepare(`
        CREATE TABLE c15t_migrations (
          id INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          appliedAt TEXT NOT NULL
        )
      `),
			db.prepare(`
        INSERT INTO runtimePolicyDecision
        VALUES ('decision_legacy', 'GDPR')
      `),
			db.prepare(`
        INSERT INTO consent
        VALUES ('consent_legacy', 'decision_legacy')
      `),
			db.prepare(`
        CREATE TRIGGER reject_migration7_stamp
        BEFORE INSERT ON c15t_migrations
        WHEN NEW.id = 7
        BEGIN
          SELECT RAISE(ABORT, 'forced migration 7 ledger failure');
        END
      `),
		]);

		await assert.rejects(() =>
			rebuildD1(db, {
				appliedAt: new Date().toISOString(),
				id: 7,
				name: '7-optional-decision-jurisdiction',
			})
		);

		const columns = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			columns.results.find((column) => column.name === 'jurisdiction')?.notnull,
			1
		);

		const consent = await db
			.prepare(`
        SELECT runtimePolicyDecisionId
        FROM consent
        WHERE id = 'consent_legacy'
      `)
			.first<{ runtimePolicyDecisionId: string }>();

		assert.equal(consent?.runtimePolicyDecisionId, 'decision_legacy');

		const ledger = await db
			.prepare('SELECT COUNT(*) AS total FROM c15t_migrations WHERE id = 7')
			.first<{ total: number }>();

		assert.equal(ledger?.total, 0);

		const temporaryTables = await db
			.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name IN (
            '_c15t_migration7_decision',
            '_c15t_migration7_links'
          )
      `)
			.all<{ name: string }>();

		assert.equal(temporaryTables.results.length, 0);

		const violations = await db.prepare('PRAGMA foreign_key_check').all();

		assert.equal(violations.results.length, 0);
	} finally {
		await platform.dispose();
	}
});

test('D1: upgrades the real schema from migration 6 to 9', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;
	const database = { db, dialect: 'd1' as const };
	const migrator = createMigrator(database);

	try {
		// Build the real schema from migrations 1 to 6.
		await Effect.runPromise(
			Effect.gen(function* migrateToVersionSix() {
				for (const migration of MIGRATIONS.filter((item) => item.id <= 6)) {
					yield* migration.up;
				}
			}).pipe(Effect.provide(toLayer(database)))
		);

		// Create the real ledger, stopped at migration 6.
		await db
			.prepare(`
      CREATE TABLE c15t_migrations (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        appliedAt TEXT NOT NULL
      )
    `)
			.run();

		await db.batch(
			MIGRATIONS.filter((migration) => migration.id <= 6).map((migration) =>
				db
					.prepare(`
              INSERT INTO c15t_migrations
                (id, name, appliedAt)
              VALUES (?, ?, ?)
            `)
					.bind(migration.id, migration.name, new Date().toISOString())
			)
		);

		await db.batch([
			db
				.prepare(`
        INSERT INTO subject (id, createdAt, updatedAt)
        VALUES ('sub_legacy', ?, ?)
      `)
				.bind(Date.now(), Date.now()),

			db
				.prepare(`
        INSERT INTO domain (id, name, createdAt, updatedAt)
        VALUES ('dom_legacy', 'example.com', ?, ?)
      `)
				.bind(Date.now(), Date.now()),

			db
				.prepare(`
      INSERT INTO runtimePolicyDecision (
        id, policyId, fingerprint, matchedBy,
        jurisdiction, model, dedupeKey, createdAt
      )
      VALUES (
        'rpd_legacy', 'pol_legacy', 'fingerprint_legacy',
        'country', 'GDPR', 'opt-in', 'dedupe_legacy', ?
      )
    `)
				.bind(Date.now()),

			db
				.prepare(`
        INSERT INTO consent (
          id, subjectId, domainId, purposeIds,
          givenAt, runtimePolicyDecisionId
        )
        VALUES (
          'cns_legacy', 'sub_legacy', 'dom_legacy', '[]',
          ?, 'rpd_legacy'
        )
      `)
				.bind(Date.now()),
		]);

		const before = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			before.results.find((column) => column.name === 'jurisdiction')?.notnull,
			1
		);

		// Run the public migrator.
		const report = await migrator.apply();

		assert.equal(report.blocked, undefined);

		const after = await db
			.prepare('PRAGMA table_info("runtimePolicyDecision")')
			.all<{ name: string; notnull: number }>();

		assert.equal(
			after.results.find((column) => column.name === 'jurisdiction')?.notnull,
			0
		);

		const decision = await db
			.prepare(`
        SELECT id, jurisdiction, dedupeKey
        FROM runtimePolicyDecision
        WHERE id = 'rpd_legacy'
      `)
			.first<{
				dedupeKey: string;
				id: string;
				jurisdiction: string;
			}>();

		assert.deepEqual(decision, {
			dedupeKey: 'dedupe_legacy',
			id: 'rpd_legacy',
			jurisdiction: 'GDPR',
		});

		const consent = await db
			.prepare(`
        SELECT id, runtimePolicyDecisionId
        FROM consent
        WHERE id = 'cns_legacy'
      `)
			.first<{
				id: string;
				runtimePolicyDecisionId: string;
			}>();

		assert.deepEqual(consent, {
			id: 'cns_legacy',
			runtimePolicyDecisionId: 'rpd_legacy',
		});

		const ledger = await db
			.prepare(`
        SELECT id, name
        FROM c15t_migrations
        WHERE id BETWEEN 7 AND 9
        ORDER BY id
      `)
			.all<{ id: number; name: string }>();

		assert.deepEqual(
			ledger.results,
			MIGRATIONS.filter((migration) => migration.id >= 7).map(
				({ id, name }) => ({ id, name })
			)
		);

		// A second run must apply nothing.
		const second = await migrator.apply();

		assert.equal(second.blocked, undefined);

		const total = await db
			.prepare(`
        SELECT COUNT(*) AS total
        FROM c15t_migrations
      `)
			.first<{ total: number }>();

		assert.equal(total?.total, 9);

		const violations = await db.prepare('PRAGMA foreign_key_check').all();

		assert.equal(violations.results.length, 0);
	} finally {
		await migrator.dispose();
		await platform.dispose();
	}
});
test('D1: adoption inspects application tables beside c15t', async () => {
	const platform = await createD1Platform();

	const db = platform.env.CONSENT_DB;
	const migrator = createMigrator({ db, dialect: 'd1' });

	try {
		// A table of the host application whose name matches `like '_cf_%'`,
		// with a foreign key so both introspection queries visit it.
		await db.batch([
			db.prepare('CREATE TABLE "app_parent" ("id" TEXT PRIMARY KEY)'),
			db.prepare(`
        CREATE TABLE "xcfy_data" (
          "id" TEXT PRIMARY KEY,
          "parentId" TEXT REFERENCES "app_parent" ("id")
        )
      `),
		]);

		const before = await migrator.plan();
		assert.equal(before.blocked, undefined);
		assert.ok(before.pending.length > 0);

		const applied = await migrator.apply();
		assert.equal(applied.blocked, undefined);

		const after = await migrator.plan();
		assert.deepEqual(after.adoption, []);
		assert.deepEqual(after.pending, []);
		assert.deepEqual(after.drift, []);

		// Adoption leaves tables it does not own untouched.
		const tables = await db
			.prepare(
				`SELECT name FROM sqlite_master
         WHERE type = 'table' AND name IN ('app_parent', 'xcfy_data')
         ORDER BY name`
			)
			.all<{ name: string }>();
		assert.deepEqual(
			tables.results.map((row) => row.name),
			['app_parent', 'xcfy_data']
		);
	} finally {
		await migrator.dispose();
		await platform.dispose();
	}
});

const legacyDecision = async (extra: string[]) => {
	const platform = await createD1Platform();
	const db = platform.env.CONSENT_DB;

	await db.batch(
		[
			'CREATE TABLE runtimePolicyDecision (id TEXT PRIMARY KEY, jurisdiction TEXT NOT NULL)',
			'CREATE TABLE consent (id TEXT PRIMARY KEY, runtimePolicyDecisionId TEXT REFERENCES runtimePolicyDecision(id))',
			"INSERT INTO runtimePolicyDecision VALUES ('decision_legacy', 'GDPR')",
			...extra,
		].map((query) => db.prepare(query))
	);

	return { db, platform };
};

for (const [label, child, target] of [
	['a reference in another case', 'audit', 'RUNTIMEPOLICYDECISION'],
	['a table that only looks internal', 'sqliteXaudit', 'runtimePolicyDecision'],
] as const) {
	test(`D1: migration 7 keeps host rows behind ${label}`, async () => {
		const { db, platform } = await legacyDecision([
			`CREATE TABLE ${child} (id TEXT PRIMARY KEY, d TEXT REFERENCES ${target}(id) ON DELETE CASCADE)`,
			`INSERT INTO ${child} VALUES ('host', 'decision_legacy')`,
		]);

		try {
			await assert.rejects(() => rebuildD1(db), /unsupported foreign key/u);

			const rows = await db.prepare(`SELECT id FROM ${child}`).all();
			assert.deepEqual(rows.results, [{ id: 'host' }]);
		} finally {
			await platform.dispose();
		}
	});
}

test('D1: migration 7 preserves links when a trigger ignores restoration', async () => {
	const { db, platform } = await legacyDecision([
		"INSERT INTO consent VALUES ('consent_legacy', 'decision_legacy')",
		'CREATE TABLE c15t_migrations (id INTEGER PRIMARY KEY, name TEXT, appliedAt INTEGER)',
		`CREATE TRIGGER skip_restore BEFORE UPDATE OF runtimePolicyDecisionId ON consent
		 WHEN NEW.runtimePolicyDecisionId IS NOT NULL BEGIN SELECT RAISE(IGNORE); END`,
	]);
	try {
		await assert.rejects(
			() =>
				rebuildD1(db, {
					appliedAt: Date.now(),
					id: 7,
					name: 'optional-decision-jurisdiction',
				}),
			/consent trigger/u
		);
		const row = await db
			.prepare('SELECT runtimePolicyDecisionId FROM consent')
			.first();
		assert.deepEqual(row, { runtimePolicyDecisionId: 'decision_legacy' });
		assert.equal(
			await db.prepare('SELECT id FROM c15t_migrations').first(),
			null
		);
	} finally {
		await platform.dispose();
	}
});

test('D1: migration 7 keeps views that read the rebuilt table', async () => {
	const { db, platform } = await legacyDecision([
		'CREATE VIEW decisionIds AS SELECT id FROM runtimePolicyDecision',
	]);

	try {
		await rebuildD1(db);

		const rows = await db.prepare('SELECT id FROM decisionIds').all();
		assert.deepEqual(rows.results, [{ id: 'decision_legacy' }]);
	} finally {
		await platform.dispose();
	}
});

test('D1: a concurrent conflicting release is reported as a conflict', async () => {
	const { db, platform } = await setup();

	try {
		const release = {
			effectiveDate: '2026-01-01T00:00:00.000Z',
			hash: 'e'.repeat(64),
			version: '1.0.0',
		};
		const sync = (app: Instance, body: typeof release) =>
			request(app, 'PUT', '/legal-documents/terms/current', body);

		const racing = instance(
			interleave(db, () =>
				sync(instance(db, 'tenant-A'), { ...release, version: '2.0.0' })
			),
			'tenant-A'
		);

		const response = await sync(racing, release);

		assert.equal(response.status, 400);
		expect(response.body).toMatchObject({ cause: { code: 'CONFLICT' } });

		const rows = await db
			.prepare('SELECT version, isActive FROM consentPolicy')
			.all();
		assert.deepEqual(rows.results, [{ isActive: 1, version: '2.0.0' }]);
	} finally {
		await platform.dispose();
	}
});

test('D1: host triggers do not fail an identity link', async () => {
	const { db, platform } = await setup();

	try {
		await db.batch(
			[
				'CREATE TABLE hostLog (id TEXT)',
				'CREATE TRIGGER host_subject_insert AFTER INSERT ON subject BEGIN INSERT INTO hostLog VALUES (NEW.id); END',
				'CREATE TRIGGER host_subject_update AFTER UPDATE ON subject BEGIN INSERT INTO hostLog VALUES (NEW.id); END',
				'CREATE TRIGGER host_audit_insert AFTER INSERT ON auditLog BEGIN INSERT INTO hostLog VALUES (NEW.id); END',
			].map((query) => db.prepare(query))
		);
		const app = instance(db, 'tenant-A');

		assert.equal((await patch(app, 'sub_2jv6z8n4qB', 'alice')).status, 200);
		assert.equal((await patch(app, 'sub_2jv6z8n4qB', 'bob')).status, 200);

		const audits = await db
			.prepare('SELECT COUNT(*) AS total FROM auditLog')
			.first<{ total: number }>();
		assert.equal(audits?.total, 2);
	} finally {
		await platform.dispose();
	}
});

test('D1: a subject deleted during a link is not found', async () => {
	const { db, platform } = await setup();

	try {
		// Not a generated id, so the route does not create it when missing.
		await db
			.prepare(
				"INSERT INTO subject (id, identityProvider, createdAt, updatedAt, tenantId) VALUES ('legacy-subject', 'anonymous', 0, 0, 'tenant-A')"
			)
			.run();

		const app = instance(
			interleave(db, () =>
				db.prepare("DELETE FROM subject WHERE id = 'legacy-subject'").run()
			),
			'tenant-A'
		);

		assert.equal((await patch(app, 'legacy-subject', 'alice')).status, 404);
	} finally {
		await platform.dispose();
	}
});

test('D1: identical links in the same millisecond write one audit and report the lost race', async () => {
	const { db, platform } = await setup();
	const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
	try {
		const id = 'sub_2jv6z8n4qB';
		const winner = instance(db, 'tenant-A');
		const racing = instance(
			interleave(db, async () => {
				assert.equal((await patch(winner, id, 'alice')).status, 200);
			}),
			'tenant-A'
		);

		const response = await patch(racing, id, 'alice');
		assert.equal(response.status, 409);
		expect(response.body).toMatchObject({
			cause: { code: 'IDENTITY_CONFLICT' },
		});
		assert.equal((await patch(winner, id, 'alice')).status, 200);
		assert.equal(
			await db.prepare('SELECT COUNT(*) AS total FROM auditLog').first('total'),
			1
		);
	} finally {
		clock.mockRestore();
		await platform.dispose();
	}
});

test.each([
	['ignores', 'BEFORE INSERT ON auditLog BEGIN SELECT RAISE(IGNORE); END'],
	[
		'deletes',
		'AFTER INSERT ON auditLog BEGIN DELETE FROM auditLog WHERE id = NEW.id; END',
	],
])(
	'D1: a link is rolled back when a host trigger %s its audit row',
	async (_action, trigger) => {
		const { db, platform } = await setup();

		try {
			const app = instance(db, 'tenant-A');
			assert.equal((await patch(app, 'sub_2jv6z8n4qB', 'alice')).status, 200);

			// A host can maintain updatedAt independently of the identity change.
			await db.batch([
				db.prepare(
					'CREATE TRIGGER host_touch AFTER UPDATE OF externalId ON subject BEGIN UPDATE subject SET updatedAt = NEW.updatedAt + 1 WHERE id = NEW.id; END'
				),
				db.prepare(`CREATE TRIGGER host_drop_audit ${trigger}`),
			]);

			// An update of a stored subject, then the creation of a new one.
			assert.equal((await patch(app, 'sub_2jv6z8n4qB', 'bob')).status, 500);
			assert.equal((await patch(app, 'sub_2jv6z8n4qD', 'carol')).status, 500);

			const subjects = await db
				.prepare('SELECT id, externalId FROM subject')
				.all();
			assert.deepEqual(subjects.results, [
				{ externalId: 'alice', id: 'sub_2jv6z8n4qB' },
			]);
		} finally {
			await platform.dispose();
		}
	}
);

test('D1: migration 7 keeps triggers of other tables that read the rebuilt table', async () => {
	const { db, platform } = await legacyDecision([
		'CREATE TABLE hostEvent (id TEXT)',
		'CREATE TABLE hostLog (id TEXT)',
		'CREATE TRIGGER host_event AFTER INSERT ON hostEvent BEGIN INSERT INTO hostLog SELECT id FROM runtimePolicyDecision; END',
	]);

	try {
		await rebuildD1(db);
		await db.prepare("INSERT INTO hostEvent VALUES ('event')").run();

		const rows = await db.prepare('SELECT id FROM hostLog').all();
		assert.deepEqual(rows.results, [{ id: 'decision_legacy' }]);
	} finally {
		await platform.dispose();
	}
});
