/**
 * @packageDocumentation
 * Domain and configuration utilities for cookie storage.
 *
 * @remarks
 * This module provides helpers for working with cookie domains and
 * default configuration options.
 */

import { readCookieValueFromHeader } from './read-cookie-value-from-header';
import type { CookieOptions, StorageConfig } from './types';

/**
 * Gets default cookie options (respects config)
 *
 * @param config - Optional storage configuration
 * @returns Complete cookie options with all defaults filled in
 *
 * @internal
 */
export const getDefaultCookieOptions = function getDefaultCookieOptions(
	config?: StorageConfig
): Required<CookieOptions> {
	return {
		crossSubdomain: config?.crossSubdomain ?? false,
		domain: config?.defaultDomain ?? '',
		expiryDays: config?.defaultExpiryDays ?? 365,
		path: '/',
		sameSite: 'Lax',
		secure:
			typeof window !== 'undefined' && window.location.protocol === 'https:',
	};
};

/**
 * The host and every parent domain of it with at least two labels,
 * as cookie domains: `a.app.example.com`, `app.example.com`, `example.com`.
 * None for `localhost` or an IP address, which take host-only cookies.
 *
 * @internal
 */
export const cookieDomainsOf = function cookieDomainsOf(
	host: string
): string[] {
	if (!host.includes('.') || /^[\d.]+$/u.test(host) || host.includes(':')) {
		return [];
	}
	const labels = host.split('.');
	return labels.slice(0, -1).map((_, index) => labels.slice(index).join('.'));
};

const probedDomains = new Map<string, string>();

/**
 * Browsers reject cookies on public suffixes such as co.uk and github.io.
 * Try the broadest domain first and remove the probe even if reading throws.
 */
const acceptsCookie = function acceptsCookie(domain: string): boolean {
	const name = `c15t-domain-probe-${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
	const scope = `path=/; domain=${domain}; SameSite=Lax`;
	document.cookie = `${name}=1; max-age=10; ${scope}`;
	try {
		return readCookieValueFromHeader(document.cookie, name) === '1';
	} finally {
		document.cookie = `${name}=; max-age=0; ${scope}`;
	}
};

/**
 * Finds the broadest domain the browser accepts for a shared cookie.
 *
 * @returns A domain such as `.example.co.uk` for `app.example.co.uk`,
 * the hostname for localhost and IP addresses, or an empty string outside
 * the browser.
 *
 * @remarks
 * The first lookup sets and removes a temporary cookie. Successful lookups
 * are cached for the page. If cookies are unavailable, the helper falls back
 * to the last two labels and retries on the next call.
 *
 * @example
 * ```typescript
 * createPersistence({ kernel, storageConfig: { defaultDomain: getRootDomain() } });
 * ```
 *
 * @public
 */
export const getRootDomain = function getRootDomain(): string {
	if (typeof window === 'undefined') {
		return '';
	}
	const hostname = window.location.hostname.replace(/\.$/u, '');
	const known = probedDomains.get(hostname);
	if (known !== undefined) {
		return known;
	}
	const domains = cookieDomainsOf(hostname).reverse();
	if (typeof document !== 'undefined') {
		try {
			for (const candidate of domains) {
				const domain = `.${candidate}`;
				if (acceptsCookie(domain)) {
					probedDomains.set(hostname, domain);
					return domain;
				}
			}
		} catch {
			// Browser storage may be blocked until the visitor grants access.
		}
	}
	return domains[0] ? `.${domains[0]}` : hostname;
};
