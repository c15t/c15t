/**
 * Subject endpoints: list, read, submit and identify.
 *
 * Registered by `createApp`. Split by resource, mirroring `@c15t/backend`'s
 * `routes/` layout — a single file holding every route grows past the point
 * where a reviewer can hold it in mind, and makes the eventual cutover diff
 * harder to read than it needs to be.
 *
 * `POST /subjects` accepts the documented wire (`postSubjectInputSchema`),
 * which is what every c15t client transport sends: a domain name, an
 * effective `preferences` map, an epoch `givenAt`, and for v3 clients the
 * per-category receipts this act confirmed. The mapping onto storage lives in
 * `../consent-submission.ts`; this file is transport only.
 */

import {
	getSubjectOutputSchema,
	listSubjectsOutputSchema,
	patchSubjectInputSchema,
	subjectIdSchema,
} from '@c15t/schema';
import type { ConsentItem } from '@c15t/schema';
import { getIpAddress } from '@c15t/schema/geo';
import { Effect, Option } from 'effect';
import { SqlClient } from 'effect/sql';
import { describeRoute } from 'hono-openapi';
import * as v from 'valibot';

import { setFields } from '../../observability/log';
import { findOrCreateRuntimePolicy } from '../../repository/consent-policy';
import { findOrCreatePurposeIds } from '../../repository/consent-purpose';
import { findOrCreateDomain } from '../../repository/domain';
import { submit } from '../../repository/record-consent';
import {
	findById,
	findOrCreateForUpdate,
	linkExternalId,
	listByExternalId,
} from '../../repository/subject';
import type { ConsentRow } from '../../repository/subject';
import { D1Binding } from '../../sql/d1';
import { validateRequestAuth } from '../auth';
import { prepareSubmission } from '../consent-submission';
import type { AppOptions, RouteContext } from '../context';
import {
	BadRequestError,
	ConflictError,
	IdentityTokenError,
	NotFoundError,
} from '../errors';
import { verifyIdentity } from '../identity-token';
import { requireJsonBody } from '../json-body';

/** One consent as the wire reports it, with 2.x fields plus v3 receipts. */
const toConsentItem = (consent: ConsentRow): ConsentItem => ({
	choice: consent.choice,
	givenAt: consent.givenAt,
	id: consent.id,
	isLatestPolicy: consent.isLatestPolicy,
	policyEffectiveDate: consent.policyEffectiveDate,
	policyHash: consent.policyHash,
	policyId: consent.policyId,
	policyVersion: consent.policyVersion,
	preferences: consent.preferences,
	type: consent.type,
	vendorChoice: consent.vendorChoice,
});

/**
 * The AC string to store. It means nothing without the TC string it travels
 * with, so one sent alone is not stored.
 */
const additionalConsentOf = (input: {
	readonly addtlConsent?: string;
	readonly tcString?: string;
}): string | null => (input.tcString ? (input.addtlConsent ?? null) : null);

/**
 * Checks what a request proves about the external id it links, and records
 * the outcome on the request's wide event.
 */
const checkIdentity = Effect.fn('subject.checkIdentity')(
	function* checkIdentity(
		headers: Headers,
		options: AppOptions,
		link: {
			readonly externalId: string;
			readonly identityProvider: string | undefined;
			readonly token: string | undefined;
		}
	) {
		const identity = yield* Effect.promise(() =>
			verifyIdentity(
				{
					...link,
					hasApiKey: validateRequestAuth(headers, options.apiKeys),
				},
				options.identityToken
			)
		);
		yield* setFields({
			identity: identity.verified
				? { verified: true, verifiedBy: identity.by }
				: { reason: identity.reason, verified: false },
		});
		return identity;
	}
);

/**
 * Checks the external id a save names and decides what the save stores.
 *
 * A save is a legal record, so a token that fails here does not refuse it.
 * The link is stored unverified and the wide event says why; `PATCH` with a
 * fresh token can verify it later. An instance set to
 * `identityToken.requireVerifiedLinks` leaves an unproved link off instead,
 * and the consent is recorded without it.
 */
const linkForSave = Effect.fn('subject.linkForSave')(function* linkForSave(
	headers: Headers,
	options: AppOptions,
	input: {
		readonly externalSubjectId?: string | undefined;
		readonly identityProvider?: string | undefined;
		readonly identityToken?: string | undefined;
	}
) {
	const none = { externalId: null, identityProvider: null, verified: false };
	if (input.externalSubjectId === undefined) {
		return none;
	}
	const identity = yield* checkIdentity(headers, options, {
		externalId: input.externalSubjectId,
		identityProvider: input.identityProvider,
		token: input.identityToken,
	});
	if (
		!identity.verified &&
		options.identityToken?.requireVerifiedLinks === true
	) {
		yield* setFields({
			identity: { linkStored: false, reason: identity.reason, verified: false },
		});
		return none;
	}
	return {
		externalId: input.externalSubjectId,
		identityProvider: input.identityProvider ?? null,
		verified: identity.verified,
	};
});

export const register = function register({
	app,
	options,
	run,
}: RouteContext): void {
	app.get(
		'/subjects',
		describeRoute({
			security: [{ bearerAuth: [] }],
			summary: 'List subjects by external id',
			tags: ['Subject'],
		}),
		async (c) => {
			// Listing subjects by external id exposes consent records for a named
			// person, so it is API-key only — matching @c15t/backend, where the
			// route is documented as requiring a key.
			if (!validateRequestAuth(c.req.raw.headers, options.apiKeys)) {
				return c.json(
					{ cause: { code: 'UNAUTHORIZED' }, message: 'Unauthorized' },
					401
				);
			}

			const externalId = c.req.query('externalId');

			const result = await run(
				c,
				Effect.gen(function* result() {
					if (externalId === undefined || externalId === '') {
						// Matches 2.x's error shape exactly, code included.
						return yield* new BadRequestError({
							code: 'EXTERNAL_ID_REQUIRED',
							message: 'externalId query parameter is required',
						});
					}

					const subjects = yield* listByExternalId(externalId);
					yield* setFields({
						subject: { matched: subjects.length },
					});

					return {
						// oxlint-disable-next-line sort-keys -- Preserve declaration order, interface shape, and public compatibility.
						subjects: subjects.map((subject) => ({
							id: subject.id,
							// 2.x falls back to the queried value when the stored
							// column is null, and the schema requires a string.
							externalId: subject.externalId ?? externalId,
							createdAt: subject.createdAt,
							consents: subject.consents.map(toConsentItem),
						})),
					};
				})
			);

			if (!result.ok) {
				return c.json(result.failure.body, result.failure.status);
			}

			// The contract check. Parsing against the shared schema means a drift
			// from 2.x is a test failure here, not a surprise for a client.
			const parsed = v.safeParse(listSubjectsOutputSchema, result.value);
			if (!parsed.success) {
				throw new Error(
					`Response does not satisfy listSubjectsOutputSchema: ${v
						.flatten(parsed.issues)
						.root?.join(', ')}`
				);
			}

			return c.json(result.value);
		}
	);

	app.get(
		'/subjects/:id',
		describeRoute({
			summary: 'Get a subject consent status',
			tags: ['Subject'],
		}),
		async (c) => {
			// Unauthenticated, matching @c15t/backend: a visitor's own device reads
			// its own consent status by subject id, and the id is the capability.
			const subjectId = c.req.param('id');
			// `?type=a,b` narrows to those policy types and additionally decides
			// isValid — with no filter every subject is trivially valid.
			const typeFilter = (c.req.query('type') ?? '')
				.split(',')
				.map((entry) => entry.trim())
				.filter(Boolean);

			const result = await run(
				c,
				Effect.gen(function* result() {
					const subject = yield* findById(subjectId);
					if (subject === undefined) {
						return yield* new NotFoundError({
							id: subjectId,
							resource: 'Subject',
						});
					}

					const consents = subject.consents
						.filter(
							(consent) =>
								typeFilter.length === 0 || typeFilter.includes(consent.type)
						)
						.map(toConsentItem);

					// oxlint-disable-next-line sort-keys -- Preserve declaration order, interface shape, and public compatibility.
					return {
						subject: {
							createdAt: subject.createdAt,
							externalId: subject.externalId ?? undefined,
							id: subject.id,
							identityProvider:
								subject.externalId === null
									? undefined
									: (subject.identityProvider ?? undefined),
						},
						consents,
						// Valid only if every requested type has consent against the
						// *current* policy — consent to a superseded policy does not
						// count, which is the whole point of tracking isLatestPolicy.
						isValid:
							typeFilter.length === 0 ||
							typeFilter.every((type) =>
								consents.some(
									(consent) => consent.type === type && consent.isLatestPolicy
								)
							),
						// The merged receipt view is independent of the type filter:
						// it is derived from cookie-banner rows only and a client
						// asking about legal documents still needs its category state.
						subjectChoice: subject.choice,
						subjectVendorChoice: subject.vendorChoice,
					};
				})
			);

			if (!result.ok) {
				return c.json(result.failure.body, result.failure.status);
			}

			const parsedSubject = v.safeParse(getSubjectOutputSchema, result.value);
			if (!parsedSubject.success) {
				throw new Error(
					`Response does not satisfy getSubjectOutputSchema: ${JSON.stringify(
						v.flatten(parsedSubject.issues)
					)}`
				);
			}

			// A subject's own state, never cacheable across visitors.
			c.header('Cache-Control', 'no-store');
			return c.json(result.value);
		}
	);

	app.post(
		'/subjects',
		describeRoute({
			summary: 'Record a consent submission',
			tags: ['Subject'],
		}),
		requireJsonBody,
		async (c) => {
			const body = await c.req.json().catch(() => undefined);
			// One clock reading per request, so every timestamp check and every
			// stored `createdAt` agree about when the request happened.
			const now = Date.now();

			const result = await run(
				c,
				Effect.gen(function* result() {
					const prepared = yield* prepareSubmission(body, {
						headers: c.req.raw.headers,
						ipAddress: options.ipAddress,
						manifest: options.manifest,
						now,
						policySnapshot: options.policySnapshot,
						// The same tenant the init route scoped the token audience to.
						tenantId: options.tenantId,
						trustedOrigins: options.trustedOrigins,
					});
					const { input } = prepared;

					const link = yield* linkForSave(c.req.raw.headers, options, input);

					const domain = yield* findOrCreateDomain(input.domain);
					const policy = yield* findOrCreateRuntimePolicy(input.type);
					const purposeIds = yield* findOrCreatePurposeIds(
						prepared.grantedCodes
					);

					const submission = yield* submit({
						addtlConsent: additionalConsentOf(input),
						choice: prepared.choice ?? null,
						choiceFromPreferences: prepared.choiceFromPreferences,
						...prepared.attribution,
						consentAction: prepared.consentAction ?? null,
						decision: prepared.decision?.input,
						domainId: domain.id,
						externalId: link.externalId,
						externalIdVerified: link.verified,
						givenAt: prepared.givenAt,
						identityProvider: link.identityProvider,
						ipAddress: prepared.ipAddress,
						jurisdictionModel: prepared.jurisdictionModel ?? null,
						metadata: prepared.metadata,
						policyId: policy.id,
						purposeIds,
						runtimePolicySource: prepared.decision?.source,
						subjectId: input.subjectId,
						tcString: input.tcString ?? null,
						uiSource: input.uiSource ?? null,
						userAgent: prepared.userAgent,
						validUntil: prepared.validUntil ?? null,
						vendorChoice: prepared.vendorChoice ?? null,
					});

					// `created` is the fact worth querying on: a replay is a normal,
					// expected outcome here, and telling the two apart is how you
					// see a client stuck in a retry loop.
					yield* setFields({
						consent: {
							created: submission.created,
							decisionId: submission.decisionId ?? null,
							// `snapshot_token_replayed` marks a save that arrived after
							// its token expired; see `policy-snapshot.ts`.
							decisionSource: prepared.decision?.source ?? null,
							id: submission.consentId,
							receipts: prepared.choice
								? Object.keys(prepared.choice.categories)
								: null,
							vendors: prepared.vendorChoice
								? Object.keys(prepared.vendorChoice.grants).length
								: null,
						},
					});

					return {
						appliedPreferences: prepared.appliedPreferences,
						consentId: submission.consentId,
						domain: domain.name,
						domainId: domain.id,
						givenAt: prepared.givenAt,
						metadata: input.metadata,
						ok: true as const,
						subjectId: submission.subjectId,
						type: input.type,
						uiSource: input.uiSource,
					};
				}).pipe(
					// The client chose this `subjectId` and it is already taken by
					// another tenant. Reported rather than absorbed: writing under the
					// other tenant's subject would disclose its consents, and dropping
					// the submission would lose a legal record. A code of its own,
					// because this is the one conflict the client can recover from:
					// it picks a new id and sends the choice again.
					Effect.catchTag('SubjectTenantConflictError', (error) =>
						Effect.fail(
							new ConflictError({
								code: 'SUBJECT_CONFLICT',
								message: error.message,
							})
						)
					),
					// Same shape, different cause: the identity exists but the
					// submitted purposes or receipts differ from what was recorded.
					// Answering 200 would tell the client its choice was stored when
					// it was not.
					Effect.catchTag('ConsentPurposeConflictError', (error) =>
						Effect.fail(
							new ConflictError({ code: 'CONFLICT', message: error.message })
						)
					)
				)
			);

			if (!result.ok) {
				return c.json(result.failure.body, result.failure.status);
			}

			return c.json(result.value);
		}
	);

	app.patch(
		'/subjects/:id',
		describeRoute({
			summary: 'Link a subject to an external identity',
			tags: ['Subject'],
		}),
		requireJsonBody,
		// No API key required: the browser links its own subject after sign-in,
		// and the subject id is the capability. The link counts as verified,
		// and so shows up in reads by external id, only with an API key or a
		// signed `identityToken`. See `../identity-token.ts`. An instance set
		// to `identityToken.requireVerifiedLinks` refuses unverified links.
		async (c) => {
			const subjectId = c.req.param('id');
			const body = await c.req.json().catch(() => undefined);

			const result = await run(
				c,
				Effect.gen(function* result() {
					if (!body?.externalId) {
						return yield* new BadRequestError({
							code: 'EXTERNAL_ID_REQUIRED',
							message: 'externalId is required',
						});
					}
					if (
						body.identityToken !== undefined &&
						typeof body.identityToken !== 'string'
					) {
						return yield* new BadRequestError({
							code: 'INPUT_VALIDATION_FAILED',
							message: 'identityToken must be a string',
						});
					}
					// Checked before anything is written: this route can create the
					// subject, and a value the link then cannot store would leave
					// that subject behind.
					const parsed = v.safeParse(patchSubjectInputSchema, body);
					if (!parsed.success) {
						return yield* new BadRequestError({
							code: 'INPUT_VALIDATION_FAILED',
							message: `Invalid identity link: ${Object.keys(
								v.flatten(parsed.issues).nested ?? {}
							).join(', ')} must be a string`,
						});
					}
					const input = parsed.output;

					// Matches @c15t/backend's default: an identity supplied
					// without a named provider is still externally sourced.
					const identityProvider = input.identityProvider ?? 'external';
					const identity = yield* checkIdentity(c.req.raw.headers, options, {
						externalId: input.externalId,
						identityProvider,
						token: input.identityToken,
					});
					if (!identity.verified && identity.reason === 'invalid') {
						return yield* new IdentityTokenError({
							code: 'IDENTITY_TOKEN_INVALID',
							message:
								'identityToken did not verify, or names a different identity',
						});
					}
					// Before the transaction, like the token check: a refused link
					// creates no subject either.
					if (
						!identity.verified &&
						options.identityToken?.requireVerifiedLinks === true
					) {
						return yield* new IdentityTokenError({
							code: 'IDENTITY_TOKEN_REQUIRED',
							message:
								'This backend stores verified identity links only. Send an identityToken, or link from your server with an API key.',
						});
					}

					// A browser has its subject ID from its first page load, so it
					// can identify before it saves anything. The subject is created
					// here then, the same way a first save creates it. One
					// transaction, so a link that fails creates no subject; the
					// subject row is locked for the rest of it, so concurrent links
					// of one subject run one after another.
					const linkInput = {
						externalId: input.externalId,
						identityProvider,
						ipAddress: getIpAddress(c.req.raw.headers, options.ipAddress),
						subjectId,
						userAgent: c.req.header('user-agent') ?? null,
						verifiedBy: identity.verified ? identity.by : null,
					};

					const d1 = yield* Effect.serviceOption(D1Binding);

					let linked:
						| {
								externalId: string;
								id: string;
								identityProvider: string;
						  }
						| undefined;

					if (Option.isSome(d1)) {
						// D1: optional creation, link and audit run in one batch.
						linked = yield* linkExternalId({
							...linkInput,
							createIfMissing: v.is(subjectIdSchema, subjectId),
						});
					} else {
						// PostgreSQL, MySQL and SQLite keep the interactive transaction.
						const sql = yield* SqlClient.SqlClient;

						linked = yield* sql.withTransaction(
							Effect.gen(function* createAndLink() {
								if (v.is(subjectIdSchema, subjectId)) {
									yield* findOrCreateForUpdate({ subjectId });
								}

								return yield* linkExternalId(linkInput);
							})
						);
					}

					if (linked === undefined) {
						return yield* new NotFoundError({
							id: subjectId,
							resource: 'Subject',
						});
					}

					return { subject: linked };
				}).pipe(
					// See the consent route: the ID is another tenant's.
					Effect.catchTag('SubjectTenantConflictError', (error) =>
						Effect.fail(
							new ConflictError({
								code: 'SUBJECT_CONFLICT',
								message: error.message,
							})
						)
					),
					Effect.catchTag('IdentityConflictError', (error) =>
						Effect.fail(
							new ConflictError({
								code: 'IDENTITY_CONFLICT',
								message: error.message,
							})
						)
					)
				)
			);

			if (!result.ok) {
				return c.json(result.failure.body, result.failure.status);
			}

			return c.json(result.value);
		}
	);
};
