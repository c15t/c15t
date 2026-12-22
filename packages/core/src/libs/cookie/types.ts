/**
 * @packageDocumentation
 * Type definitions for cookie storage functionality.
 *
 * @remarks
 * This module contains all type definitions and interfaces used across
 * the cookie storage implementation.
 */

/**
 * Storage configuration options
 *
 * @remarks
 * Configure storage behavior through store options for better control
 * and testability.
 *
 * @example
 * ```typescript
 * import { createConsentKernel } from 'c15t';
 * import { createPersistence } from 'c15t/modules/persistence';
 *
 * const kernel = createConsentKernel();
 * const persistence = createPersistence({
 *   kernel,
 *   storageConfig: {
 *     storageKey: 'my-consent-storage',
 *     crossSubdomain: true,
 *     defaultExpiryDays: 180
 *   }
 * });
 * ```
 *
 * @public
 */
export interface StorageConfig {
	/**
	 * Custom storage key for localStorage and cookies
	 *
	 * @default 'c15t'
	 *
	 * @remarks
	 * The default changed from 'privacy-consent-storage' to 'c15t' in v1.8+
	 * to reduce cookie size. Legacy data is automatically migrated.
	 *
	 */
	storageKey?: string;

	/**
	 * Enable cross-subdomain cookies by default
	 *
	 * @default false
	 *
	 * @remarks
	 * Uses a temporary cookie to find the broadest domain the browser accepts,
	 * such as `.example.co.uk` for `app.example.co.uk`. To skip this check,
	 * leave this off and set `defaultDomain` explicitly.
	 */
	crossSubdomain?: boolean;

	/**
	 * Custom default domain for cookies
	 *
	 * @default '' (current domain only)
	 *
	 * @remarks
	 * Ignored when `crossSubdomain` is `true` (which uses `getRootDomain()`).
	 * Set `defaultDomain` without `crossSubdomain` to specify a domain explicitly,
	 * such as `'.example.com'` for all subdomains.
	 */
	defaultDomain?: string;

	/**
	 * Default cookie expiration in days
	 *
	 * @default 365
	 */
	defaultExpiryDays?: number;
}

/**
 * Configuration options for cookie storage
 *
 * @public
 */
export interface CookieOptions {
	/**
	 * Cookie expiration in days
	 * @default 365
	 */
	expiryDays?: number;

	/**
	 * Enable cross-subdomain cookies
	 *
	 * @default false
	 *
	 * @remarks
	 * Simpler alternative to setting domain explicitly.
	 * Automatically uses getRootDomain() when true.
	 */
	crossSubdomain?: boolean;

	/**
	 * Cookie domain
	 *
	 * @remarks
	 * - Empty string or undefined: Current domain only (most secure)
	 * - `.example.com`: All subdomains (better UX, less secure)
	 * - `example.com`: Exact domain match
	 *
	 * Takes precedence over crossSubdomain if both are set.
	 *
	 * @default '' (current domain only)
	 *
	 * @example
	 * ```typescript
	 * // Current domain only (default, most secure)
	 * createPersistence({ kernel });
	 *
	 * // Easy way: Cross-subdomain
	 * createPersistence({ kernel, storageConfig: { crossSubdomain: true } });
	 *
	 * // Advanced: Explicit domain
	 * createPersistence({ kernel, storageConfig: { defaultDomain: '.example.com' } });
	 * ```
	 */
	domain?: string;

	/**
	 * Cookie path
	 * @default '/'
	 */
	path?: string;

	/**
	 * Whether the cookie should be secure (HTTPS only)
	 * @default true in production
	 */
	secure?: boolean;

	/**
	 * SameSite attribute for the cookie
	 * @default 'Lax'
	 */
	sameSite?: 'Strict' | 'Lax' | 'None';
}
