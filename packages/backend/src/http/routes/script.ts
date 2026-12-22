/**
 * `GET /c15t.js` and `GET /c15t.headless.js` — the pre-configured
 * script-tag builds.
 *
 * Registered by `createApp` unless `script.enabled` is `false`.
 */

import { matchesIfNoneMatch } from '@c15t/schema/types';
import { describeRoute } from 'hono-openapi';

import type { RouteContext } from '../context';
import {
	buildScriptResponse,
	deriveBackendURL,
	loadScriptBundle,
} from '../script';
import type { ScriptVariant } from '../script';

export const register = function register({
	app,
	options,
}: RouteContext): void {
	const script = options.script ?? {};
	if (script.enabled === false) {
		return;
	}
	const routes: [string, ScriptVariant, string][] = [
		[
			script.iabPath ?? '/c15t.iab.js',
			'iab',
			'The consent runtime and IAB preference UI, configured for this backend',
		],
		[
			script.path ?? '/c15t.js',
			'full',
			'The consent banner as one script tag, configured for this backend',
		],
		[
			script.headlessPath ?? '/c15t.headless.js',
			'headless',
			'The consent runtime with no UI, configured for this backend',
		],
	];
	for (const [path, variant, summary] of routes) {
		app.get(path, describeRoute({ summary, tags: ['Script'] }), async (c) => {
			// Only a missing bundle gets the install hint; invalid configuration
			// is the operator's error and surfaces as one.
			let bundle: string;
			try {
				bundle = await loadScriptBundle(variant, script);
			} catch (error) {
				// The bundle ships in `@c15t/browser`; custom file paths can
				// be supplied through `script.bundles`.
				return c.json(
					{
						cause: { code: 'SCRIPT_UNAVAILABLE' },
						message: `Could not load the ${variant} script bundle: ${
							error instanceof Error ? error.message : String(error)
						}. Install @c15t/browser next to @c15t/backend, or set script.bundles.`,
					},
					503
				);
			}
			const result = await buildScriptResponse({
				backendURL:
					script.backendURL ??
					deriveBackendURL(c.req.url, path, options.basePath),
				bundle,
				cache: options.manifestCache,
				language: c.req.query('language') ?? null,
				manifest: options.manifest ?? {},
				options: script,
				variant,
			});
			// Same cache policy as /manifest: these scripts contain no visitor
			// data. The response hash validates the config and bundle bytes.
			c.header('Cache-Control', result.cacheControl);
			c.header('CDN-Cache-Control', result.cacheControl);
			c.header('ETag', result.etag);
			c.header('Content-Type', 'text/javascript; charset=utf-8');
			c.header('X-Content-Type-Options', 'nosniff');
			if (matchesIfNoneMatch(c.req.header('If-None-Match'), result.etag)) {
				return c.body(null, 304);
			}
			return c.body(result.body);
		});
	}
};
