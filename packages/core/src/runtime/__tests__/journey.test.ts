/**
 * @vitest-environment jsdom
 *
 * The consent journey a browser runtime sends: which id its `/init` and
 * saves carry, and where (if anywhere) the id is kept between pages.
 */
import {
	buildConsentSessionReport,
	readJourneyParams,
	writePolicyResolutionWire,
} from '@c15t/schema/types';
import type { ConsentJourneyParams } from '@c15t/schema/types';
import { translations } from '@c15t/translations/en';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
	matchedResolution,
	noneRule,
	noticeRule,
	optInRule,
} from '../../__tests__/fixtures/kernel-fixtures';
import { buildPrefetchScript } from '../../libs/prefetch/prefetch';
import { JOURNEY_STORAGE_KEY } from '../../libs/storage-keys';
import { clearStoredConsentRecords } from '../../modules/persistence/__tests__/record-writes';
import { custom, hosted } from '../../transports/mode';
import { c15tProtocolHeaders } from '../../transports/version-header';
import type { KernelTransport } from '../../types';
import {
	createConsentProviderRuntime,
	createConsentRuntime,
	defaultRuntimeModules,
	streamPrefetch,
} from '../index';
import { createJourneyController } from '../journey';
import type { JourneyStorage } from '../journey';
import type { ConsentRuntime, ConsentRuntimeOptions } from '../types';

const SERVER_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

interface SentRequest {
	method: string;
	path: string;
	journey: ConsentJourneyParams | null;
}

let requests: SentRequest[] = [];
let saveStatus = 200;
let initStatus = 200;
let initPolicy = matchedResolution(optInRule());
const runtimes: ConsentRuntime[] = [];

const fakeFetch: typeof globalThis.fetch = (input, init) => {
	const url = new URL(String(input), 'https://shop.example.com');
	requests.push({
		journey: readJourneyParams(url),
		method: init?.method ?? 'GET',
		path: url.pathname,
	});
	if (url.pathname.endsWith('/init') && initStatus !== 200) {
		return Promise.resolve(new Response(null, { status: initStatus }));
	}
	if (url.pathname.endsWith('/subjects') && saveStatus !== 200) {
		return Promise.resolve(new Response(null, { status: saveStatus }));
	}
	return Promise.resolve(
		Response.json(
			url.pathname.endsWith('/init')
				? {
						branding: 'c15t',
						location: { countryCode: 'DE', regionCode: null },
						policyResolution: writePolicyResolutionWire(initPolicy),
						translations: { language: 'en', translations },
					}
				: { subjectId: 'sub_1' },
			{ headers: c15tProtocolHeaders }
		)
	);
};

const backend = () =>
	hosted({ backendURL: 'https://consent.example.com', fetch: fakeFetch });

/** `hosted()` on the global `fetch`, which a test stubs, as a page's is. */
const pageBackend = () => hosted({ backendURL: 'https://consent.example.com' });

const init = () => requests.filter((request) => request.path === '/init');
const saves = () => requests.filter((request) => request.path === '/subjects');

/** Start a runtime, as a page load does, and wait for its `/init`. */
const load = async (options: Partial<ConsentRuntimeOptions> = {}) => {
	const runtime = createConsentRuntime({
		consentCategories: ['necessary', 'measurement'],
		mode: backend(),
		prefetch: { initRetry: false },
		...options,
	});
	runtimes.push(runtime);
	const completed = Promise.withResolvers<undefined>();
	runtime.kernel.events.on('command:init:completed', () =>
		completed.resolve(undefined)
	);
	runtime.start();
	await completed.promise;
	return runtime;
};

/** Leave the page: the runtime goes, storage stays. */
const leave = (runtime: ConsentRuntime) => {
	runtime.dispose();
	runtime.kernel.dispose();
};

const everythingStored = (): string =>
	[
		document.cookie,
		...Object.entries(localStorage),
		...Object.entries(sessionStorage),
	].join('|');

beforeEach(() => {
	requests = [];
	saveStatus = 200;
	initStatus = 200;
	initPolicy = matchedResolution(optInRule());
	localStorage.clear();
	sessionStorage.clear();
	clearStoredConsentRecords();
	// Each test is a fresh page load.
	delete (window as Window & { __c15tJourney?: unknown }).__c15tJourney;
	delete (window as Window & { __c15tInitialDataPromises?: unknown })
		.__c15tInitialDataPromises;
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	for (const runtime of runtimes.splice(0)) {
		leave(runtime);
	}
	vi.restoreAllMocks();
	localStorage.clear();
	sessionStorage.clear();
	clearStoredConsentRecords();
});

describe("journey: 'page' (the default)", () => {
	test('the /init and the save carry one journey id', async () => {
		const runtime = await load();
		const [first] = init();
		expect(first?.journey).toEqual({
			id: expect.stringMatching(/^[\da-f-]{36}$/u),
			scope: 'page',
			storedChoice: false,
		});

		await runtime.kernel.commands.save('all');
		expect(saves()[0]?.journey).toEqual({
			id: first?.journey?.id,
			scope: 'page',
		});
	});

	test('writes the id to no storage, even when a failed save is queued', async () => {
		saveStatus = 503;
		const runtime = await load();
		const id = init()[0]?.journey?.id ?? '';
		await runtime.kernel.commands.save('all');
		// The save was queued for replay in localStorage, without the journey.
		expect(localStorage.length).toBeGreaterThan(0);
		expect(sessionStorage.length).toBe(0);
		expect(everythingStored()).not.toContain(id);
	});

	test('a save queued on one page is replayed by the next without a journey', async () => {
		saveStatus = 503;
		const first = await load();
		await first.kernel.commands.save('all');
		expect(saves()[0]?.journey).not.toBeNull();
		leave(first);

		saveStatus = 200;
		requests = [];
		const second = await load();
		// The next page replays the queued save once its init applied.
		await vi.waitFor(() => expect(saves()).toHaveLength(1));
		expect(saves()[0]?.journey).toBeNull();

		// A save this page makes itself still carries its own journey.
		await second.kernel.commands.save('none');
		expect(saves()[1]?.journey).toEqual({
			id: init()[0]?.journey?.id,
			scope: 'page',
		});
	});

	test('a dismissed notice is a stored answer on the next page', async () => {
		initPolicy = matchedResolution(noticeRule());
		const first = await load();
		await first.kernel.commands.dismissNotice();
		leave(first);

		const second = await load();
		// Hydration applied the dismissal: no notice shows.
		expect(second.kernel.getSnapshot().activeUI).toBe('none');
		const sent = init()[1]?.journey;
		expect(sent?.storedChoice).toBe(true);
		const report = buildConsentSessionReport({
			init: {
				policyResolution: writePolicyResolutionWire(initPolicy),
				translations: { language: 'en', translations },
			} as never,
			journey: sent && {
				id: sent.id,
				scope: sent.scope,
				storedChoice: sent.storedChoice ?? false,
			},
			manifest: { revision: 'rev-1' },
			source: 'init',
		});
		expect(report.journey?.prompt).toBe('stored');
	});

	test('a reload starts a new journey and says a choice was stored', async () => {
		const first = await load();
		await first.kernel.commands.save('all');
		leave(first);

		await load();
		const [before, after] = init();
		expect(after?.journey?.id).not.toBe(before?.journey?.id);
		expect(after?.journey?.storedChoice).toBe(true);
	});
});

describe('journey: false', () => {
	test('sends no journey parameters', async () => {
		const runtime = await load({ journey: false });
		await runtime.kernel.commands.save('all');
		expect(requests.map((request) => request.journey)).toEqual([null, null]);
	});
});

describe("journey: 'tab'", () => {
	test('keeps the id while the prompt is due and drops it after a choice', async () => {
		const first = await load({ journey: 'tab' });
		const id = init()[0]?.journey?.id;
		expect(init()[0]?.journey?.scope).toBe('tab');
		// The banner is showing and nothing is stored: the prompt is due.
		expect(first.kernel.getSnapshot().activeUI).toBe('banner');
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBe(id);
		leave(first);

		// The visitor navigated without choosing; the next page continues.
		const second = await load({ journey: 'tab' });
		expect(init()[1]?.journey?.id).toBe(id);
		await second.kernel.commands.save('none');
		expect(saves()[0]?.journey).toEqual({ id, scope: 'tab' });
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
		leave(second);

		// With the choice made, the next page is a new journey.
		const third = await load({ journey: 'tab' });
		expect(init()[2]?.journey?.id).not.toBe(id);
		expect(init()[2]?.journey?.storedChoice).toBe(true);
		expect(third.kernel.getSnapshot().activeUI).toBe('none');
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
	});

	test.each([
		[
			'a policy that prompts for nothing',
			() => {
				initPolicy = matchedResolution(noneRule());
			},
		],
		[
			'a failed resolution',
			() => {
				initStatus = 503;
			},
		],
	] as const)(
		'drops a kept id when the next page settles on %s',
		async (_label, arrange) => {
			const first = await load({ journey: 'tab' });
			const id = init()[0]?.journey?.id;
			expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBe(id);
			leave(first);

			arrange();
			const second = await load({ journey: 'tab' });
			// This page continued the journey but owes no prompt.
			expect(init()[1]?.journey?.id).toBe(id);
			expect(second.kernel.getSnapshot().activeUI).toBe('none');
			expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
			leave(second);

			initStatus = 200;
			initPolicy = matchedResolution(optInRule());
			await load({ journey: 'tab' });
			expect(init()[2]?.journey?.id).not.toBe(id);
		}
	);

	test('a dismissed notice answers the journey: reopening preferences does not keep it', async () => {
		initPolicy = matchedResolution(noticeRule());
		const runtime = await load({ journey: 'tab' });
		expect(runtime.kernel.getSnapshot().activeUI).toBe('banner');
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBe(
			init()[0]?.journey?.id
		);

		await runtime.kernel.commands.dismissNotice();
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
		// No choice is stored, and the visitor opens preferences again.
		expect(runtime.kernel.getSnapshot().explicitChoice).toBeNull();
		runtime.kernel.set.activeUI('dialog');
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
	});

	test('a server-rendered page is a page journey and drops the tab id', async () => {
		// An earlier page the browser resolved left a tab id.
		sessionStorage.setItem(
			JOURNEY_STORAGE_KEY,
			'f47ac10b-58cc-4372-a567-0e02b2c3d479'
		);
		const runtime = createConsentRuntime({
			consentCategories: ['necessary', 'measurement'],
			journey: 'tab',
			mode: backend(),
			prefetch: {
				initialPolicyResolution: matchedResolution(optInRule()),
				journey: { id: SERVER_ID },
			},
		});
		runtimes.push(runtime);
		runtime.start();
		// The prompt is due, yet nothing is kept for later pages.
		expect(runtime.kernel.getSnapshot().activeUI).toBe('banner');
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
		await runtime.kernel.commands.save('all');
		expect(saves()[0]?.journey).toEqual({ id: SERVER_ID, scope: 'page' });
	});

	test('a streamed server state also makes it a page journey', async () => {
		sessionStorage.setItem(
			JOURNEY_STORAGE_KEY,
			'f47ac10b-58cc-4372-a567-0e02b2c3d479'
		);
		const save = vi.fn<NonNullable<KernelTransport['save']>>(() =>
			Promise.resolve({ ok: true })
		);
		const stream = Promise.withResolvers<{
			initialPolicyResolution: ReturnType<typeof matchedResolution>;
			journey: { id: string };
		}>();
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				journey: 'tab',
				mode: custom({ init: () => Promise.resolve({}), save }),
				prefetch: stream.promise,
			},
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		runtimes.push(runtime);
		runtime.start();
		stream.resolve({
			initialPolicyResolution: matchedResolution(optInRule()),
			journey: { id: SERVER_ID },
		});
		await vi.waitFor(() =>
			expect(runtime.kernel.getSnapshot().activeUI).toBe('banner')
		);
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
		await runtime.kernel.commands.save('all');
		expect(save.mock.calls[0]?.[0].journey).toEqual({
			id: SERVER_ID,
			scope: 'page',
		});
	});

	test('a streamed state a hydrating banner adopts hands over its id before the save', async () => {
		const save = vi.fn<NonNullable<KernelTransport['save']>>(() =>
			Promise.resolve({ ok: true })
		);
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				mode: custom({ init: () => Promise.resolve({}), save }),
				persistence: false,
				// Still pending: only the synchronous adoption can hand it over.
				prefetch: new Promise(() => {
					// Never settles.
				}),
			},
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		runtimes.push(runtime);
		runtime.start();
		runtime.streamed?.adopt({
			initialPolicyResolution: matchedResolution(optInRule()),
			journey: { id: SERVER_ID },
		});
		expect(runtime.kernel.getSnapshot().activeUI).toBe('banner');

		await runtime.kernel.commands.save('all');
		expect(save.mock.calls[0]?.[0].journey).toEqual({
			id: SERVER_ID,
			scope: 'page',
		});
	});

	test('blocked sessionStorage makes it a page journey', async () => {
		vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
			throw new DOMException('Storage access blocked', 'SecurityError');
		});
		const runtime = await load({ journey: 'tab' });
		expect(init()[0]?.journey?.scope).toBe('page');
		await runtime.kernel.commands.save('all');
		expect(saves()[0]?.journey?.scope).toBe('page');
	});
});

describe('a journey a server render started', () => {
	test('a resolved prefetch hands over its id and the save carries it', async () => {
		const runtime = createConsentRuntime({
			consentCategories: ['necessary', 'measurement'],
			mode: backend(),
			prefetch: {
				initialPolicyResolution: matchedResolution(optInRule()),
				journey: { id: SERVER_ID },
			},
		});
		runtimes.push(runtime);
		runtime.start();
		// The server already resolved init; the browser sends none.
		expect(init()).toEqual([]);
		await runtime.kernel.commands.save('all');
		expect(saves()[0]?.journey).toEqual({ id: SERVER_ID, scope: 'page' });
	});

	test('a server state that says the page has no journey turns it off', async () => {
		const runtime = createConsentRuntime({
			consentCategories: ['necessary', 'measurement'],
			journey: 'tab',
			mode: backend(),
			prefetch: {
				initialPolicyResolution: matchedResolution(optInRule()),
				journey: null,
			},
		});
		runtimes.push(runtime);
		runtime.start();
		await runtime.kernel.commands.save('all');
		expect(saves()[0]?.journey).toBeNull();
		expect(sessionStorage.length).toBe(0);
	});

	test('a streamed state that says the page has no journey turns it off', async () => {
		const save = vi.fn<NonNullable<KernelTransport['save']>>(() =>
			Promise.resolve({ ok: true })
		);
		const stream = Promise.withResolvers<{
			initialPolicyResolution: ReturnType<typeof matchedResolution>;
			journey: null;
		}>();
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				mode: custom({ init: () => Promise.resolve({}), save }),
				prefetch: stream.promise,
			},
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		runtimes.push(runtime);
		runtime.start();
		stream.resolve({
			initialPolicyResolution: matchedResolution(optInRule()),
			journey: null,
		});
		await vi.waitFor(() =>
			expect(runtime.kernel.getSnapshot().activeUI).toBe('banner')
		);
		await runtime.kernel.commands.save('all');
		expect(save.mock.calls[0]?.[0].journey).toBeUndefined();
	});

	test('a streamed state without a policy: the fallback /init and the save share its id', async () => {
		const sentIds: (string | undefined)[] = [];
		const transportInit = vi.fn<NonNullable<KernelTransport['init']>>((ctx) => {
			// What a transport reads when it builds the request.
			sentIds.push(ctx.journey?.id);
			return Promise.resolve({
				policyResolution: writePolicyResolutionWire(
					matchedResolution(optInRule())
				),
			});
		});
		const save = vi.fn<NonNullable<KernelTransport['save']>>(() =>
			Promise.resolve({ ok: true })
		);
		const stream = Promise.withResolvers<{ journey: { id: string } }>();
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				mode: custom({ init: transportInit, save }),
				prefetch: stream.promise,
			},
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		runtimes.push(runtime);
		runtime.start();
		// The server timed out: its state has a journey and no policy, so
		// the runtime falls back to its own /init.
		stream.resolve({ journey: { id: SERVER_ID } });
		await vi.waitFor(() =>
			expect(runtime.kernel.getSnapshot().activeUI).toBe('banner')
		);
		expect(sentIds).toEqual([SERVER_ID]);
		await runtime.kernel.commands.save('all');
		expect(save.mock.calls[0]?.[0].journey?.id).toBe(SERVER_ID);
	});

	test('a disposed provider cannot end the new tab journey', async () => {
		const stream = Promise.withResolvers<{ journey: { id: string } }>();
		const previous = createConsentProviderRuntime(
			{ journey: 'tab', mode: backend(), prefetch: stream.promise },
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		previous.start();
		previous.dispose();

		await load({ journey: 'tab' });
		const current = sessionStorage.getItem(JOURNEY_STORAGE_KEY);
		expect(current).not.toBeNull();
		stream.resolve({ journey: { id: SERVER_ID } });
		await previous.streamed?.settled;
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBe(current);
	});

	test('a streamed state with no journey also drops a kept tab id', async () => {
		sessionStorage.setItem(JOURNEY_STORAGE_KEY, SERVER_ID);
		const stream = Promise.withResolvers<{
			initialPolicyResolution: ReturnType<typeof matchedResolution>;
			journey: null;
		}>();
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				journey: 'tab',
				mode: custom({
					init: () => Promise.resolve({}),
					save: () => Promise.resolve({ ok: true }),
				}),
				prefetch: stream.promise,
			},
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		runtimes.push(runtime);
		runtime.start();
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBe(SERVER_ID);
		stream.resolve({
			initialPolicyResolution: matchedResolution(optInRule()),
			journey: null,
		});
		await vi.waitFor(() =>
			expect(runtime.kernel.getSnapshot().activeUI).toBe('banner')
		);
		expect(sessionStorage.getItem(JOURNEY_STORAGE_KEY)).toBeNull();
	});

	test('a streamed prefetch hands over its id before the first save', async () => {
		const save = vi.fn<NonNullable<KernelTransport['save']>>(() =>
			Promise.resolve({ ok: true })
		);
		const stream = Promise.withResolvers<{
			initialPolicyResolution: ReturnType<typeof matchedResolution>;
			journey: { id: string };
		}>();
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				mode: custom({ init: () => Promise.resolve({}), save }),
				prefetch: stream.promise,
			},
			{ ...defaultRuntimeModules, streamPrefetch }
		);
		runtimes.push(runtime);
		runtime.start();
		stream.resolve({
			initialPolicyResolution: matchedResolution(optInRule()),
			journey: { id: SERVER_ID },
		});
		await vi.waitFor(() =>
			expect(runtime.kernel.getSnapshot().activeUI).toBe('banner')
		);
		await runtime.kernel.commands.save('all');
		expect(save.mock.calls[0]?.[0].journey).toEqual({
			id: SERVER_ID,
			scope: 'page',
		});
	});
});

describe('a streamed prefetch the runtime cannot stream', () => {
	test('keeps the journey its own init sent', async () => {
		const transportInit = vi.fn<NonNullable<KernelTransport['init']>>(() =>
			Promise.resolve({
				policyResolution: writePolicyResolutionWire(
					matchedResolution(optInRule())
				),
			})
		);
		const save = vi.fn<NonNullable<KernelTransport['save']>>(() =>
			Promise.resolve({ ok: true })
		);
		const stream = Promise.withResolvers<{ journey: { id: string } }>();
		// No `streamPrefetch` module: the promise is ignored and the runtime
		// asks for the policy itself.
		const runtime = createConsentProviderRuntime(
			{
				consentCategories: ['necessary', 'measurement'],
				mode: custom({ init: transportInit, save }),
				prefetch: stream.promise,
			},
			defaultRuntimeModules
		);
		runtimes.push(runtime);
		runtime.start();
		await vi.waitFor(() =>
			expect(runtime.kernel.getSnapshot().activeUI).toBe('banner')
		);
		const sent = transportInit.mock.calls[0]?.[0].journey?.id;
		expect(sent).toMatch(/^[\da-f-]{36}$/u);

		stream.resolve({ journey: { id: SERVER_ID } });
		await stream.promise;
		await runtime.kernel.commands.save('all');
		expect(save.mock.calls[0]?.[0].journey?.id).toBe(sent);
	});
});

describe('a journey a request before the runtime started', () => {
	test('the inline prefetch script sends it and the save carries it', async () => {
		vi.stubGlobal('fetch', fakeFetch);
		try {
			window.eval(
				buildPrefetchScript({ backendURL: 'https://consent.example.com' })
			);
			const runtime = await load({ mode: pageBackend() });
			// The runtime took the script's response: one /init in all.
			expect(init()).toHaveLength(1);
			const early = init()[0]?.journey;
			expect(early).toEqual({
				id: expect.stringMatching(/^[\da-f-]{36}$/u),
				scope: 'page',
				storedChoice: false,
			});
			await runtime.kernel.commands.save('all');
			expect(saves()[0]?.journey).toEqual({ id: early?.id, scope: 'page' });
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test("a tab journey takes the script's page journey on a tab's first page", async () => {
		vi.stubGlobal('fetch', fakeFetch);
		try {
			window.eval(
				buildPrefetchScript({ backendURL: 'https://consent.example.com' })
			);
			const runtime = await load({ journey: 'tab', mode: pageBackend() });
			// The script couldn't know the option; the id still links the save.
			expect(init()).toHaveLength(1);
			const early = init()[0]?.journey;
			expect(early?.scope).toBe('page');
			await runtime.kernel.commands.save('all');
			expect(saves()[0]?.journey).toEqual({ id: early?.id, scope: 'tab' });
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test("a script given journey: 'tab' reports the tab scope on a tab's first page", async () => {
		vi.stubGlobal('fetch', fakeFetch);
		try {
			window.eval(
				buildPrefetchScript({
					backendURL: 'https://consent.example.com',
					journey: 'tab',
				})
			);
			const runtime = await load({ journey: 'tab', mode: pageBackend() });
			expect(init()).toHaveLength(1);
			const early = init()[0]?.journey;
			expect(early?.scope).toBe('tab');
			await runtime.kernel.commands.save('all');
			expect(saves()[0]?.journey).toEqual({ id: early?.id, scope: 'tab' });
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test('a script sent without a journey: the runtime asks again with its own', async () => {
		vi.stubGlobal('fetch', fakeFetch);
		try {
			window.eval(
				buildPrefetchScript({
					backendURL: 'https://consent.example.com',
					journey: false,
				})
			);
			const runtime = await load({ mode: pageBackend() });
			// The script's /init carried none, so it cannot answer this runtime.
			expect(init()).toHaveLength(2);
			expect(init()[0]?.journey).toBeNull();
			const own = init()[1]?.journey;
			expect(own?.scope).toBe('page');
			await runtime.kernel.commands.save('all');
			expect(saves()[0]?.journey?.id).toBe(own?.id);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	test('a server render id outranks an early request id', async () => {
		(window as Window & { __c15tJourney?: unknown }).__c15tJourney = {
			id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
			scope: 'page',
			storedChoice: false,
		};
		const runtime = createConsentRuntime({
			consentCategories: ['necessary', 'measurement'],
			mode: backend(),
			prefetch: {
				initialPolicyResolution: matchedResolution(optInRule()),
				journey: { id: SERVER_ID },
			},
		});
		runtimes.push(runtime);
		runtime.start();
		await runtime.kernel.commands.save('all');
		expect(saves()[0]?.journey?.id).toBe(SERVER_ID);
	});
});

describe('createJourneyController storage failures', () => {
	const kernelWith = (activeUI: 'banner' | 'none') => {
		const listeners = new Set<() => void>();
		return {
			events: { on: () => () => undefined },
			getSnapshot: () => ({
				activeUI,
				experimentPending: false,
				explicitChoice: null,
				policyPending: true,
				promptRequirement: { kind: 'none' },
				resolution: { status: 'matched' },
			}),
			subscribe: (listener: () => void) => {
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
		} as never;
	};

	test('a write that throws turns a tab journey into a page one', () => {
		const storage: JourneyStorage = {
			getItem: () => null,
			removeItem: vi.fn(),
			setItem: () => {
				throw new DOMException('Quota exceeded', 'QuotaExceededError');
			},
		};
		const journey = createJourneyController({
			option: 'tab',
			storage: () => storage,
		});
		journey.start(kernelWith('banner'));
		expect(journey.forInit()?.scope).toBe('page');
		expect(journey.forSave()?.scope).toBe('page');
	});

	test('a stored id that is not a UUID is not reused', () => {
		const journey = createJourneyController({
			option: 'tab',
			storage: () => ({
				getItem: () => 'visitor-42',
				removeItem: vi.fn(),
				setItem: vi.fn(),
			}),
		});
		journey.start(kernelWith('none'));
		expect(journey.forInit()?.id).not.toBe('visitor-42');
		expect(journey.forInit()?.id).toMatch(/^[\da-f-]{36}$/u);
	});

	test('a page journey never touches storage', () => {
		const storage = () => {
			throw new Error('a page journey must not read storage');
		};
		const journey = createJourneyController({ option: 'page', storage });
		journey.start(kernelWith('banner'));
		expect(journey.forInit()?.scope).toBe('page');
	});
});
