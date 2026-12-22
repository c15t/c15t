/**
 * Legal document releases.
 *
 * Syncing a release makes it the current one for its type, which means exactly
 * one policy of a given type may be active at a time. That invariant is what
 * `isLatestPolicy` on every consent is derived from, so breaking it silently
 * invalidates consent validity checks across the whole system.
 *
 * Enforced in a transaction rather than by convention: deactivating the old
 * and activating the new must not be observable as two separate states, or a
 * concurrent read sees either zero or two active policies for the type.
 */

import { hashSha256Hex } from '@c15t/schema';
import { Data, Effect, Option } from 'effect';
import { SqlClient } from 'effect/sql';
import type { SqlError } from 'effect/sql';

import { currentTenantId, tenantScope } from '../db/tenant';
import type { Tenant } from '../db/tenant';
import { encodeTenantRow, encoder, toBoolean, toDate } from '../db/values';
import { D1Binding, d1Try } from '../sql/d1';

export interface LegalDocumentRelease {
	readonly type: string;
	readonly version: string;
	readonly hash: string;
	readonly effectiveDate: Date;
}

export interface SyncedPolicy {
	readonly id: string;
	readonly type: string;
	readonly version: string;
	readonly hash: string;
	readonly effectiveDate: Date;
	readonly isActive: boolean;
}

/**
 * Raised when a release reuses a hash under different metadata.
 *
 * The hash identifies the document's content, so the same hash claiming a
 * different version or effective date means the caller has two different ideas
 * about what a document says. Accepting either silently would corrupt the
 * record of what a subject actually consented to.
 */
export class LegalDocumentConflictError extends Data.TaggedError(
	'LegalDocumentConflictError'
)<{
	readonly message: string;
}> {}

/**
 * Deterministic policy id from tenant, type and content hash.
 *
 * Matches `buildLegalDocumentPolicyId` in `@c15t/backend` exactly — the same
 * inputs joined the same way — so re-syncing the same release through either
 * backend resolves to the same row rather than creating a second one.
 */
export const buildLegalDocumentPolicyId = async (input: {
	tenantId?: string;
	type: string;
	hash: string;
}): Promise<string> => {
	const digest = await hashSha256Hex(
		[input.tenantId ?? 'default', input.type, input.hash].join('|')
	);
	return `pol_${digest}`;
};

/**
 * Marks a release as the current one for its type.
 *
 * Idempotent: syncing the same release twice returns the same policy without
 * a second row.
 */
export const syncCurrent = Effect.fn('legalDocument.syncCurrent')(
	function* syncCurrent(
		release: LegalDocumentRelease
	): Generator<
		Effect.Effect<
			unknown,
			SqlError.SqlError | LegalDocumentConflictError,
			SqlClient.SqlClient | Tenant
		>,
		SyncedPolicy
	> {
		const sql = yield* SqlClient.SqlClient;
		// SQLite binds neither a Date nor a boolean; see `../db/values.ts`.
		const encode = yield* encoder;
		// From the scope, for the same reason the consent write path takes its
		// tenant from there: the reads below filter on the scope, and a route that
		// forgot to pass one wrote rows the instance could not then see.
		const tenantId = yield* currentTenantId;
		const id = yield* Effect.promise(() =>
			buildLegalDocumentPolicyId({
				hash: release.hash,
				tenantId,
				type: release.type,
			})
		);

		const scope = yield* tenantScope();
		const d1 = yield* Effect.serviceOption(D1Binding);

		if (Option.isSome(d1)) {
			const db = d1.value;
			const ownerTenantId = tenantId ?? null;
			const effectiveDate = release.effectiveDate.getTime();
			const now = Date.now();

			// Keep the existing domain error for a stored release that disagrees.
			const rejectConflict = Effect.gen(function* rejectConflict() {
				const [found] = yield* sql<{
					version: string;
					effectiveDate: unknown;
				}>`
					select ${sql('version')}, ${sql('effectiveDate')}
					from ${sql('consentPolicy')}
					where ${sql('id')} = ${id} and ${scope}
				`;

				if (
					found &&
					(found.version !== release.version ||
						toDate(found.effectiveDate).getTime() !==
							release.effectiveDate.getTime())
				) {
					return yield* new LegalDocumentConflictError({
						message: 'Release metadata conflicts with existing consent policy',
					});
				}
			});

			yield* rejectConflict;

			// Insert the requested release, or reactivate the identical one.
			const activate = db
				.prepare(`
				INSERT INTO "consentPolicy" (
					"id", "type", "version", "hash",
					"effectiveDate", "isActive", "createdAt", "tenantId"
				)
				VALUES (?, ?, ?, ?, ?, 1, ?, ?)
				ON CONFLICT ("id") DO UPDATE SET
					"isActive" = 1
			`)
				.bind(
					id,
					release.type,
					release.version,
					release.hash,
					effectiveDate,
					now,
					ownerTenantId
				);

			// Deactivate every other release of this type, for this tenant only.
			const deactivateOthers = db
				.prepare(`
				UPDATE "consentPolicy"
				SET "isActive" = 0
				WHERE "type" = ?
					AND "tenantId" IS ?
					AND "id" <> ?
					AND "isActive" = 1
			`)
				.bind(release.type, ownerTenantId, id);

			// A concurrent sync can create a conflicting id after the read, and a
			// trigger can silently ignore either write. Check both the metadata
			// and the single active release before the batch commits. Invalid
			// JSON aborts the batch without firing another write trigger.
			const guard = db
				.prepare(`
				SELECT json('c15t: active policy mismatch')
				WHERE NOT EXISTS (
					SELECT 1 FROM "consentPolicy"
					WHERE "id" = ? AND "tenantId" IS ? AND "type" = ?
						AND "version" = ? AND "hash" = ? AND "effectiveDate" = ?
						AND "isActive" = 1
				) OR EXISTS (
					SELECT 1 FROM "consentPolicy"
					WHERE "type" = ? AND "tenantId" IS ? AND "id" <> ?
						AND "isActive" = 1
				)
			`)
				.bind(
					id,
					ownerTenantId,
					release.type,
					release.version,
					release.hash,
					effectiveDate,
					release.type,
					ownerTenantId,
					id
				);

			yield* d1Try('legalDocument.syncCurrent', () =>
				db.batch([activate, deactivateOthers, guard])
			).pipe(
				// The guard may be what failed. Any other error stays as it was.
				Effect.catchTag('SqlError', (error) =>
					Effect.andThen(rejectConflict, Effect.fail(error))
				)
			);

			return {
				effectiveDate: release.effectiveDate,
				hash: release.hash,
				id,
				isActive: true,
				type: release.type,
				version: release.version,
			};
		}

		return yield* sql.withTransaction(
			// oxlint-disable-next-line no-shadow -- Preserve established bindings and assignment semantics.
			Effect.gen(function* syncCurrent() {
				const existing = yield* sql<{
					id: string;
					type: string;
					version: string;
					hash: string | null;
					// Engine-shaped rather than decoded: SQLite returns epoch
					// milliseconds and `0`/`1` where the others return a Date and a
					// boolean.
					effectiveDate: unknown;
					isActive: unknown;
				}>`select * from ${sql('consentPolicy')} where ${sql('id')} = ${id} and ${scope}`;

				// oxlint-disable-next-line prefer-destructuring -- Preserve declaration order, interface shape, and public compatibility.
				const [found] = existing;

				if (found) {
					// Same content hash must mean same metadata, or the caller has
					// two different ideas about what this document says.
					if (
						found.version !== release.version ||
						toDate(found.effectiveDate).getTime() !==
							release.effectiveDate.getTime()
					) {
						return yield* new LegalDocumentConflictError({
							message:
								'Release metadata conflicts with existing consent policy',
						});
					}

					// Scoped: without this, syncing a release for one tenant would
					// deactivate another tenant's active policy of the same type.
					yield* sql`
					update ${sql('consentPolicy')} set ${sql('isActive')} = ${encode(false)}
					where ${sql('type')} = ${release.type}
						and ${sql('isActive')} = ${encode(true)}
						and ${sql('id')} <> ${id} and ${scope}
				`;

					if (!toBoolean(found.isActive)) {
						yield* sql`
						update ${sql('consentPolicy')} set ${sql('isActive')} = ${encode(true)}
						where ${sql('id')} = ${id} and ${scope}
					`;
					}

					return {
						effectiveDate: toDate(found.effectiveDate),
						hash: found.hash ?? release.hash,
						id: found.id,
						isActive: true,
						type: found.type,
						version: found.version,
					};
				}

				yield* sql`
				update ${sql('consentPolicy')} set ${sql('isActive')} = ${encode(false)}
				where ${sql('type')} = ${release.type}
					and ${sql('isActive')} = ${encode(true)}
					and ${scope}
			`;

				yield* sql`
				insert into ${sql('consentPolicy')} ${sql.insert(
					yield* encodeTenantRow({
						createdAt: new Date(),
						effectiveDate: release.effectiveDate,
						hash: release.hash,
						id,
						isActive: true,
						type: release.type,
						version: release.version,
					})
				)}
			`;

				return {
					effectiveDate: release.effectiveDate,
					hash: release.hash,
					id,
					isActive: true,
					type: release.type,
					version: release.version,
				};
			})
		);
	}
);
