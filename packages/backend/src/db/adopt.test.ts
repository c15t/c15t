/**
 * Adoption is the riskiest code in the package: it is the only part that
 * touches a database someone else's production data lives in. These tests
 * exist mostly to pin the properties that make it safe.
 */

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql';

import { ENGINES, resetDatabase } from '../__tests__/engines';
import { apply, INSPECTABLE_SQLITE_TABLES, LEDGER_TABLE, plan } from './adopt';
import { classify } from './classify';
import * as Dialect from './dialect';
import { up as baseline } from './migrations/1-baseline';

/**
 * A 1.0.0-era database: seven tables, no runtimePolicyDecision, with data.
 *
 * Built with each engine's own physical types rather than Postgres's, because
 * that is what a real legacy database on that engine holds — `datetime` and
 * `varchar` on MySQL, epoch integers and TEXT on SQLite. Using Postgres types
 * everywhere would test a database that has never existed, and on MySQL would
 * not even create: it cannot index a `TEXT` foreign key column.
 */
const legacyish = Effect.gen(function* legacyish() {
	const sql = yield* SqlClient.SqlClient;
	const dialect = yield* Dialect.current;
	const q = Dialect.escaperFor(dialect);
	const t = Dialect.typesFor(dialect);

	// Legacy Postgres declared `consent.metadata` as `jsonb`, which is what
	// classify uses to tell it from fumadb 1.0.0. Neither other engine has the
	// type, which is precisely why classify cannot make that distinction there.
	const metadata = dialect === 'postgres' ? 'jsonb' : t.json;

	yield* sql.unsafe(`create table ${q('subject')} (
		${q('id')} ${t.id} primary key, ${q('externalId')} ${t.text},
		${q('createdAt')} ${t.timestamp}
	)`);
	yield* sql.unsafe(`create table ${q('domain')} (
		${q('id')} ${t.id} primary key, ${q('name')} ${t.text}
	)`);
	yield* sql.unsafe(
		`create table ${q('consentPolicy')} (${q('id')} ${t.id} primary key)`
	);
	yield* sql.unsafe(
		`create table ${q('consentPurpose')} (${q('id')} ${t.id} primary key)`
	);
	yield* sql.unsafe(
		`create table ${q('auditLog')} (${q('id')} ${t.id} primary key)`
	);
	yield* sql.unsafe(`create table ${q('consent')} (
		${q('id')} ${t.id} primary key,
		${q('subjectId')} ${t.indexedText},
		${q('domainId')} ${t.indexedText},
		${q('metadata')} ${metadata},
		${q('status')} ${t.text},
		${q('withdrawalReason')} ${t.text}
	)`);
	yield* sql.unsafe(`create table ${q('consentRecord')} (
		${q('id')} ${t.id} primary key, ${q('consentId')} ${t.indexedText}
	)`);

	yield* sql`insert into ${sql('subject')} ${sql.insert({ externalId: 'ext_1', id: 'sub_1' })}`;
	yield* sql`insert into ${sql('domain')} ${sql.insert({ id: 'dom_1', name: 'a.com' })}`;
	yield* sql`insert into ${sql('consent')} ${sql.insert({
		domainId: 'dom_1',
		id: 'cns_1',
		status: 'active',
		subjectId: 'sub_1',
		withdrawalReason: 'changed mind',
	})}`;
	yield* sql`insert into ${sql('consentRecord')} ${sql.insert({ consentId: 'cns_1', id: 'rec_1' })}`;
});

/** Row count of a table, quoted for the connected engine. */
const countOf = Effect.fn('countOf')(function* countOf(table: string) {
	const sql = yield* SqlClient.SqlClient;
	const rows = yield* sql<{
		count: string | number;
	}>`select count(*) as count from ${sql(table)}`;
	return Number(rows[0]?.count ?? 0);
});

/** Table names in the current database. SQLite has no information_schema. */
const tablesOf = Effect.gen(function* tablesOf() {
	const sql = yield* SqlClient.SqlClient;
	const rows = yield* sql.onDialectOrElse({
		mysql: () =>
			sql<{ name: string }>`
				select table_name as name from information_schema.tables
				where table_schema = database()
			`,
		orElse: () =>
			sql<{ name: string }>`
				select table_name as name from information_schema.tables
				where table_schema = current_schema() and table_type = 'BASE TABLE'
			`,
		sqlite: () =>
			sql<{
				name: string;
			}>`select name from sqlite_master where type = 'table'`,
	});
	return rows.map((row) => row.name);
});

/** Column names of a table. SQLite has no information_schema. */
const columnsOf = Effect.fn('columnsOf')(function* columnsOf(table: string) {
	const sql = yield* SqlClient.SqlClient;
	const rows = yield* sql.onDialectOrElse({
		mysql: () =>
			sql<{ name: string }>`
				select column_name as name from information_schema.columns
				where table_schema = database() and table_name = ${table}
			`,
		orElse: () =>
			sql<{ name: string }>`
				select column_name as name from information_schema.columns
				where table_schema = current_schema() and table_name = ${table}
			`,
		sqlite: () =>
			sql<{ name: string }>`select name from pragma_table_info(${table})`,
	});
	return rows.map((row) => row.name).sort();
});

/**
 * Whether the engine can classify an unmarked legacy database.
 *
 * SQLite cannot: legacy and fumadb 1.0.0 carry the same seven tables and are
 * told apart by `jsonb` against `json`, which SQLite collapses to TEXT. It
 * answers `Unknown` and refuses, which is the documented behaviour (§3.3) and
 * the reason `--assume-shape` exists — so the fixtures below have nothing to
 * adopt there.
 */
const classifiesUnmarkedLegacy = (engine: (typeof ENGINES)[number]) =>
	engine.name !== 'sqlite';

/**
 * Whether a named foreign key constraint can be dropped to manufacture an
 * orphan row.
 *
 * SQLite cannot drop constraints at all, and MySQL names them differently.
 * The behaviour under test — refusing to add a foreign key existing rows would
 * violate — is engine-independent; only this way of arranging the precondition
 * is not.
 */
const canDropNamedConstraint = (engine: (typeof ENGINES)[number]) =>
	engine.name === 'pglite' || engine.name === 'postgres';

/**
 * Every foreign key in the database, as `table.column`.
 *
 * The same three queries `adopt.ts` uses to observe them — deliberately, so
 * this compares what the database actually has rather than what our planner
 * believes it put there.
 */
const foreignKeys = Effect.gen(function* foreignKeys() {
	const sql = yield* SqlClient.SqlClient;
	const rows = yield* sql.onDialectOrElse({
		mysql: () =>
			sql<{ table_name: string; column_name: string }>`
				select table_name as table_name, column_name as column_name
				from information_schema.key_column_usage
				where table_schema = database()
					and referenced_table_name is not null
			`,
		orElse: () =>
			sql<{ table_name: string; column_name: string }>`
				select cl.relname as table_name, att.attname as column_name
				from pg_constraint con
				join pg_class cl on cl.oid = con.conrelid
				join pg_namespace ns on ns.oid = cl.relnamespace
				join unnest(con.conkey) as k(attnum) on true
				join pg_attribute att on att.attrelid = con.conrelid
					and att.attnum = k.attnum
				where con.contype = 'f' and ns.nspname = current_schema()
			`,
		sqlite: () =>
			sql<{ table_name: string; column_name: string }>`
				select m.name as table_name, f."from" as column_name
				from sqlite_master m join pragma_foreign_key_list(m.name) f
				where m.type = 'table'
			`,
	});
	return new Set(rows.map((row) => `${row.table_name}.${row.column_name}`));
});

for (const engine of ENGINES) {
	describe('adopt', () => {
		it.effect(
			'plans a full create for an empty database',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const adoption = yield* plan;
					assert.strictEqual(adoption.classification._tag, 'Empty');
					assert.isUndefined(adoption.blocked);
					assert.strictEqual(
						adoption.steps.filter((step) => step.kind === 'create-table')
							.length,
						7
					);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(classifiesUnmarkedLegacy(engine) ? it.effect : it.effect.skip)(
			'never drops data that schema 2.0.0 removed',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					yield* legacyish;
					const adoption = yield* plan;

					assert.isUndefined(adoption.blocked);
					assert.deepStrictEqual(
						adoption.steps.filter(
							(step) =>
								step.sql.includes('drop table') ||
								step.sql.includes('drop column')
						),
						[],
						'adoption must never drop anything'
					);

					yield* apply(adoption);

					// consentRecord was dropped in 2.0.0. Discarding it would discard
					// consent history, so it stays and is reported instead.
					assert.strictEqual(yield* countOf('consentRecord'), 1);

					const consent = yield* columnsOf('consent');
					assert.include(consent, 'withdrawalReason');
					assert.include(consent, 'status');
					assert.include(
						adoption.retained.join(' '),
						'withdrawalReason',
						'retained columns should be reported to the operator'
					);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(classifiesUnmarkedLegacy(engine) ? it.effect : it.effect.skip)(
			'brings a 1.0.0-era database up to the baseline contract',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					yield* legacyish;
					yield* apply(yield* plan);

					// Every column the backend reads must now exist, whatever else does.
					const consent = yield* columnsOf('consent');
					for (const column of [
						'runtimePolicyDecisionId',
						'runtimePolicySource',
						'tcString',
						'uiSource',
						'consentAction',
						'jurisdiction',
						'tenantId',
					]) {
						assert.include(consent, column);
					}

					assert.include(yield* tablesOf, 'runtimePolicyDecision');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(classifiesUnmarkedLegacy(engine) ? it.effect : it.effect.skip)(
			'emits no destructive statement for any database shape it can encounter',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					// oxlint-disable-next-line prefer-named-capture-group -- Preserve declaration order, interface shape, and public compatibility.
					const destructive = /\b(drop|truncate)\b|\bdelete\s+from\b/iu;

					// Empty database.
					for (const step of (yield* plan).steps) {
						assert.notMatch(step.sql, destructive, step.description);
					}

					// A 1.0.0-era database with data.
					yield* legacyish;
					for (const step of (yield* plan).steps) {
						assert.notMatch(step.sql, destructive, step.description);
					}

					// A 2.0.0-shaped database missing only the newer columns.
					// `resetDatabase` rather than dropping the schema, which is
					// Postgres-only syntax.
					yield* resetDatabase;
					yield* baseline;
					const q = Dialect.escaperFor(yield* Dialect.current);
					yield* sql.unsafe(
						`alter table ${q('consent')} drop column ${q('tenantId')}`
					);
					for (const step of (yield* plan).steps) {
						assert.notMatch(step.sql, destructive, step.description);
					}
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		it.effect(
			'refuses to apply a plan carrying a destructive statement',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					yield* legacyish;
					const adoption = yield* plan;

					// Simulates a future edit smuggling a drop into an additive step.
					const tampered = {
						...adoption,
						steps: [
							...adoption.steps,
							{
								description: 'sneaky',
								kind: 'add-column' as const,
								sql: 'drop table "consentRecord"',
							},
						],
					};

					const outcome = yield* Effect.exit(apply(tampered));
					assert.isTrue(outcome._tag === 'Failure');

					// And the table it targeted is untouched.
					assert.strictEqual(yield* countOf('consentRecord'), 1);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(classifiesUnmarkedLegacy(engine) ? it.effect : it.effect.skip)(
			'reports the database as ours once adopted',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					yield* legacyish;
					yield* apply(yield* plan);
					const classification = yield* classify;
					assert.strictEqual(classification._tag, 'Baseline');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(classifiesUnmarkedLegacy(engine) ? it.effect : it.effect.skip)(
			'is safe to re-run after a partial application',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					yield* legacyish;
					yield* apply(yield* plan);
					const first = yield* columnsOf('consent');

					// Re-planning against the now-adopted database should be a no-op.
					const second = yield* plan;
					assert.strictEqual(second.classification._tag, 'Baseline');
					yield* apply(second);
					assert.deepStrictEqual(yield* columnsOf('consent'), first);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(canDropNamedConstraint(engine) ? it.effect : it.effect.skip)(
			'refuses to add a foreign key that existing rows would violate',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					yield* baseline;
					// Drop the constraint so we can create the orphan, mimicking a
					// MySQL database that never had foreign keys at all.
					yield* sql.unsafe(
						`alter table "consent" drop constraint "consent_subjectId_fkey"`
					);
					yield* sql.unsafe(`insert into "domain" ("id", "name", "createdAt", "updatedAt")
						values ('dom_1', 'a.com', now(), now())`);
					yield* sql.unsafe(`insert into "consent"
						("id", "subjectId", "domainId", "purposeIds", "givenAt")
						values ('cns_1', 'sub_missing', 'dom_1', '[]', now())`);

					const adoption = yield* plan;

					assert.isDefined(adoption.blocked);
					assert.include(adoption.blocked ?? '', '1 row(s)');
					assert.include(adoption.blocked ?? '', 'skipForeignKeys');
					assert.strictEqual(adoption.orphans.length, 1);
					assert.strictEqual(adoption.orphans[0]?.table, 'consent');
					assert.strictEqual(adoption.orphans[0]?.count, 1);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(canDropNamedConstraint(engine) ? it.effect : it.effect.skip)(
			'proceeds without foreign keys when explicitly told to',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					yield* baseline;
					yield* sql.unsafe(
						`alter table "consent" drop constraint "consent_subjectId_fkey"`
					);
					yield* sql.unsafe(`insert into "domain" ("id", "name", "createdAt", "updatedAt")
						values ('dom_1', 'a.com', now(), now())`);
					yield* sql.unsafe(`insert into "consent"
						("id", "subjectId", "domainId", "purposeIds", "givenAt")
						values ('cns_1', 'sub_missing', 'dom_1', '[]', now())`);

					const adoption = yield* plan;
					yield* apply(adoption, { skipForeignKeys: true });

					// The orphan row survives — the operator chose integrity later
					// over losing data now.
					assert.strictEqual(yield* countOf('consent'), 1);

					const ledger = yield* sql<{ name: string }>`
						select ${sql('name')} from ${sql(LEDGER_TABLE)}
					`;
					assert.strictEqual(ledger[0]?.name, '1-baseline');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);
	});

	describe('adopt: convergence with a fresh install', () => {
		// SQLite cannot add a foreign key to an existing table at all, so an
		// adopted SQLite database is legitimately missing them and this
		// comparison does not apply there.
		const canAddForeignKeys = engine.name !== 'sqlite';

		(canAddForeignKeys && classifiesUnmarkedLegacy(engine)
			? it.effect
			: it.effect.skip)(
			'an adopted database ends with the same foreign keys as a fresh one',
			() =>
				Effect.gen(function* gen() {
					// The convergence property adoption exists for, checked on the
					// constraints rather than the columns. A foreign key skipped
					// during adoption is never added later: a re-plan classifies the
					// database as Baseline and short-circuits, so "not yet" is
					// permanent.
					yield* resetDatabase;
					yield* legacyish;
					const adoption = yield* plan;
					assert.isUndefined(adoption.blocked);
					yield* apply(adoption);
					const adopted = yield* foreignKeys;

					yield* resetDatabase;
					yield* baseline;
					const fresh = yield* foreignKeys;

					const missing = [...fresh].filter((fk) => !adopted.has(fk)).sort();
					assert.deepStrictEqual(
						missing,
						[],
						'foreign keys a fresh install has and an adopted database never gets'
					);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);
	});

	describe('adopt: refusals and edge cases', () => {
		it.effect(
			'refuses an unrecognised database rather than guessing',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					const q = Dialect.escaperFor(yield* Dialect.current);
					// A c15t-shaped database claiming a schema version we have no
					// fixture for. Migrating it would be acting on an assumption
					// about a shape nobody has seen.
					yield* sql.unsafe(
						`create table ${q('subject')} (${q('id')} varchar(255) primary key)`
					);
					yield* sql.unsafe(
						`create table ${q('consent')} (${q('id')} varchar(255) primary key)`
					);
					// `key` is reserved on MySQL, and a primary key there must be
					// bounded — hence varchar rather than text.
					yield* sql.unsafe(
						`create table ${q('private_c15t_settings')} (${q('key')} varchar(255) primary key, ${q('value')} text)`
					);
					yield* sql`
						insert into ${sql('private_c15t_settings')} ${sql.insert({
							key: 'version',
							value: '9.9.9',
						})}
					`;

					const adoption = yield* plan;

					assert.strictEqual(adoption.classification._tag, 'Unknown');
					assert.isDefined(adoption.blocked);
					assert.deepStrictEqual(adoption.steps, [], 'must plan nothing');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(canDropNamedConstraint(engine) ? it.effect : it.effect.skip)(
			'dies rather than applying a blocked plan',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					yield* baseline;
					yield* sql.unsafe(
						`alter table "consent" drop constraint "consent_subjectId_fkey"`
					);
					yield* sql.unsafe(`insert into "domain" ("id","name","createdAt","updatedAt")
						values ('dom_1','a.com',now(),now())`);
					yield* sql.unsafe(`insert into "consent"
						("id","subjectId","domainId","purposeIds","givenAt")
						values ('cns_1','sub_missing','dom_1','[]',now())`);

					const adoption = yield* plan;
					const outcome = yield* Effect.exit(apply(adoption));

					// Refusing loudly beats a partial migration an operator has to
					// unpick by hand.
					assert.strictEqual(outcome._tag, 'Failure');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		it.effect(
			'plans nothing for a database already at the baseline',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					const q = Dialect.escaperFor(yield* Dialect.current);
					yield* baseline;
					yield* sql.unsafe(
						`create table ${q('c15t_migrations')} (${q('id')} integer primary key, ${q('name')} text)`
					);

					const adoption = yield* plan;

					// Re-running adoption against our own output must be inert, or a
					// retried deploy would churn the schema.
					assert.strictEqual(adoption.classification._tag, 'Baseline');
					assert.deepStrictEqual(adoption.steps, []);
					assert.isUndefined(adoption.blocked);
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		it.effect(
			'adds only the columns a partial database is missing',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					const sql = yield* SqlClient.SqlClient;
					yield* baseline;
					const q = Dialect.escaperFor(yield* Dialect.current);
					yield* sql.unsafe(
						`alter table ${q('consent')} drop column ${q('tenantId')}`
					);
					yield* sql.unsafe(
						`alter table ${q('consent')} drop column ${q('uiSource')}`
					);

					const adoption = yield* plan;
					const added = adoption.steps.filter(
						(step) => step.kind === 'add-column'
					);

					// Precisely two, not a wholesale rewrite: adoption must touch as
					// little as it can get away with.
					assert.strictEqual(added.length, 2);
					yield* apply(adoption);

					const names = yield* columnsOf('consent');
					assert.include(names, 'tenantId');
					assert.include(names, 'uiSource');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);

		(classifiesUnmarkedLegacy(engine) ? it.effect : it.effect.skip)(
			'reports retained columns so an operator can prune deliberately',
			() =>
				Effect.gen(function* gen() {
					yield* resetDatabase;
					yield* legacyish;
					const adoption = yield* plan;

					// The operator has to be told what was kept, or "additive" just
					// means the extra columns are invisible instead of absent.
					assert.isAbove(adoption.retained.length, 0);
					assert.include(adoption.retained.join(' '), 'consentRecord');
				}).pipe(Effect.provide(engine.layer)),
			{ timeout: 60_000 }
		);
	});

	/**
	 * SQLite adoption.
	 *
	 * Every other case here runs on Postgres, which left the SQLite branches of
	 * introspection and classification unexecuted — on the one code path that
	 * touches a real deployment's data. SQLite is in-process, so there is no
	 * excuse for not covering it.
	 */
}

const sqlite = ENGINES.find((engine) => engine.name === 'sqlite');

describe('adopt: SQLite table inspection', () => {
	(sqlite ? it.effect : it.effect.skip)(
		'skips reserved tables by exact prefix, not by like wildcard',
		() =>
			Effect.gen(function* gen() {
				const sql = yield* SqlClient.SqlClient;

				// Cloudflare D1 keeps internal tables such as `_cf_KV` and refuses
				// pragma calls on them. `xcfy_data` matches the `like '_cf_%'`
				// pattern an earlier filter used, but is an ordinary table.
				yield* sql.unsafe('create table "_cf_KV" ("key" text)');
				yield* sql.unsafe('create table "xcfy_data" ("id" text)');
				yield* sql.unsafe(
					'create table "counter" ("id" integer primary key autoincrement)'
				);

				const rows = yield* sql.unsafe<{ name: string }>(
					INSPECTABLE_SQLITE_TABLES
				);
				const names = rows.map((row) => row.name).toSorted();

				assert.deepStrictEqual(names, ['counter', 'xcfy_data']);

				const adoption = yield* plan;
				assert.strictEqual(adoption.classification._tag, 'Empty');
				assert.isUndefined(adoption.blocked);
			}).pipe(Effect.provide((sqlite as NonNullable<typeof sqlite>).layer)),
		{ timeout: 60_000 }
	);
});
