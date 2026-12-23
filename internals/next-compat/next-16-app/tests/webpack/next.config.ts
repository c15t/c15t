import { resolve } from 'node:path';

import type { NextConfig } from 'next';

export default {
	output: 'standalone',
	outputFileTracingIncludes: {
		'/api/self-host/*': [
			'./node_modules/@c15t/browser/package.json',
			'./node_modules/@c15t/browser/dist/c15t{,.headless,.iab}.js',
		],
	},
	// The temporary app's third-party dependencies live in Bun's store.
	outputFileTracingRoot: resolve('../../..'),
	serverExternalPackages: ['@c15t/backend'],
} satisfies NextConfig;
