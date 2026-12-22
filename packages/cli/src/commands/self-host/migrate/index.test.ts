/**
 * The migrate command's control flow.
 *
 * The database work itself is tested against real Postgres, MySQL and SQLite
 * in `@c15t/backend`. What matters here is the decision-making around it,
 * because this is the one command that writes to a production database:
 *
 * - a blocked plan stops, and nothing is applied;
 * - an up-to-date database says so instead of prompting;
 * - declining the confirmation applies nothing;
 * - the pool is released whichever way the command exits.
 */

import type { D1Database } from '@c15t/backend';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { migrate } from './index';
import { resolveMigrationDatabase } from './resolve-d1';
import type { CliDatabaseOption } from './resolve-d1';

const plan = vi.fn();
const apply = vi.fn();
const dispose = vi.fn(() => Promise.resolve());
const confirmApply = vi.fn();

const dependencies = {
	checkDatabaseDriver: vi.fn(),
	confirmApply,
	createMigrator: vi.fn(() => Promise.resolve({ apply, dispose, plan })),
	describePlan: vi.fn(),
	ensureBackendConfig: vi.fn(() =>
		Promise.resolve({
			dependencies: [],
			path: '/abs/c15t-backend.config.ts',
		})
	),
	installDependencies: vi.fn(() => Promise.resolve()),
	isUpToDate: (report: { adoption: unknown[]; pending: unknown[] }) =>
		report.adoption.length === 0 && report.pending.length === 0,
	readDatabaseConfig: vi.fn((): Promise<CliDatabaseOption> =>
		Promise.resolve({
			dialect: 'postgres',
			url: 'postgres://localhost/c15t',
		})
	),
	resolveMigrationDatabase: vi.fn(resolveMigrationDatabase),
};

const DATABASE_CLASSIFICATION_KEY = 'shape';
const assignInOrder = Object.assign;

const report = (over: Record<string, unknown> = {}) =>
	assignInOrder(
		{},
		{ [DATABASE_CLASSIFICATION_KEY]: { _tag: 'Empty' } },
		{ adoption: ['Create "subject"'] },
		{ pending: ['2-hot-path-indexes'] },
		{ retained: [] },
		{ blocked: undefined },
		{ applied: false },
		{ drift: [] },
		over
	);

const createMockContext = function createMockContext() {
	return {
		cwd: '/tmp/project',
		flags: {},
		logger: {
			debug: vi.fn(),
			error: vi.fn(),
			info: vi.fn(),
			message: vi.fn(),
			note: vi.fn(),
			success: vi.fn(),
		},
		telemetry: { trackEvent: vi.fn() },
	} as unknown as Parameters<typeof migrate>[0];
};

describe('migrate command', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		confirmApply.mockResolvedValue(true);
		plan.mockResolvedValue(report());
		apply.mockResolvedValue(report({ applied: true }));
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fails when there is no backend config', async () => {
		(
			dependencies.ensureBackendConfig as unknown as ReturnType<typeof vi.fn>
		).mockResolvedValueOnce(null);
		const context = createMockContext();

		await expect(migrate(context, dependencies)).rejects.toThrow();
		expect(dependencies.readDatabaseConfig).not.toHaveBeenCalled();
	});

	it('stops before creating a migrator when the driver is incompatible', async () => {
		dependencies.checkDatabaseDriver.mockImplementationOnce(() => {
			throw new Error('Incompatible database driver');
		});
		await expect(migrate(createMockContext(), dependencies)).rejects.toThrow(
			'Incompatible database driver'
		);
		expect(dependencies.createMigrator).not.toHaveBeenCalled();
	});

	it('installs the exact driver and Effect before loading the config', async () => {
		const packages = ['@effect/sql-pg@4.0.0', 'effect@4.0.0'];
		const installed = vi.fn<() => void>();
		dependencies.installDependencies.mockImplementationOnce(() =>
			Promise.resolve().then(installed)
		);
		await migrate(createMockContext(), {
			...dependencies,
			ensureBackendConfig: () =>
				Promise.resolve({
					dependencies: packages,
					path: '/abs/c15t-backend.config.ts',
				}),
		});
		expect(dependencies.installDependencies).toHaveBeenCalledWith(
			expect.objectContaining({ dependenciesToAdd: packages, saveExact: true })
		);
		expect(installed).toHaveBeenCalledBefore(dependencies.readDatabaseConfig);
	});

	it('plans before applying', async () => {
		const context = createMockContext();
		await migrate(context, dependencies);

		expect(plan).toHaveBeenCalledTimes(1);
		expect(apply).toHaveBeenCalledTimes(1);
		// The dry run has to come first, or the operator is confirming a plan
		// that already ran.
		expect(plan.mock.invocationCallOrder[0] as number).toBeLessThan(
			apply.mock.invocationCallOrder[0] as number
		);
	});

	it('applies nothing when the plan is blocked', async () => {
		plan.mockResolvedValue(
			report({ blocked: 'Refusing to migrate an unrecognised database.' })
		);
		const context = createMockContext();

		await expect(migrate(context, dependencies)).rejects.toThrow();

		expect(apply).not.toHaveBeenCalled();
		expect(context.logger.error).toHaveBeenCalledWith(
			expect.stringContaining('unrecognised')
		);
	});

	it('does not prompt when the database is already up to date', async () => {
		plan.mockResolvedValue(report({ adoption: [], pending: [] }));
		const context = createMockContext();

		await migrate(context, dependencies);

		expect(confirmApply).not.toHaveBeenCalled();
		expect(apply).not.toHaveBeenCalled();
		expect(context.logger.success).toHaveBeenCalledWith(
			expect.stringContaining('already up to date')
		);
	});

	it('applies nothing when the operator declines', async () => {
		confirmApply.mockResolvedValue(false);
		const context = createMockContext();

		await migrate(context, dependencies);

		expect(apply).not.toHaveBeenCalled();
	});

	it('releases the pool even when planning throws', async () => {
		plan.mockRejectedValue(new Error('connection refused'));
		const context = createMockContext();

		await expect(migrate(context, dependencies)).rejects.toThrow(
			'connection refused'
		);

		// A CLI process holding a pool open does not exit.
		expect(dispose).toHaveBeenCalledTimes(1);
	});
});

describe('explicit migration modes', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		plan.mockResolvedValue(report());
		apply.mockResolvedValue(report({ applied: true }));
	});
	it('returns a plan without applying or prompting', async () => {
		const context = createMockContext();
		context.flags = { 'non-interactive': true, plan: true };
		expect(await migrate(context, dependencies)).toMatchObject({
			status: 'planned',
		});
		expect(apply).not.toHaveBeenCalled();
		expect(confirmApply).not.toHaveBeenCalled();
		expect(dispose).toHaveBeenCalledOnce();
	});
	it('applies an explicitly requested plan without prompting', async () => {
		const context = createMockContext();
		context.flags = { apply: true, 'non-interactive': true };
		expect(await migrate(context, dependencies)).toMatchObject({
			status: 'applied',
		});
		expect(apply).toHaveBeenCalledOnce();
		expect(confirmApply).not.toHaveBeenCalled();
	});
	it('requires an explicit operation without a terminal', async () => {
		const context = createMockContext();
		context.flags = { 'non-interactive': true };
		await expect(migrate(context, dependencies)).rejects.toThrow();
		expect(plan).not.toHaveBeenCalled();
	});
	it('rejects conflicting modes before connecting', async () => {
		const context = createMockContext();
		context.flags = { apply: true, plan: true };
		await expect(migrate(context, dependencies)).rejects.toThrow();
		expect(plan).not.toHaveBeenCalled();
	});
});

describe('D1 migration lifecycle', () => {
	const binding: D1Database = {
		batch: () => Promise.resolve([]),
		prepare: () => {
			throw new Error('The mocked migrator should not execute SQL');
		},
	};

	beforeEach(() => {
		vi.clearAllMocks();
		plan.mockResolvedValue(report());
		apply.mockResolvedValue(report({ applied: true }));
	});

	it('resolves D1 before planning', async () => {
		const db = {
			binding: 'c15t_consent',
			dialect: 'd1' as const,
			wranglerConfigPath: './wrangler.jsonc',
		};

		dependencies.readDatabaseConfig.mockResolvedValueOnce(db);

		const resolvedDb = {
			db: binding,
			dialect: 'd1' as const,
		};

		const disposeProxy = vi.fn(async () => {});

		dependencies.resolveMigrationDatabase.mockResolvedValueOnce({
			database: resolvedDb,
			dispose: disposeProxy,
		});

		const context = createMockContext();
		context.flags = { plan: true };

		await expect(migrate(context, dependencies)).resolves.toMatchObject({
			status: 'planned',
		});

		expect(dependencies.resolveMigrationDatabase).toHaveBeenCalledWith(
			db,
			'/abs/c15t-backend.config.ts'
		);

		expect(dependencies.createMigrator).toHaveBeenCalledWith(resolvedDb);

		expect(apply).not.toHaveBeenCalled();
		expect(dispose).toHaveBeenCalledOnce();
		expect(disposeProxy).toHaveBeenCalledOnce();
	});

	it('releases the D1 proxy when planning fails', async () => {
		const disposeProxy = vi.fn(async () => {});

		dependencies.resolveMigrationDatabase.mockResolvedValueOnce({
			database: {
				db: binding,
				dialect: 'd1',
			},
			dispose: disposeProxy,
		});

		plan.mockRejectedValueOnce(new Error('D1 unavailable'));

		const context = createMockContext();
		context.flags = { plan: true };

		await expect(migrate(context, dependencies)).rejects.toThrow(
			'D1 unavailable'
		);

		expect(dispose).toHaveBeenCalledOnce();
		expect(disposeProxy).toHaveBeenCalledOnce();
	});

	it('releases D1 even if creating the migrator fails', async () => {
		const disposeProxy = vi.fn(async () => {});

		dependencies.resolveMigrationDatabase.mockResolvedValueOnce({
			database: {
				db: binding,
				dialect: 'd1',
			},
			dispose: disposeProxy,
		});

		dependencies.createMigrator.mockImplementationOnce(() => {
			throw new Error('runtime unavailable');
		});

		await expect(migrate(createMockContext(), dependencies)).rejects.toThrow(
			'runtime unavailable'
		);

		expect(disposeProxy).toHaveBeenCalledOnce();
	});
});
