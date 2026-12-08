/**
 * Resolving a Cloudflare D1 database for `self-host migrate`.
 *
 * A Worker receives its D1 database as a binding, which does not exist outside
 * the Workers runtime. The CLI therefore accepts a description of the binding
 * — its name and the Wrangler config that declares it — and asks Wrangler's
 * `getPlatformProxy` for a live binding.
 *
 * Wrangler decides whether that binding is local or remote from the binding's
 * own `remote` flag, so `wrangler.jsonc` stays the single source of truth for
 * which database a migration touches.
 */

import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import type { D1Database, DatabaseOption } from '@c15t/backend';

/** A D1 database described by its Wrangler binding, for the CLI only. */
export interface D1CliConfig {
	/** The `binding` name declared under `d1_databases` in the Wrangler config. */
	readonly binding: string;
	readonly dialect: 'd1';
	/**
	 * Wrangler environment (`env.<name>` in the Wrangler config) whose binding
	 * to open. Defaults to the top-level bindings.
	 */
	readonly environment?: string;
	/**
	 * Path to the Wrangler config, relative to the backend config file.
	 * Defaults to `./wrangler.jsonc`.
	 */
	readonly wranglerConfigPath?: string;
}

/** What `database` may hold in a backend config the CLI migrates. */
export type CliDatabaseOption = DatabaseOption | D1CliConfig;

/** A database option the backend accepts, and how to release it. */
export interface ResolvedDatabase {
	readonly database: DatabaseOption;
	readonly dispose: () => Promise<void>;
}

interface PlatformProxy {
	readonly env: Record<string, unknown>;
	readonly dispose: () => Promise<void>;
}

interface PlatformProxyOptions {
	readonly configPath: string;
	readonly environment?: string;
	readonly persist: { readonly path: string };
	readonly remoteBindings: boolean;
}

interface Wrangler {
	readonly getPlatformProxy: (
		options: PlatformProxyOptions
	) => Promise<PlatformProxy>;
}

interface ResolveD1Dependencies {
	readonly importWrangler: (backendConfigPath: string) => Promise<Wrangler>;
}

const defaultResolveD1Dependencies: ResolveD1Dependencies = {
	// Resolved from the project rather than from this file: under `npx` the CLI
	// lives in a cache that cannot see the project's dependencies.
	importWrangler: async (backendConfigPath) => {
		const resolved = createRequire(backendConfigPath).resolve('wrangler');
		return (await import(pathToFileURL(resolved).href)) as Wrangler;
	},
};

const DEFAULT_WRANGLER_CONFIG = './wrangler.jsonc';

/**
 * Whether a configured database is a D1 binding description.
 *
 * @param database - The `database` value from the backend config.
 * @returns `true` for `{ dialect: 'd1', binding }`.
 */
export const isD1CliConfig = function isD1CliConfig(
	database: CliDatabaseOption
): database is D1CliConfig {
	return (
		typeof database === 'object' &&
		database !== null &&
		'dialect' in database &&
		database.dialect === 'd1' &&
		'binding' in database
	);
};

const isModuleNotFound = (error: unknown): boolean =>
	error instanceof Error &&
	'code' in error &&
	(error.code === 'ERR_MODULE_NOT_FOUND' || error.code === 'MODULE_NOT_FOUND');

const isD1Database = (value: unknown): value is D1Database =>
	typeof value === 'object' &&
	value !== null &&
	typeof (value as Partial<D1Database>).prepare === 'function' &&
	typeof (value as Partial<D1Database>).batch === 'function';

const loadWrangler = async function loadWrangler(
	dependencies: ResolveD1Dependencies,
	backendConfigPath: string
): Promise<Wrangler> {
	try {
		return await dependencies.importWrangler(backendConfigPath);
	} catch (error) {
		if (isModuleNotFound(error)) {
			throw new Error(
				'Migrating a Cloudflare D1 database needs Wrangler. Install ' +
					'`wrangler` as a dev dependency of the project that holds the ' +
					'backend config, then run the command again.',
				{ cause: error }
			);
		}
		throw error;
	}
};

/**
 * Opens the D1 binding a backend config describes.
 *
 * @param database - The D1 binding description.
 * @param backendConfigPath - Absolute path of the backend config file;
 *   `wranglerConfigPath` is resolved against its directory.
 * @param dependencies - Overridable for tests.
 * @returns The binding as a backend database option, and a `dispose` that
 *   stops the Wrangler proxy.
 * @throws {Error} When the binding name is empty, Wrangler is not installed, or the
 *   Wrangler config declares no D1 binding with that name.
 */
export const resolveD1 = async function resolveD1(
	database: D1CliConfig,
	backendConfigPath: string,
	dependencies: ResolveD1Dependencies = defaultResolveD1Dependencies
): Promise<ResolvedDatabase> {
	if (typeof database.binding !== 'string' || database.binding.trim() === '') {
		throw new Error('A D1 database config needs a non-empty `binding`.');
	}

	const wranglerPath = path.resolve(
		path.dirname(backendConfigPath),
		database.wranglerConfigPath ?? DEFAULT_WRANGLER_CONFIG
	);
	const { getPlatformProxy } = await loadWrangler(
		dependencies,
		backendConfigPath
	);

	// Persist where `wrangler dev` does, so a local migration targets the same
	// database the Worker reads. `remoteBindings` defers to each binding's
	// `remote` flag rather than forcing every binding remote.
	const platform = await getPlatformProxy({
		configPath: wranglerPath,
		environment: database.environment,
		persist: {
			path: path.join(path.dirname(wranglerPath), '.wrangler/state/v3'),
		},
		remoteBindings: true,
	});

	const db = platform.env[database.binding];
	if (!isD1Database(db)) {
		await platform.dispose();
		const scope = database.environment
			? ` (environment "${database.environment}")`
			: '';
		throw new Error(
			`No D1 binding named "${database.binding}" in ${wranglerPath}${scope}.`
		);
	}

	return {
		database: { db, dialect: 'd1' },
		dispose: () => platform.dispose(),
	};
};

/**
 * Turns the configured `database` into an option the backend accepts.
 *
 * Connection descriptions and client layers pass through unchanged; a D1
 * binding description is opened through Wrangler.
 *
 * @param database - The `database` value from the backend config.
 * @param backendConfigPath - Absolute path of the backend config file.
 * @param dependencies - Overridable for tests.
 * @returns The database option and a `dispose` to call when finished.
 */
export const resolveMigrationDatabase = function resolveMigrationDatabase(
	database: CliDatabaseOption,
	backendConfigPath: string,
	dependencies: ResolveD1Dependencies = defaultResolveD1Dependencies
): Promise<ResolvedDatabase> {
	if (isD1CliConfig(database)) {
		return resolveD1(database, backendConfigPath, dependencies);
	}

	return Promise.resolve({
		database,
		dispose: () => Promise.resolve(),
	});
};
