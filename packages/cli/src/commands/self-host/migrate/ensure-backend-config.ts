/**
 * Finding, or creating, `c15t-backend.config.ts`.
 *
 * This replaces a 481-line adapter picker, and the shrinkage is the point
 * rather than a tidy-up. c15t 2.x asked which of five ORM adapters you used,
 * then which provider that adapter supported, then assembled a matching
 * `adapter:` expression and worked out the packages to install. Three of those
 * five adapters had no working migrator at the end of it, so the command
 * printed schema code at you to apply yourself.
 *
 * 3.0 connects to the database directly. There is one question worth asking —
 * which engine — and the answer is one of three. All three migrate.
 */

import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

import * as p from '@clack/prompts';
import { satisfies, valid, validRange } from 'semver';
import { z } from 'zod';

import { dependenciesOf, readPackageJson } from '~/commands/codemods/manifest';
import type { CliDatabaseOption } from '~/commands/self-host/migrate/resolve-d1';
import type { CliContext } from '~/context/types';
import { CliError } from '~/core/errors';

class Cancelled extends Error {
	stage: string;
	constructor(stage: string) {
		super('Operation cancelled.');
		this.stage = stage;
	}
}

export const CONFIG_FILENAME = 'c15t-backend.config.ts';

/** The engines c15t supports, and what each needs to connect. */
export const DIALECTS = {
	mysql: {
		driver: '@effect/sql-mysql2',
		envVar: 'DATABASE_URL',
		field: 'url',
		label: 'MySQL',
		placeholder: 'mysql://user:password@localhost:3306/c15t',
	},
	postgres: {
		driver: '@effect/sql-pg',
		envVar: 'DATABASE_URL',
		field: 'url',
		label: 'PostgreSQL',
		placeholder: 'postgres://user:password@localhost:5432/c15t',
	},
	sqlite: {
		driver: '@effect/sql-sqlite-node',
		envVar: 'DATABASE_PATH',
		field: 'filename',
		label: 'SQLite',
		placeholder: './c15t.db',
	},
} as const;

export type Dialect = keyof typeof DIALECTS;

// D1 connects through a Wrangler binding, so the config prompt in `DIALECTS`
// has nothing to ask for. The backend still loads a driver for it.
const DRIVERS = {
	d1: '@effect/sql-d1',
	mysql: DIALECTS.mysql.driver,
	postgres: DIALECTS.postgres.driver,
	sqlite: DIALECTS.sqlite.driver,
} as const;

const backendManifest = z.object({
	dependencies: z.object({ effect: z.string().optional() }).optional(),
	peerDependencies: z.record(z.string(), z.string()),
});
const driverManifest = z.object({ version: z.string() });

// Resolve peers from the backend that provides createMigrator. A different
// driver may be visible from the project root or the CLI itself.
const resolveDriver = (dialect: keyof typeof DRIVERS, cliUrl: string) => {
	const entry = createRequire(cliUrl).resolve('@c15t/backend');
	const require = createRequire(entry);
	// The backend exports dist/index.js but doesn't expose package.json.
	const manifest = backendManifest.safeParse(require('../package.json'));
	const driver = DRIVERS[dialect];
	const peer = manifest.data?.peerDependencies[driver];
	const required = peer && validRange(peer) ? peer : undefined;
	const effect = manifest.data?.dependencies?.effect;
	const effectVersion = effect && valid(effect);
	return { driver, effectVersion, require, required };
};

const driverDependencies = async (dialect: Dialect, projectRoot: string) => {
	const { driver, effectVersion, required } = resolveDriver(
		dialect,
		import.meta.url
	);
	const packages = [required ? `${driver}@${required}` : driver];
	if (dialect !== 'sqlite' && effectVersion) {
		const declared = dependenciesOf(await readPackageJson(projectRoot));
		if (!Object.hasOwn(declared, 'effect')) {
			packages.push(`effect@${effectVersion}`);
		}
	}
	return packages;
};

/** Check only the driver the backend will load. Custom layers own their clients. */
export const checkDatabaseDriver = (
	database: CliDatabaseOption,
	cliUrl = import.meta.url
) => {
	if (
		!database ||
		typeof database !== 'object' ||
		!('dialect' in database) ||
		!Object.hasOwn(DRIVERS, database.dialect)
	) {
		return;
	}
	const { driver, effectVersion, require, required } = resolveDriver(
		database.dialect,
		cliUrl
	);
	let manifestPath: string;
	let installed: string | undefined;
	try {
		manifestPath = require.resolve(`${driver}/package.json`);
		installed = driverManifest.safeParse(require(manifestPath)).data?.version;
	} catch {
		// Let the backend handle missing drivers and packages that hide metadata.
		return;
	}
	if (
		required &&
		installed &&
		valid(installed) &&
		!satisfies(installed, required)
	) {
		throw new CliError('MIGRATION_DRIVER_INCOMPATIBLE', {
			details: `Found ${driver}@${installed}. Install ${driver}@${required} to match @c15t/backend.`,
		});
	}

	// Postgres and MySQL pass a Redacted URL across the package boundary.
	// Each copy of Effect has its own registry, even at the same version.
	// SQLite and D1 pass no Redacted value.
	if (database.dialect === 'sqlite' || database.dialect === 'd1') {
		return;
	}
	let separate: boolean;
	try {
		separate =
			require.resolve('effect/Redacted') !==
			createRequire(manifestPath).resolve('effect/Redacted');
	} catch {
		// Without both modules, let the backend report the load failure.
		return;
	}
	if (separate) {
		const target = effectVersion
			? `effect@${effectVersion}`
			: 'the same version of effect';
		throw new CliError('MIGRATION_DRIVER_INCOMPATIBLE', {
			details: `${driver} and @c15t/backend load separate copies of effect. Make sure your app supports ${target}, then pin it in the backend project and deduplicate effect. Rerun the migration plan.`,
		});
	}
};

interface PromptDependencies {
	select: typeof p.select;
	isCancel: typeof p.isCancel;
}

const defaultPromptDependencies: PromptDependencies = {
	isCancel: p.isCancel,
	select: p.select,
};

export const pathExists = async function pathExists(
	filePath: string
): Promise<boolean> {
	try {
		await fs.access(filePath);
		return true;
	} catch {
		return false;
	}
};

/**
 * The generated config file.
 *
 * The connection is read from the environment rather than written into a file
 * that lands in version control — a database URL carries credentials. The 2.x
 * templates did the same, for the same reason.
 */
export const buildConfig = function buildConfig(dialect: Dialect): string {
	const { envVar, placeholder, field } = DIALECTS[dialect];

	// Postgres is the only engine that needs an isolation option: MySQL scopes
	// by database and SQLite by file, both of which the connection already
	// names. Commented rather than omitted so it is discoverable by whoever
	// shares a database with another application.
	const scoping =
		dialect === 'postgres'
			? "\n\t\t// Keep c15t's tables out of `public`, if you share this database:\n\t\t// schema: 'c15t',"
			: '';

	return `import { defineConfig } from '@c15t/backend';

export default defineConfig({
	database: {
		dialect: '${dialect}',
		// e.g. ${placeholder}
		${field}: process.env.${envVar} ?? '',${scoping}
	},
});
`;
};

const promptDialect = async function promptDialect(
	dependencies: PromptDependencies = defaultPromptDependencies
): Promise<Dialect> {
	const selected = await dependencies.select({
		message: 'Which database?',
		options: (Object.keys(DIALECTS) as Dialect[]).map((dialect) => ({
			label: DIALECTS[dialect].label,
			value: dialect,
		})),
	});

	if (dependencies.isCancel(selected)) {
		throw new Cancelled('dialect_select');
	}
	return selected;
};

export interface EnsuredConfig {
	readonly path: string;
	/** Driver packages to install. Empty when the config already existed. */
	readonly dependencies: string[];
}

/**
 * Returns the path to the backend config, creating one if there is none.
 *
 * @returns `null` when the operator cancels.
 */
export const ensureBackendConfig = async function ensureBackendConfig(
	context: CliContext,
	dependencies: PromptDependencies = defaultPromptDependencies
): Promise<EnsuredConfig | null> {
	const { cwd, logger } = context;
	const explicitConfig = context.flags?.config;
	const targetPath = path.resolve(
		cwd,
		typeof explicitConfig === 'string' ? explicitConfig : CONFIG_FILENAME
	);

	if (await pathExists(targetPath)) {
		logger.debug(`Backend config already exists at ${targetPath}`);
		// Nothing to install: whatever an existing config needs is already a
		// dependency, or it would never have loaded.
		return { dependencies: [], path: targetPath };
	}
	if (
		explicitConfig ||
		context.flags?.['non-interactive'] ||
		context.flags?.plan ||
		context.flags?.['dry-run']
	) {
		throw new CliError('CONFIG_NOT_FOUND', {
			details: `Backend config not found: ${targetPath}. Create it before planning or applying migrations.`,
		});
	}

	try {
		const dialect = await promptDialect(dependencies);
		await fs.writeFile(targetPath, buildConfig(dialect), 'utf8');
		logger.success(`Created ${path.relative(cwd, targetPath)}`);

		const { envVar } = DIALECTS[dialect];
		logger.note(
			`Remember to set ${envVar} in your environment or .env file.`,
			'Environment'
		);

		return {
			dependencies: await driverDependencies(dialect, context.projectRoot),
			path: targetPath,
		};
	} catch (err) {
		if (err instanceof Cancelled) {
			return context.error.handleCancel('Operation cancelled.', {
				command: 'ensure-backend-config',
				stage: err.stage,
			});
		}
		throw err;
	}
};
