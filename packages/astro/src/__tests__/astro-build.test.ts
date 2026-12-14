/**
 * Builds a real Astro site and reads what reaches the page.
 *
 * The dialog islands load through an `import()` in the page script, and
 * whether Astro keeps the CSS those chunks import has changed between
 * versions: Astro 7 deletes it as unused. Only a real build shows which
 * stylesheets a page can reach, so this one runs Astro 7 itself.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import iabBannerClasses from '@c15t/ui/styles/components/iab-consent-banner';
import iabPanelClasses from '@c15t/ui/styles/components/iab-consent-dialog';
import panelClasses from '@c15t/ui/styles/components/panel';
import { preferenceItemVariants } from '@c15t/ui/styles/primitives';
import astro from 'astro/package.json';
import { JSDOM } from 'jsdom';
import { gte } from 'semver';
import { afterAll, describe, expect, it } from 'vitest';

const FIXTURE = fileURLToPath(
	new URL('../../test/fixtures/astro-7', import.meta.url)
);

// The CLI rather than `build()` from `astro`: under this suite's Vite
// config, `astro` resolves to its browser stub. The fixture's config loads
// the built `@c15t/astro`, so run `build` before this file.
const ASTRO_CLI = join(
	dirname(createRequire(import.meta.url).resolve('astro/package.json')),
	'bin/astro.mjs'
);

const outDirs: string[] = [];

afterAll(async () => {
	await Promise.all(
		outDirs.map((dir) => rm(dir, { force: true, recursive: true }))
	);
});

const buildFixture = async function buildFixture(
	ui: 'react' | 'svelte',
	iab = false,
	deferred?: 'default' | 'custom'
): Promise<string> {
	// Astro renames prerendered assets. Its output must share the source
	// filesystem; /tmp can be mounted separately in a linked worktree.
	const buildDir = join(FIXTURE, '.astro');
	await mkdir(buildDir, { recursive: true });
	const outDir = await mkdtemp(join(buildDir, `c15t-${ui}-`));
	outDirs.push(outDir);
	await promisify(execFile)(
		process.execPath,
		[ASTRO_CLI, 'build', '--root', FIXTURE, '--outDir', outDir],
		{
			env: {
				...process.env,
				ASTRO_TELEMETRY_DISABLED: '1',
				C15T_ASTRO_CACHE_DIR: join(outDir, '.astro'),
				C15T_DEFERRED: deferred ?? '',
				C15T_IAB: iab ? '1' : '0',
				C15T_UI: ui,
				C15T_VITE_CACHE_DIR: join(outDir, '.vite'),
			},
		}
	);
	return outDir;
};

/**
 * Build the fixture and return every stylesheet its page can reach: the ones
 * the HTML links or inlines, and the ones a script links at runtime by URL.
 *
 * @param ui - The dialog adapter to build with.
 * @param iab - Whether to build the IAB banner and dialog.
 * @returns The HTML, inline and linked initial CSS, and reachable deferred CSS.
 */
const buildReachableCSS = async function buildReachableCSS(
	ui: 'react' | 'svelte',
	iab = false
): Promise<{
	css: string;
	html: string;
	initialCSS: string;
	deferredCSS: string;
}> {
	const outDir = await buildFixture(ui, iab);
	const html = await readFile(join(outDir, 'index.html'), 'utf8');
	const assets = await readdir(join(outDir, '_astro'));
	const scripts = await Promise.all(
		assets
			.filter((name) => name.endsWith('.js'))
			.map((name) => readFile(join(outDir, '_astro', name), 'utf8'))
	);
	const references = [html, ...scripts].join('\n');
	const reachable = assets.filter(
		(name) => name.endsWith('.css') && references.includes(name)
	);
	const inline = [
		...html.matchAll(/<style[^>]*>(?<css>[\s\S]*?)<\/style>/gu),
	].map((match) => match.groups?.css ?? '');
	const linked = await Promise.all(
		reachable.map((name) => readFile(join(outDir, '_astro', name), 'utf8'))
	);
	const initialLinks = reachable.filter((name) => html.includes(name));
	const initialLinked = await Promise.all(
		initialLinks.map((name) => readFile(join(outDir, '_astro', name), 'utf8'))
	);
	return {
		css: [...linked, ...inline].join('\n'),
		deferredCSS: linked.join('\n'),
		html,
		initialCSS: [...initialLinked, ...inline].join('\n'),
	};
};

describe('an Astro build', () => {
	// The dialog renders these class names; without rules for them it opens
	// as unstyled text at the bottom of the page.
	const dialogSelectors = [`.${panelClasses.root}`, `.${panelClasses.card}`];

	it('gives the React dialog its stylesheet', async () => {
		const { css } = await buildReachableCSS('react');
		for (const selector of dialogSelectors) {
			expect(css).toContain(selector);
		}
	}, 60_000);

	it('gives the Svelte dialog its stylesheets', async () => {
		const { css } = await buildReachableCSS('svelte');
		for (const selector of dialogSelectors) {
			expect(css).toContain(selector);
		}
		// The Svelte dialog also renders the primitive class maps.
		const [itemClass] = preferenceItemVariants().root().split(' ');
		expect(itemClass).toBeTruthy();
		expect(css).toContain(`.${itemClass}`);
	}, 60_000);

	it.each(['react', 'svelte'] as const)(
		'puts IAB banner CSS in the server HTML and defers both panel sheets for %s',
		async (ui) => {
			const { deferredCSS, html, initialCSS } = await buildReachableCSS(
				ui,
				true
			);
			expect(
				html.match(/data-c15t-styles="c15t-iab-first-paint"/gu)
			).toHaveLength(1);
			expect(
				html.indexOf('data-c15t-styles="c15t-iab-first-paint"')
			).toBeLessThan(html.indexOf('</head>'));
			expect(html).toContain('data-testid="iab-consent-banner-root"');
			expect(html).not.toMatch(/<link[^>]*rel="stylesheet"/u);
			expect(initialCSS).toContain(`.${iabBannerClasses.card}`);
			expect(initialCSS).not.toContain(`.${iabPanelClasses.card}`);
			expect(initialCSS).not.toContain(`.${panelClasses.card}`);
			expect(deferredCSS).toContain(`.${iabPanelClasses.card}`);
			expect(deferredCSS).toContain(`.${panelClasses.card}`);
		},
		60_000
	);

	// Astro 7.4 ignores serverIslands but still prepends the site's base.
	const customPrefix = gte(astro.version, '7.5.0')
		? '/app1/_internal-islands/'
		: '/_server-islands/';

	it.each([
		['default', '/deferred', '/_server-islands/ConsentBanner'],
		['custom', '/shop/deferred', `/shop${customPrefix}ConsentBanner`],
	] as const)(
		'resolves consent for each visit to the %s server island at %s',
		async (variant, page, expectedPath) => {
			const outDir = await buildFixture('svelte', false, variant);
			const { stdout } = await promisify(execFile)(process.execPath, [
				join(FIXTURE, 'render-deferred.mjs'),
				join(outDir, 'server', 'entry.mjs'),
				page,
			]);
			const result: unknown = JSON.parse(stdout);
			assert.ok(result && typeof result === 'object');
			assert.ok('html' in result && typeof result.html === 'string');
			assert.ok('island' in result && typeof result.island === 'string');
			assert.ok('path' in result && typeof result.path === 'string');
			assert.ok('returning' in result && typeof result.returning === 'string');
			const { html, island, path, returning } = result;
			expect(path).toBe(expectedPath);
			expect(html.match(/data-c15t-styles="c15t-first-paint"/gu)).toHaveLength(
				1
			);
			expect(island).not.toContain('data-c15t-styles');
			const banner = 'data-testid="consent-banner-root"';
			expect(html).not.toContain(banner);
			expect(island).toContain(banner);
			expect(returning).not.toContain(banner);
			expect(returning).toContain('data-c15t-config');

			const config = JSDOM.fragment(island).querySelector('[data-c15t-config]');
			expect(JSON.parse(config?.textContent ?? 'null')).toMatchObject({
				initialLocation: { countryCode: 'DE' },
				initialPrivacySignals: { gpc: true },
			});
			const vendor = JSDOM.fragment(html).querySelector(
				'script[src="https://vendor.example/pixel.js"]'
			);
			expect(vendor?.getAttribute('type')).toBe('text/plain');
		},
		60_000
	);
});
