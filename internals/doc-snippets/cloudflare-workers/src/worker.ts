// #region docs:cloudflare-d1-worker
import { c15tInstance, policyRulePresets } from '@c15t/backend';
import type { C15TInstance } from '@c15t/backend';

interface Env {
	CONSENT_DB: D1Database;
}

// Bindings arrive with each request, so build the backend on the first
// request and reuse it for every later request the isolate serves.
const instances = new WeakMap<D1Database, C15TInstance>();

const getBackend = (env: Env): C15TInstance => {
	let backend = instances.get(env.CONSENT_DB);
	if (backend === undefined) {
		backend = c15tInstance({
			basePath: '/api/c15t',
			database: { db: env.CONSENT_DB, dialect: 'd1' },
			manifest: { policyRules: [policyRulePresets.europeOptIn()] },
			trustedOrigins: ['example.com'],
		});
		instances.set(env.CONSENT_DB, backend);
	}
	return backend;
};

export default {
	fetch: (request, env) => getBackend(env).handler(request),
} satisfies ExportedHandler<Env>;
// #endregion docs:cloudflare-d1-worker
