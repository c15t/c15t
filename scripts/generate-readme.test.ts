import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test } from 'vitest';

import { renderPackageReadme } from './generate-readme';

const readmes = [
	['.', 'pnpm add c15t', ['@inth/nextjs', '@inth/react']],
	['packages/c15t', 'pnpm add c15t', ['@inth/nextjs', '@inth/react']],
	['packages/nextjs', 'pnpm add @c15t/nextjs', ['@inth/nextjs']],
	['packages/react', 'pnpm add @c15t/react', ['@inth/react']],
	['packages/astro', 'pnpm add c15t', ['@inth/astro']],
	['packages/browser', 'npm install @c15t/browser', ['/sdk/html/quickstart']],
	['packages/core', 'pnpm add @c15t/core', ['@inth/sdk']],
	['packages/svelte', 'pnpm add c15t', ['@inth/svelte']],
	[
		'packages/tanstack-start',
		'pnpm add @c15t/tanstack-start',
		['@inth/tanstack-start'],
	],
	['packages/vue', 'pnpm add c15t', ['@inth/vue', '@inth/nuxt']],
	['packages/cli', 'pnpm dlx @c15t/cli setup', ['@inth/nextjs', '@inth/react']],
	[
		'packages/backend',
		'pnpm add @c15t/backend',
		['@inth/nextjs', '@inth/react'],
	],
] as const;

test.each(readmes.filter(([dir]) => dir !== '.'))(
	'%s ships the README produced by its current inputs',
	async (dir) => {
		const root = new URL(`../${dir}/`, import.meta.url);
		const generated = await renderPackageReadme(fileURLToPath(root));
		expect(readFileSync(new URL('README.md', root), 'utf8')).toBe(generated);
	}
);

test.each(readmes)(
	'%s explains the SDK choice before setup',
	(dir, install, adapters) => {
		const readme = readFileSync(
			new URL(`../${dir}/README.md`, import.meta.url),
			'utf8'
		);
		const [choice, setup] = readme.split('npx @inth/cli init');
		expect(setup).toBeDefined();
		for (const adapter of adapters) {
			expect(choice).toContain(adapter);
		}
		expect(choice).toContain('https://c15t.com/docs/self-host/quickstart');
		expect(choice).not.toContain(install);
		expect(choice).not.toContain('npx @inth/cli c15t');
		expect(setup).toContain(install);
		expect(setup).toContain('npx @inth/cli c15t');
	}
);
