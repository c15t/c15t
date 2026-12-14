import { pathToFileURL } from 'node:url';

import { JSDOM } from 'jsdom';

const { app, options } = await import(pathToFileURL(process.argv[2]).href);
const page = new URL(process.argv[3] ?? '/deferred', 'https://fixture.example');

const render = async function render(url, headers) {
	const response = await app.render(new Request(url, { headers }));
	if (response.status !== 200) {
		throw new Error(
			`${url.pathname} returned ${response.status}: ${await response.text()}`
		);
	}
	return response.text();
};

const html = await render(page);
const href = JSDOM.fragment(html)
	.querySelector('link[rel="preload"][as="fetch"]')
	?.getAttribute('href');
if (!href) {
	throw new Error('Page did not preload a server island');
}

// Follow the page's URL, including Astro's encrypted props, for both visits.
const url = new URL(href, page);
const headers = { 'sec-gpc': '1', 'x-vercel-ip-country': 'DE' };
// A proxy only forwards paths under this page's base to the app.
// Astro's app.render alone also accepts requests outside that base.
const api = new URL(`${options.routePrefix}/`, page);
if (!api.href.startsWith(new URL('.', page).href)) {
	throw new Error(`Consent API outside the app's base: ${api.pathname}`);
}
JSON.parse(await render(new URL('init', api), headers));
JSON.parse(await render(new URL('manifest', api), headers));
const island = await render(url, headers);
const returning = await render(url, {
	...headers,
	cookie: `c15t=c.necessary:1,c.marketing:0,i.t:${Date.now()}`,
});
process.stdout.write(
	JSON.stringify({ html, island, path: url.pathname, returning })
);
