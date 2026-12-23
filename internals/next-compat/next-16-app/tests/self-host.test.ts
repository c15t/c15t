import { expect, inject, it } from 'vitest';

it('renders the backend import in a Server Component', async () => {
	const response = await fetch(new URL('/self-host', inject('compatBaseURL')));
	expect(response.status).toBe(200);
	expect(await response.text()).toContain('<p>function</p>');
});

it.each(['c15t.js', 'c15t.headless.js', 'c15t.iab.js'])(
	'serves %s from the bundled backend',
	async (file) => {
		const url = new URL(`/api/self-host/${file}`, inject('compatBaseURL'));
		const response = await fetch(url);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toContain('text/javascript');
		expect(await response.text()).toContain('window.c15t');
	}
);
