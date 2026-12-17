import { c15tInstance } from '@c15t/backend';
// #region docs:self-host-route
import { defineEventHandler } from 'nuxt/server';

// #hide docs
let backend: ReturnType<typeof c15tInstance> | undefined;

// One instance per server process, created on the first request.
const getInstance = () => {
	backend ??= c15tInstance({
		basePath: '/api/self-host',
		database: { dialect: 'postgres', url: process.env.DATABASE_URL ?? '' },
		trustedOrigins: ['localhost'],
	});
	return Promise.resolve(backend);
};

// #endhide docs
export default defineEventHandler(async (event) => {
	const instance = await getInstance();
	return instance.handler(event.req);
});
// #endregion docs:self-host-route
