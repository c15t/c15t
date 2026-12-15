import { fileURLToPath } from 'node:url';

import type { D1Database } from '@cloudflare/workers-types';
import { Effect, Layer } from 'effect';
import { getPlatformProxy } from 'wrangler';

import { toLayer } from '../db/connect';

/** A fresh local D1 database, even when the developer has remote bindings. */
export const createD1Platform = () =>
	getPlatformProxy<{ CONSENT_DB: D1Database }>({
		configPath: fileURLToPath(
			new URL('../../test-fixtures/d1.wrangler.jsonc', import.meta.url)
		),
		persist: false,
		remoteBindings: false,
	});

/** Each conformance case owns its binding until its runtime is disposed. */
export const d1Client = Layer.unwrap(
	Effect.gen(function* d1Layer() {
		const platform = yield* Effect.acquireRelease(
			Effect.promise(createD1Platform),
			(proxy) => Effect.promise(() => proxy.dispose())
		);
		return toLayer({ db: platform.env.CONSENT_DB, dialect: 'd1' }).pipe(
			Layer.orDie
		);
	})
);
