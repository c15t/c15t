// @vitest-environment jsdom
/// <reference types="vitest/jsdom" />

import { expect, test, vi } from 'vitest';

import { deleteCookie, getRootDomain, writeCookie } from '..';

const config = { crossSubdomain: true };

test.each([
	['app.example.co.uk', 'example.co.uk'],
	['shop.example.com.au', 'example.com.au'],
	['my-app.vercel.app', 'my-app.vercel.app'],
	['user.github.io', 'user.github.io'],
])('shares and clears consent under %s', (host, domain) => {
	jsdom.reconfigure({ url: `https://${host}/` });
	expect(writeCookie('c15t', 'choice', undefined, config).verified).toBe(true);
	expect(getRootDomain()).toBe(`.${domain}`);
	expect(document.cookie).toBe('c15t=choice');

	jsdom.reconfigure({ url: `https://other.${domain}/` });
	expect(document.cookie).toBe('c15t=choice');
	deleteCookie('c15t', undefined, config);

	jsdom.reconfigure({ url: `https://${host}/` });
	expect(document.cookie).toBe('');
});

test('a blocked cookie read leaves no probe and allows a later retry', () => {
	jsdom.reconfigure({ url: 'https://app.retry.co.uk/' });
	// Let the browser reject .co.uk, then block the read after a successful write.
	const read = vi
		.spyOn(document, 'cookie', 'get')
		.mockReturnValueOnce('')
		.mockImplementation(() => {
			throw new Error('Cookies blocked');
		});
	try {
		expect(() => getRootDomain()).not.toThrow();
	} finally {
		read.mockRestore();
	}
	expect(document.cookie).toBe('');
	expect(getRootDomain()).toBe('.retry.co.uk');
});
