/**
 * Creating `c15t-backend.config.ts`.
 *
 * The 2.x version of this asked for an adapter, then a provider, then a
 * connection, and assembled one of five different `adapter:` expressions with
 * a matching import prelude. There is one question now and one shape of
 * output, so what is left worth testing is narrow:
 *
 * - the generated file names the chosen engine and its right connection field;
 * - the connection comes from the environment, not from the file;
 * - an existing config is left alone;
 * - cancelling writes nothing.
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	buildConfig,
	checkDatabaseDriver,
	CONFIG_FILENAME,
	ensureBackendConfig,
} from './ensure-backend-config';
import type { Dialect } from './ensure-backend-config';

const prompts = {
	isCancel: (value: unknown) => value === Symbol.for('CANCEL'),
	select: vi.fn(),
};

const createMockContext = (cwd: string) => ({
	cwd,
	error: { handleCancel: vi.fn(() => null) },
	logger: { debug: vi.fn(), note: vi.fn(), success: vi.fn() },
	projectRoot: cwd,
});

const makeTmpDir = (prefix: string) =>
	fs.mkdtemp(path.join(os.tmpdir(), `${prefix}-`));

const readGenerated = (cwd: string) =>
	fs.readFile(path.join(cwd, CONFIG_FILENAME), 'utf8');

const selectResolves = (value: unknown) =>
	prompts.select.mockResolvedValueOnce(value);

beforeEach(() => {
	prompts.select.mockReset();
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('buildConfig', () => {
	it.each([
		['postgres', 'url', 'DATABASE_URL'],
		['mysql', 'url', 'DATABASE_URL'],
		['sqlite', 'filename', 'DATABASE_PATH'],
	] as const)('generates %s config', (dialect, field, envVar) => {
		const content = buildConfig(dialect as Dialect);

		expect(content).toContain(`dialect: '${dialect}'`);
		expect(content).toContain(`${field}: process.env.${envVar}`);
		expect(content).toContain('defineConfig');
	});

	it('uses filename rather than url for sqlite', () => {
		// SQLite takes a path, not a URL. Getting this wrong yields a config that
		// satisfies the union and fails at connect time.
		expect(buildConfig('sqlite')).not.toContain('url:');
		expect(buildConfig('postgres')).not.toContain('filename:');
	});
});

describe('checkDatabaseDriver', () => {
	const database = {
		dialect: 'postgres',
		url: 'postgres://localhost/test',
	} as const;
	let cwd: string;
	let cli: string;
	let backend: string;

	const writeDriver = async (
		root: string,
		name: string,
		version: string | null
	) => {
		const directory = path.join(root, 'node_modules/@effect', name);
		await fs.mkdir(directory, { recursive: true });
		await fs.writeFile(
			path.join(directory, 'package.json'),
			JSON.stringify({ version })
		);
	};

	beforeEach(async () => {
		cwd = await makeTmpDir('c15t-driver');
		cli = path.join(cwd, 'cli.mjs');
		backend = path.join(cwd, 'node_modules/@c15t/backend');
		await fs.mkdir(path.join(backend, 'dist'), { recursive: true });
		await fs.writeFile(
			path.join(backend, 'package.json'),
			JSON.stringify({
				dependencies: { effect: '4.0.0' },
				exports: './dist/index.js',
				peerDependencies: {
					'@effect/sql-d1': '4.0.0',
					'@effect/sql-mysql2': '4.0.0',
					'@effect/sql-pg': '4.0.0',
				},
			})
		);
		await fs.writeFile(path.join(backend, 'dist/index.js'), '');
	});

	afterEach(async () => {
		await fs.rm(cwd, { force: true, recursive: true });
	});

	it('reports the driver resolved by the backend even if the root has the right version', async () => {
		await writeDriver(cwd, 'sql-pg', '4.0.0');
		await writeDriver(backend, 'sql-pg', '4.1.7');
		expect(() => checkDatabaseDriver(database, cli)).toThrow(
			expect.objectContaining({
				code: 'MIGRATION_DRIVER_INCOMPATIBLE',
				context: {
					details:
						'Found @effect/sql-pg@4.1.7. Install @effect/sql-pg@4.0.0 to match @c15t/backend.',
				},
			})
		);
	});

	const addEffect = async (root: string) => {
		const dir = path.join(root, 'node_modules/effect');
		await fs.mkdir(dir, { recursive: true });
		await fs.writeFile(
			path.join(dir, 'package.json'),
			JSON.stringify({
				exports: { './Redacted': './Redacted.js' },
				version: '4.0.0',
			})
		);
		await fs.writeFile(path.join(dir, 'Redacted.js'), '');
	};

	it('accepts the pinned driver with shared Effect and ignores unused drivers', async () => {
		await addEffect(cwd);
		await writeDriver(cwd, 'sql-pg', '4.0.0');
		await writeDriver(cwd, 'sql-mysql2', '4.1.7');
		expect(() => checkDatabaseDriver(database, cli)).not.toThrow();
		expect(() =>
			checkDatabaseDriver(
				{ dialect: 'mysql', url: 'mysql://localhost/test' },
				cli
			)
		).toThrow('Incompatible database driver');
	});

	it('detects separate Effect copies even when both versions match', async () => {
		await writeDriver(cwd, 'sql-pg', '4.0.0');
		const driver = path.join(cwd, 'node_modules/@effect/sql-pg');
		await addEffect(cwd);
		await addEffect(driver);
		expect(() => checkDatabaseDriver(database, cli)).toThrow(
			expect.objectContaining({
				code: 'MIGRATION_DRIVER_INCOMPATIBLE',
				context: {
					details: expect.stringMatching(
						/@effect\/sql-pg and @c15t\/backend load separate copies of effect.*effect@4\.0\.0/u
					),
				},
			})
		);
	});

	const d1 = { binding: 'DB', dialect: 'd1' } as const;

	it('reports an incompatible D1 driver for a Wrangler binding', async () => {
		await writeDriver(cwd, 'sql-d1', '4.1.7');
		expect(() => checkDatabaseDriver(d1, cli)).toThrow(
			expect.objectContaining({
				code: 'MIGRATION_DRIVER_INCOMPATIBLE',
				context: {
					details:
						'Found @effect/sql-d1@4.1.7. Install @effect/sql-d1@4.0.0 to match @c15t/backend.',
				},
			})
		);
	});

	it('accepts a pinned D1 driver that has its own copy of Effect', async () => {
		await writeDriver(cwd, 'sql-d1', '4.0.0');
		await addEffect(cwd);
		await addEffect(path.join(cwd, 'node_modules/@effect/sql-d1'));
		expect(() => checkDatabaseDriver(d1, cli)).not.toThrow();
	});

	it('leaves driver loading to the backend when peer metadata is absent', async () => {
		await fs.writeFile(
			path.join(backend, 'package.json'),
			JSON.stringify({
				exports: './dist/index.js',
			})
		);
		await writeDriver(cwd, 'sql-pg', '4.0.0');
		expect(() => checkDatabaseDriver(database, cli)).not.toThrow();
	});

	it('does not recommend a version change for unreadable driver metadata', async () => {
		await writeDriver(cwd, 'sql-pg', null);
		expect(() => checkDatabaseDriver(database, cli)).not.toThrow();
	});

	it('leaves missing driver guidance to the backend', () => {
		expect(() => checkDatabaseDriver(database, cli)).not.toThrow();
	});
});

describe('ensureBackendConfig', () => {
	it.each([
		['postgres', '@effect/sql-pg'],
		['mysql', '@effect/sql-mysql2'],
	])(
		'pins the driver and shared Effect for a fresh %s project',
		async (dialect, driver) => {
			const cwd = await makeTmpDir('c15t-driver');
			await fs.writeFile(path.join(cwd, 'package.json'), '{}');
			selectResolves(dialect);

			const result = await ensureBackendConfig(
				createMockContext(cwd) as never,
				prompts
			);

			expect(result?.path).toBe(path.join(cwd, CONFIG_FILENAME));
			expect(result?.dependencies).toEqual([`${driver}@4.0.0`, 'effect@4.0.0']);
			expect(await readGenerated(cwd)).toContain(`dialect: '${dialect}'`);
		}
	);

	it('preserves an existing Effect dependency at the install root', async () => {
		const projectRoot = await makeTmpDir('c15t-existing-effect');
		const cwd = path.join(projectRoot, 'server');
		await fs.mkdir(cwd);
		await fs.writeFile(
			path.join(projectRoot, 'package.json'),
			JSON.stringify({ dependencies: { effect: '^4.2.1' } })
		);
		selectResolves('postgres');
		const result = await ensureBackendConfig(
			{ ...createMockContext(cwd), projectRoot } as never,
			prompts
		);
		expect(result?.dependencies).toEqual(['@effect/sql-pg@4.0.0']);
	});

	it('installs the matching driver for sqlite', async () => {
		const cwd = await makeTmpDir('c15t-sqlite');
		selectResolves('sqlite');

		const result = await ensureBackendConfig(
			createMockContext(cwd) as never,
			prompts
		);

		expect(result?.dependencies).toEqual(['@effect/sql-sqlite-node@4.0.0']);
	});

	it('leaves an existing config alone', async () => {
		const cwd = await makeTmpDir('c15t-existing');
		const existing = '// hand-written, do not clobber\n';
		await fs.writeFile(path.join(cwd, CONFIG_FILENAME), existing, 'utf8');

		const result = await ensureBackendConfig(
			createMockContext(cwd) as never,
			prompts
		);

		// Overwriting someone's configured backend would be the worst outcome of
		// running a migration command.
		expect(await readGenerated(cwd)).toBe(existing);
		expect(result?.dependencies).toEqual([]);
		expect(prompts.select).not.toHaveBeenCalled();
	});

	it('writes nothing when cancelled', async () => {
		const cwd = await makeTmpDir('c15t-cancel');
		selectResolves(Symbol.for('CANCEL'));
		const context = createMockContext(cwd);

		const result = await ensureBackendConfig(context as never, prompts);

		expect(result).toBeNull();
		expect(context.error.handleCancel).toHaveBeenCalled();
		await expect(readGenerated(cwd)).rejects.toThrow();
	});
	it('respects an explicit config path', async () => {
		const cwd = await makeTmpDir('c15t-custom-config');
		try {
			const target = path.join(cwd, 'custom.ts');
			await fs.writeFile(target, 'export default {};');
			const context = {
				...createMockContext(cwd),
				flags: { config: 'custom.ts', plan: true },
			} as unknown as Parameters<typeof ensureBackendConfig>[0];
			expect(await ensureBackendConfig(context, prompts)).toEqual({
				dependencies: [],
				path: target,
			});
			expect(prompts.select).not.toHaveBeenCalled();
		} finally {
			await fs.rm(cwd, { force: true, recursive: true });
		}
	});
	it('does not create configuration during a migration plan', async () => {
		const cwd = await makeTmpDir('c15t-plan-config');
		try {
			const context = {
				...createMockContext(cwd),
				flags: { plan: true },
			} as unknown as Parameters<typeof ensureBackendConfig>[0];
			await expect(ensureBackendConfig(context, prompts)).rejects.toThrow();
			expect(await fs.readdir(cwd)).toEqual([]);
			expect(prompts.select).not.toHaveBeenCalled();
		} finally {
			await fs.rm(cwd, { force: true, recursive: true });
		}
	});
});
