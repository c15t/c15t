// #region docs:browser-banner title="components/browser-banner.tsx"
'use client';

import dynamic from 'next/dynamic';

export const BrowserBanner = dynamic(
	async () => (await import('c15t/next')).ConsentBanner,
	{ ssr: false }
);
// #endregion docs:browser-banner
