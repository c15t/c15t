/**
 * `c15t self-host migrate` — bring a database up to the current schema.
 *
 * The 2.x version of this command asked which ORM adapter you used, handed the
 * answer to fumadb, and then took one of two paths: a real migration for
 * Kysely and Mongo, or — for Drizzle, Prisma and TypeORM — writing a schema
 * file for the operator to apply themselves. It also could not migrate MySQL
 * at all, on any adapter.
 *
 * There is one path now. `migrate()` classifies the database, adopts it to the
 * frozen 2.0.0 baseline if it is behind, and applies whatever numbered
 * migrations the ledger has not recorded. Postgres, MySQL and SQLite alike.
 *
 * ## Dry run first, always
 *
 * The plan is computed and shown before anything is written, and applying it
 * needs an explicit yes. This is the one command in the CLI that writes to a
 * production database, and adopting a 1.x schema is not a small change.
 */

import type { DatabaseOption, Migrator } from '@c15t/backend';

import { installDependencies } from '~/commands/generate/options/utils/dependencies';
import {
	checkDatabaseDriver,
	ensureBackendConfig,
} from '~/commands/self-host/migrate/ensure-backend-config';
import { readDatabaseConfig } from '~/commands/self-host/migrate/read-config';
import {
	confirmApply,
	describePlan,
	isUpToDate,
} from '~/commands/self-host/migrate/report';
import { resolveMigrationDatabase } from '~/commands/self-host/migrate/resolve-d1';
import type { CliContext } from '~/context/types';
import { CliError } from '~/core/errors';
import { TelemetryEventName } from '~/utils/telemetry';

interface MigrateDependencies {
	checkDatabaseDriver: typeof checkDatabaseDriver;
	confirmApply: typeof confirmApply;
	createMigrator: (database: DatabaseOption) => Promise<Migrator>;
	describePlan: typeof describePlan;
	ensureBackendConfig: typeof ensureBackendConfig;
	installDependencies: typeof installDependencies;
	isUpToDate: typeof isUpToDate;
	readDatabaseConfig: typeof readDatabaseConfig;
	resolveMigrationDatabase: typeof resolveMigrationDatabase;
}

const defaultMigrateDependencies: MigrateDependencies = {
	checkDatabaseDriver,
	confirmApply,
	createMigrator: async (database) => {
		const { createMigrator } = await import('@c15t/backend');
		return createMigrator(database);
	},
	describePlan,
	ensureBackendConfig,
	installDependencies,
	isUpToDate,
	readDatabaseConfig,
	resolveMigrationDatabase,
};

export const migrate = async function migrate(
	context: CliContext,
	dependencies: MigrateDependencies = defaultMigrateDependencies
) {
	const { logger, telemetry } = context;
	const flags = context.flags ?? {};
	if ((flags.plan || flags['dry-run']) && flags.apply) {
		throw new CliError('CONFIG_INVALID', {
			details: 'Choose --plan or --apply, not both.',
		});
	}
	if (
		flags['non-interactive'] &&
		!(flags.plan || flags['dry-run'] || flags.apply)
	) {
		throw new CliError('CONFIG_INVALID', {
			details:
				'Supply --plan to inspect migrations or --apply to execute them.',
		});
	}
	telemetry.trackEvent(TelemetryEventName.MIGRATION_STARTED, {});

	const configResult = await dependencies.ensureBackendConfig(context);
	if (!configResult?.path) {
		throw new CliError('CONFIG_NOT_FOUND', {
			details: 'No backend config found.',
		});
	}

	if (configResult.dependencies.length > 0) {
		await dependencies.installDependencies({
			autoInstall: true,
			context,
			dependenciesToAdd: configResult.dependencies,
			saveExact: true,
		});
	}

	const database = await dependencies.readDatabaseConfig(
		context,
		configResult.path
	);
	dependencies.checkDatabaseDriver(database);

	// A D1 binding description becomes a live binding here, through a Wrangler
	// proxy that, like the migrator's pool, must be released for the process
	// to exit.
	const resolved = await dependencies.resolveMigrationDatabase(
		database,
		configResult.path
	);
	let migrator: Migrator | undefined;

	try {
		// Disposed at the end: it owns the connection pool, and a CLI process
		// holding one open does not exit.
		migrator = await dependencies.createMigrator(resolved.database);
		const planned = await migrator.plan();

		if (planned.blocked !== undefined) {
			// Refusing is the correct outcome, not a crash: the database is
			// recognisably c15t but not a shape we have a fixture for, and
			// guessing would rewrite consent records.
			logger.error(planned.blocked);
			telemetry.trackEvent(TelemetryEventName.MIGRATION_FAILED, {
				blocked: true,
			});
			throw new CliError('CONFIG_INVALID', { details: planned.blocked });
		}

		dependencies.describePlan(context, planned);
		telemetry.trackEvent(TelemetryEventName.MIGRATION_PLANNED, {
			success: true,
		});
		if (flags.plan || flags['dry-run']) {
			return { report: planned, status: 'planned' };
		}

		if (dependencies.isUpToDate(planned)) {
			logger.success('Database is already up to date.');
			return { report: planned, status: 'up-to-date' };
		}

		if (!flags.apply && !(await dependencies.confirmApply())) {
			logger.info('No changes made.');
			telemetry.trackEvent(TelemetryEventName.MIGRATION_FAILED, {
				execute: false,
			});
			return { report: planned, status: 'cancelled' };
		}

		const applied = await migrator.apply();

		logger.success(
			`Migration completed. ${applied.adoption.length} adoption step(s), ` +
				`${applied.pending.length} migration(s).`
		);
		telemetry.trackEvent(TelemetryEventName.MIGRATION_COMPLETED, {
			success: true,
		});
		return { report: applied, status: 'applied' };
	} finally {
		try {
			await migrator?.dispose();
		} finally {
			await resolved.dispose();
		}
	}
};
