// #region docs:cloudflare-d1-migrate-config
// Read by `c15t self-host migrate` only. The Worker passes its binding to
// `c15tInstance` itself.
export default {
	database: {
		binding: 'CONSENT_DB',
		dialect: 'd1',
		wranglerConfigPath: './wrangler.jsonc',
	},
};
// #endregion docs:cloudflare-d1-migrate-config
