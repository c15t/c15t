import { once } from 'node:events';
import {
	cp,
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rename,
	rm,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

import { expect, inject, it } from 'vitest';

import { startProcess, stopProcess } from '../../../../scripts/browser-process';
import { getFreePort } from '../../shared/src/suite/global-setup';

it('serves the packed browser scripts after moving the webpack standalone app', async ({
	onTestFinished,
	signal,
}) => {
	const cell = inject('compatAppDir');
	const root = resolve(cell, '../../..');
	const scratch = join(root, '.test-apps');
	await mkdir(scratch, { recursive: true });
	const dir = await mkdtemp(join(scratch, 'webpack-'));
	onTestFinished(() => rm(dir, { force: true, recursive: true }));
	const app = join(dir, 'build');
	const output = join(dir, 'deploy');

	// Copy only the route and the cell's packed install. Keep the same
	// directory depth so Bun's relative dependency links still resolve.
	await cp(join(cell, 'node_modules'), join(app, 'node_modules'), {
		recursive: true,
		verbatimSymlinks: true,
	});
	await cp(join(cell, 'package.json'), join(app, 'package.json'));
	await cp(join(cell, 'app/api/self-host'), join(app, 'app/api/self-host'), {
		recursive: true,
	});
	await cp(
		join(cell, 'tests/webpack/next.config.ts'),
		join(app, 'next.config.ts')
	);
	const build = startProcess(
		[process.execPath, 'node_modules/next/dist/bin/next', 'build', '--webpack'],
		{ cwd: app }
	);
	onTestFinished(() => stopProcess(build.child));
	const [code] = await once(build.child, 'close', { signal });
	expect(code, build.logs()).toBe(0);

	// webpack can retain the original absolute path. Leaving it in place
	// would let the server read the build machine's scripts.
	await rename(join(app, '.next/standalone'), output);
	await rm(app, { recursive: true });
	const deployed = join(output, relative(root, app));
	const fromServer = createRequire(join(deployed, 'server.js'));
	const fromBackend = createRequire(fromServer.resolve('@c15t/backend'));
	const port = await getFreePort();
	const server = startProcess([process.execPath, 'server.js'], {
		cwd: deployed,
		env: { ...process.env, HOSTNAME: '127.0.0.1', PORT: String(port) },
	});
	onTestFinished(() => stopProcess(server.child));

	const baseURL = `http://127.0.0.1:${port}/api/self-host`;
	await expect
		.poll(
			async () => {
				const response = await fetch(`${baseURL}/c15t.js`, { method: 'HEAD' });
				return response.status;
			},
			{ timeout: 30_000 }
		)
		.toBe(200);

	await Promise.all(
		['c15t.js', 'c15t.headless.js', 'c15t.iab.js'].map(async (file) => {
			// A workspace install could otherwise hide a missing traced file.
			const script = await realpath(
				fromBackend.resolve(`@c15t/browser/${file}`)
			);
			expect(script).toBe(
				join(deployed, 'node_modules/@c15t/browser/dist', file)
			);
			const response = await fetch(`${baseURL}/${file}`);
			expect(response.status, file).toBe(200);
			expect(response.headers.get('content-type')).toContain('text/javascript');
			const bundle = await readFile(
				join(cell, 'node_modules/@c15t/browser/dist', file),
				'utf8'
			);
			expect((await response.text()).endsWith(bundle), file).toBe(true);
		})
	);
}, 300_000);
