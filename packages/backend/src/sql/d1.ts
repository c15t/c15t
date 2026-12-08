/**
 * Cloudflare D1 support that `SqlClient` cannot express.
 *
 * D1 has no interactive transactions: `sql.withTransaction` cannot hold a
 * transaction open across awaits. A `db.batch()` call is the unit of atomicity
 * instead, so code paths that must commit several writes together, such as a
 * change and its audit row, use the raw binding exposed here.
 *
 * @packageDocumentation
 */

import { Context, Effect } from 'effect';
import { SqlError } from 'effect/sql';

/**
 * The result of a D1 statement, as far as the backend reads it.
 * Matches `D1Result` from `@cloudflare/workers-types`.
 *
 * @public
 */
export interface D1Result<RowType = Record<string, unknown>> {
	readonly results: RowType[];
	readonly meta: { readonly changes: number };
}

/**
 * A prepared D1 statement, as far as the backend uses it.
 * Matches `D1PreparedStatement` from `@cloudflare/workers-types`.
 *
 * @public
 */
export interface D1PreparedStatement {
	readonly bind: (...values: unknown[]) => D1PreparedStatement;
	readonly first: <
		RowType = Record<string, unknown>,
	>() => Promise<RowType | null>;
	readonly all: <RowType = Record<string, unknown>>() => Promise<
		D1Result<RowType>
	>;
}

/**
 * A Cloudflare D1 database binding, as far as the backend uses it.
 * Matches `D1Database` from `@cloudflare/workers-types`, so a Worker's
 * `env` binding can be passed as is.
 *
 * @public
 */
export interface D1Database {
	readonly prepare: (query: string) => D1PreparedStatement;
	// oxlint-disable-next-line typescript/method-signature-style -- A method is checked bivariantly, which lets a Worker's binding, whose `batch` takes Cloudflare's richer statement type, satisfy this narrower interface.
	batch<RowType = unknown>(
		statements: D1PreparedStatement[]
	): Promise<D1Result<RowType>[]>;
}

/**
 * The D1 binding behind the current `SqlClient`, provided only when the
 * backend is configured with `{ dialect: 'd1' }`.
 *
 * Repositories read it with `Effect.serviceOption` and keep their transactional
 * path for every other database.
 *
 * @internal
 */
export const D1Binding = Context.Service<D1Database>('@c15t/backend/D1Binding');

/**
 * Runs a conditional write and its audit insert as one D1 batch.
 *
 * The write must affect zero or one row. The audit statement must be written
 * as `insert ... select ... where changes() = 1`, so it inserts only when the
 * write applied; the batch then commits both or neither.
 *
 * @param db - The D1 binding.
 * @param update - The conditional update or upsert.
 * @param audit - The audit insert guarded by `changes() = 1`.
 * @returns Whether the write applied.
 * @throws {Error} When the batch result does not show exactly matching
 *   write and audit counts, which means a statement was not written as
 *   required.
 *
 * @internal
 */
export const batchConditionalUpdate = async function batchConditionalUpdate(
	db: D1Database,
	update: D1PreparedStatement,
	audit: D1PreparedStatement
): Promise<{ updated: boolean }> {
	const results = await db.batch([update, audit]);
	const [updateResult, auditResult] = results;

	if (!updateResult || !auditResult || results.length !== 2) {
		throw new Error('D1 audited write: unexpected batch result count');
	}

	const updateCount = updateResult.meta.changes;
	const auditCount = auditResult.meta.changes;

	if ((updateCount !== 0 && updateCount !== 1) || auditCount !== updateCount) {
		throw new Error(
			`D1 audited write: write and audit counts differ (${updateCount}/${auditCount})`
		);
	}

	return { updated: updateCount === 1 };
};

/**
 * Lifts a D1 API call into an Effect that fails with `SqlError`, like
 * statements run through `SqlClient`.
 *
 * Errors are reported as `UnknownError`: D1 does not expose a SQLite result
 * code on every failure, so a finer classification would be a guess.
 *
 * @param operation - Name reported with the error.
 * @param run - The D1 call.
 * @returns The call's result.
 *
 * @internal
 */
export const d1Try = <ResultType>(
	operation: string,
	run: () => Promise<ResultType>
): Effect.Effect<ResultType, SqlError.SqlError> =>
	Effect.tryPromise({
		catch: (cause) =>
			new SqlError.SqlError({
				reason: new SqlError.UnknownError({
					cause,
					message: cause instanceof Error ? cause.message : String(cause),
					operation,
				}),
			}),
		try: run,
	});
