/**
 * Runs a command from the current package inside the official Playwright
 * image for the Playwright version that package resolves.
 *
 * Vercel CI's task images have no browser libraries, so the `test:chromium`
 * tasks run Vitest browser mode in this image instead. The repository is
 * mounted at the same path, so the container uses the dependencies Vercel CI
 * already installed. `vercel-ci-docker-run` adds Vercel CI's certificate
 * authority to the container; elsewhere this falls back to `docker run`.
 *
 * Usage, from a package directory:
 *   bun ../../scripts/run-in-playwright-image.ts vitest run
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [command, ...args] = process.argv.slice(2);
if (!command) {
	throw new Error('Pass the command to run, such as `vitest run`.');
}

const cwd = process.cwd();
const playwrightManifest = createRequire(join(cwd, 'package.json')).resolve(
	'playwright/package.json'
);
const { version } = JSON.parse(readFileSync(playwrightManifest, 'utf8')) as {
	version: string;
};
const repository = Bun.spawnSync(['git', 'rev-parse', '--show-toplevel'], {
	cwd,
})
	.stdout.toString()
	.trim();
const docker = Bun.which('vercel-ci-docker-run')
	? ['vercel-ci-docker-run']
	: ['docker', 'run'];

const child = Bun.spawn(
	[
		...docker,
		'--rm',
		'--init',
		'--ipc=host',
		'--user',
		'root',
		'--volume',
		`${repository}:${repository}`,
		'--workdir',
		cwd,
		'--env',
		'CI=true',
		// Resolve bins the way `bun run` does: the package's, then the root's.
		'--env',
		`PATH=${join(cwd, 'node_modules/.bin')}:${join(repository, 'node_modules/.bin')}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
		`mcr.microsoft.com/playwright:v${version}`,
		command,
		...args,
	],
	{ stderr: 'inherit', stdin: 'inherit', stdout: 'inherit' }
);
process.exitCode = await child.exited;
