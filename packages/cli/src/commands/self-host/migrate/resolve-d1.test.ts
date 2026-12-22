/**
 * Resolving a D1 binding description through Wrangler.
 *
 * Wrangler is an optional peer, so the case that matters most for operators
 * is the one where it is missing: the error has to say what to install rather
 * than surface a bare module resolution failure.
 */

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { resolveD1, resolveMigrationDatabase } from './resolve-d1';

const BACKEND_CONFIG = path.resolve('/project/c15t-backend.config.ts');
const MISSING_BINDING_RE = /No D1 binding named "CONSENT_DB"/u;
const EMPTY_BINDING_RE = /non-empty `binding`/u;
const NEEDS_WRANGLER_RE = /needs Wrangler/u;

const fakeD1 = () => ({
	batch: vi.fn(),
	prepare: vi.fn(),
});

const wranglerWith = (env: Record<string, unknown>) => {
	const dispose = vi.fn(() => Promise.resolve());
	const getPlatformProxy = vi.fn(() => Promise.resolve({ dispose, env }));
	return {
		dispose,
		getPlatformProxy,
		importWrangler: () => Promise.resolve({ getPlatformProxy }),
	};
};

describe('resolveMigrationDatabase', () => {
	it('passes connection descriptions through unchanged', async () => {
		const database = { dialect: 'postgres', url: 'postgres://x/y' } as const;
		const importWrangler = vi.fn();

		const resolved = await resolveMigrationDatabase(database, BACKEND_CONFIG, {
			importWrangler,
		});

		expect(resolved.database).toBe(database);
		await expect(resolved.dispose()).resolves.toBeUndefined();
		expect(importWrangler).not.toHaveBeenCalled();
	});
});

describe('resolveD1', () => {
	it('opens the binding from the Wrangler config beside the backend config', async () => {
		const db = fakeD1();
		const wrangler = wranglerWith({ CONSENT_DB: db });

		const resolved = await resolveD1(
			{ binding: 'CONSENT_DB', dialect: 'd1' },
			BACKEND_CONFIG,
			wrangler
		);

		expect(resolved.database).toEqual({ db, dialect: 'd1' });
		expect(wrangler.getPlatformProxy).toHaveBeenCalledWith({
			configPath: path.resolve('/project/wrangler.jsonc'),
			persist: { path: path.resolve('/project/.wrangler/state/v3') },
			remoteBindings: true,
		});

		await resolved.dispose();
		expect(wrangler.dispose).toHaveBeenCalledOnce();
	});

	it('resolves wranglerConfigPath relative to the backend config', async () => {
		const wrangler = wranglerWith({ CONSENT_DB: fakeD1() });

		await resolveD1(
			{
				binding: 'CONSENT_DB',
				dialect: 'd1',
				wranglerConfigPath: '../worker/wrangler.toml',
			},
			BACKEND_CONFIG,
			wrangler
		);

		expect(wrangler.getPlatformProxy).toHaveBeenCalledWith(
			expect.objectContaining({
				configPath: path.resolve('/worker/wrangler.toml'),
				persist: { path: path.resolve('/worker/.wrangler/state/v3') },
			})
		);
	});

	it('opens the binding of the requested Wrangler environment', async () => {
		const wrangler = wranglerWith({ CONSENT_DB: fakeD1() });

		await resolveD1(
			{ binding: 'CONSENT_DB', dialect: 'd1', environment: 'staging' },
			BACKEND_CONFIG,
			wrangler
		);

		expect(wrangler.getPlatformProxy).toHaveBeenCalledWith(
			expect.objectContaining({ environment: 'staging' })
		);
	});

	it('rejects an empty binding name before starting Wrangler', async () => {
		const importWrangler = vi.fn();

		await expect(
			resolveD1({ binding: ' ', dialect: 'd1' }, BACKEND_CONFIG, {
				importWrangler,
			})
		).rejects.toThrow(EMPTY_BINDING_RE);
		expect(importWrangler).not.toHaveBeenCalled();
	});

	it('explains how to install Wrangler when it is missing', async () => {
		const missing = Object.assign(new Error("Cannot find package 'wrangler'"), {
			code: 'ERR_MODULE_NOT_FOUND',
		});

		const outcome = resolveD1(
			{ binding: 'CONSENT_DB', dialect: 'd1' },
			BACKEND_CONFIG,
			{ importWrangler: () => Promise.reject(missing) }
		);

		await expect(outcome).rejects.toThrow(NEEDS_WRANGLER_RE);
		await expect(outcome).rejects.toHaveProperty('cause', missing);
	});

	it('explains when the installed Wrangler lacks getPlatformProxy', async () => {
		await expect(
			resolveD1({ binding: 'CONSENT_DB', dialect: 'd1' }, BACKEND_CONFIG, {
				importWrangler: () => Promise.resolve({}),
			})
		).rejects.toThrow(/Wrangler.*getPlatformProxy/u);
	});

	it('disposes a malformed Wrangler proxy before reporting its missing environment', async () => {
		const dispose = vi.fn(() => Promise.resolve());
		await expect(
			resolveD1({ binding: 'CONSENT_DB', dialect: 'd1' }, BACKEND_CONFIG, {
				importWrangler: () =>
					Promise.resolve({ getPlatformProxy: () => ({ dispose }) }),
			})
		).rejects.toThrow(/Wrangler.*env/u);
		expect(dispose).toHaveBeenCalledOnce();
	});

	it('rejects a Wrangler proxy without a dispose method', async () => {
		await expect(
			resolveD1({ binding: 'CONSENT_DB', dialect: 'd1' }, BACKEND_CONFIG, {
				importWrangler: () =>
					Promise.resolve({
						getPlatformProxy: () => ({ env: { CONSENT_DB: fakeD1() } }),
					}),
			})
		).rejects.toThrow(/Wrangler.*dispose/u);
	});

	it('rethrows other Wrangler load failures unchanged', async () => {
		const broken = new Error('wrangler failed to initialise');

		await expect(
			resolveD1({ binding: 'CONSENT_DB', dialect: 'd1' }, BACKEND_CONFIG, {
				importWrangler: () => Promise.reject(broken),
			})
		).rejects.toBe(broken);
	});

	it.each([
		['missing', {}],
		['not a D1 database', { CONSENT_DB: { get: vi.fn() } }],
	])('stops the proxy when the binding is %s', async (_case, env) => {
		const wrangler = wranglerWith(env);

		await expect(
			resolveD1(
				{ binding: 'CONSENT_DB', dialect: 'd1' },
				BACKEND_CONFIG,
				wrangler
			)
		).rejects.toThrow(MISSING_BINDING_RE);
		expect(wrangler.dispose).toHaveBeenCalledOnce();
	});
});

describe('default Wrangler resolution', () => {
	it('loads the Wrangler installed beside the backend config', async () => {
		const project = await mkdtemp(path.join(tmpdir(), 'c15t-d1-'));
		const wrangler = path.join(project, 'node_modules', 'wrangler');
		await mkdir(wrangler, { recursive: true });
		await writeFile(
			path.join(wrangler, 'package.json'),
			JSON.stringify({ main: 'index.js', name: 'wrangler' })
		);
		await writeFile(
			path.join(wrangler, 'index.js'),
			'exports.getPlatformProxy = async () => ({ env: { CONSENT_DB: { batch() {}, prepare() {} } }, dispose: async () => {} });'
		);

		try {
			const resolved = await resolveD1(
				{ binding: 'CONSENT_DB', dialect: 'd1' },
				path.join(project, 'c15t-backend.config.ts')
			);

			expect(resolved.database).toMatchObject({ dialect: 'd1' });
			await resolved.dispose();
		} finally {
			await rm(project, { force: true, recursive: true });
		}
	});
});
