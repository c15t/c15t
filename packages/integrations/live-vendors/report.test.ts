import { describe, expect, it } from 'vitest';

import {
	buildMonitorIssueBody,
	buildMonitorIssueTitle,
	buildMonitorSignature,
	failedPhases,
	planMonitorIssueActions,
	signatureFromIssueBody,
} from './report';
import type { LiveVendorReport, LiveVendorResult } from './types';

const makeResult = function makeResult(
	overrides: Partial<LiveVendorResult>
): LiveVendorResult {
	return {
		attempts: 1,
		blockedRequests: 0,
		consoleErrors: [],
		label: 'Microsoft Clarity',
		ok: true,
		packageSubpath: 'microsoft-clarity',
		pageErrors: [],
		phases: {},
		tier: 'full',
		vendor: 'microsoft-clarity',
		...overrides,
	};
};

const makeReport = function makeReport(
	results: LiveVendorResult[]
): LiveVendorReport {
	return {
		commitSha: 'abc1234',
		generatedAt: '2026-07-06T06:30:00.000Z',
		results,
		runUrl: 'https://github.com/c15t/c15t/actions/runs/1',
	};
};

describe('monitor issue titles', () => {
	it('preserves existing titles for unnamed contracts', () => {
		const title = buildMonitorIssueTitle('microsoft-clarity');

		expect(title).toBe(
			'[vendor-script-monitor] microsoft-clarity live script contract failed'
		);
	});
});

describe('failedPhases', () => {
	it('lists failing phases in probe order', () => {
		const result = makeResult({
			ok: false,
			phases: {
				bootstrap: { detail: 'queue missing', ok: false },
				consent: { ok: true },
				load: { ok: true },
				runtime: { detail: 'stub never replaced', ok: false },
			},
		});

		expect(failedPhases(result)).toEqual(['bootstrap', 'runtime']);
	});
});

describe('failure signatures', () => {
	it('round-trips through the issue body marker', () => {
		const result = makeResult({
			ok: false,
			phases: {
				load: { ok: false },
				runtime: { ok: false },
			},
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(buildMonitorSignature(result)).toBe('load,runtime');
		expect(signatureFromIssueBody(body)).toBe('load,runtime');
		expect(signatureFromIssueBody(undefined)).toBeUndefined();
		expect(signatureFromIssueBody('no marker here')).toBeUndefined();
	});
});

describe('buildMonitorIssueBody', () => {
	it('includes vendor, phases, loader, run metadata, and repro command', () => {
		const result = makeResult({
			consoleErrors: ['boom'],
			loader: {
				contentType: 'text/html',
				status: 500,
				url: 'https://www.clarity.ms/tag/c15tfake00',
			},
			ok: false,
			phases: {
				bootstrap: { detail: 'queue seeded', ok: true },
				load: { detail: 'loader responded with HTTP 500', ok: false },
			},
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(body).toContain('`microsoft-clarity`');
		expect(body).toContain('@c15t/integrations/microsoft-clarity');
		expect(body).toContain('**Failed phase(s)**: load');
		expect(body).toContain('https://www.clarity.ms/tag/c15tfake00');
		expect(body).toContain('HTTP 500');
		expect(body).toContain('abc1234');
		expect(body).toContain('https://github.com/c15t/c15t/actions/runs/1');
		expect(body).toContain(
			'bun run --filter @c15t/integrations test:live-vendors -- --vendor microsoft-clarity'
		);
		expect(body).toContain('Console errors');
	});

	it('reports loader bundle provenance so a failure can be bisected', () => {
		// These two lines are the whole reason the digest and version are
		// collected: comparing a red report against the last green one should
		// say whether upstream shipped a new bundle without diffing CDN files.
		const result = makeResult({
			loader: {
				bodyHash: 'a1b2c3d4e5f60718',
				bytes: 48_213,
				contentType: 'application/javascript',
				status: 200,
				url: 'https://eu-assets.i.posthog.com/static/array.js',
			},
			ok: false,
			phases: { runtime: { detail: 'SDK never installed', ok: false } },
			sdkVersion: '1.410.2',
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(body).toContain(
			'**Loader bundle**: `a1b2c3d4e5f60718` (48213 bytes)'
		);
		expect(body).toContain('**Vendor SDK version**: `1.410.2`');
	});

	it('reports a known zero-byte loader body', () => {
		const result = makeResult({
			loader: {
				bodyHash: 'e3b0c44298fc1c14',
				bytes: 0,
				status: 200,
				url: 'https://example.test/empty.js',
			},
			ok: false,
			phases: { load: { detail: 'empty response', ok: false } },
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(body).toContain('**Loader bundle**: `e3b0c44298fc1c14` (0 bytes)');
	});

	it('omits provenance lines when the loader body was unreadable', () => {
		// Redirects and cached/aborted responses carry no body, and not every
		// vendor declares `runtimeVersion` — neither should print an empty row.
		const result = makeResult({
			loader: { status: 302, url: 'https://example.test/tag.js' },
			ok: false,
			phases: { load: { detail: 'no response', ok: false } },
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(body).not.toContain('**Loader bundle**');
		expect(body).not.toContain('**Vendor SDK version**');
	});

	it('sanitizes a vendor-supplied SDK version before embedding it', () => {
		// `sdkVersion` is read out of the probed page, so it is third-party text
		// on the same footing as console output.
		const result = makeResult({
			ok: false,
			phases: { runtime: { detail: 'nope', ok: false } },
			sdkVersion: '1.0.0` <img src=x onerror=alert(1)>',
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(body).toContain('**Vendor SDK version**');
		expect(body).not.toContain('onerror=alert(1)>`');
	});

	it('sanitizes third-party text and notes overflowed error lists', () => {
		const errors = Array.from(
			{ length: 12 },
			(_, index) => `error ${index} with \`backticks\`\nand newlines`
		);
		const result = makeResult({
			consoleErrors: errors,
			loader: {
				status: 500,
				url: 'https://evil.example/`payload`',
			},
			ok: false,
			phases: {
				load: {
					detail: 'loader said `<img src=x onerror=alert(1)>`',
					ok: false,
				},
			},
		});
		const body = buildMonitorIssueBody(result, makeReport([result]));

		expect(body).not.toContain('`<img');
		expect(body).not.toContain('```payload');
		expect(body).toContain('…and 2 more');
		expect(body).not.toContain('and newlines\n-');
	});
});

describe('planMonitorIssueActions', () => {
	const failing = makeResult({
		label: 'PostHog',
		ok: false,
		packageSubpath: 'posthog',
		phases: { load: { detail: 'timeout', ok: false } },
		vendor: 'posthog',
	});
	const passing = makeResult({ vendor: 'microsoft-clarity' });

	it('keeps standalone SDK results separate from a regional snippet failure', () => {
		const snippet = {
			number: 1,
			title: buildMonitorIssueTitle('customer-io'),
		};
		const sdk = makeResult({
			contract: 'standalone SDK',
			label: 'Customer.io',
			packageSubpath: 'customer-io',
			vendor: 'customer-io',
		});
		const green = makeReport([sdk]);
		expect(planMonitorIssueActions(green, [snippet]).close).toEqual([]);

		const red = makeReport([
			{ ...sdk, ok: false, phases: { runtime: { ok: false } } },
		]);
		const plan = planMonitorIssueActions(red, [snippet]);
		expect(plan.update).toEqual([]);
		expect(plan.create).toHaveLength(1);
		const title =
			'[vendor-script-monitor] customer-io (standalone SDK) live script contract failed';
		expect(plan.create[0]?.title).toBe(title);
		const issues = [snippet, { number: 2, title }];
		expect(planMonitorIssueActions(red, issues).update[0]?.issueNumber).toBe(2);
		expect(planMonitorIssueActions(green, issues).close).toMatchObject([
			{ issueNumber: 2, vendor: 'customer-io' },
		]);
	});

	it('creates an issue for a failing vendor without an open issue', () => {
		const plan = planMonitorIssueActions(makeReport([failing]), []);

		expect(plan.create).toHaveLength(1);
		expect(plan.create[0]?.title).toBe(buildMonitorIssueTitle('posthog'));
		expect(plan.update).toHaveLength(0);
		expect(plan.close).toHaveLength(0);
	});

	it('stays silent when a vendor keeps failing with the same signature', () => {
		const existingBody = buildMonitorIssueBody(failing, makeReport([failing]));
		const plan = planMonitorIssueActions(makeReport([failing]), [
			{
				body: existingBody,
				number: 42,
				title: buildMonitorIssueTitle('posthog'),
			},
		]);

		expect(plan.create).toHaveLength(0);
		expect(plan.update).toHaveLength(0);
		expect(plan.close).toHaveLength(0);
	});

	it('updates the issue when the failure signature changes', () => {
		const previous = makeResult({
			ok: false,
			phases: { runtime: { ok: false } },
			vendor: 'posthog',
		});
		const existingBody = buildMonitorIssueBody(
			previous,
			makeReport([previous])
		);
		const plan = planMonitorIssueActions(makeReport([failing]), [
			{
				body: existingBody,
				number: 42,
				title: buildMonitorIssueTitle('posthog'),
			},
		]);

		expect(plan.update).toHaveLength(1);
		expect(plan.update[0]?.issueNumber).toBe(42);
		expect(signatureFromIssueBody(plan.update[0]?.body)).toBe('load');
	});

	it('closes the open issue when the vendor recovers', () => {
		const plan = planMonitorIssueActions(makeReport([passing]), [
			{ number: 7, title: buildMonitorIssueTitle('microsoft-clarity') },
		]);

		expect(plan.close).toHaveLength(1);
		expect(plan.close[0]?.issueNumber).toBe(7);
		expect(plan.create).toHaveLength(0);
	});

	it('leaves vendors outside the report untouched', () => {
		const plan = planMonitorIssueActions(makeReport([passing]), [
			{ number: 7, title: buildMonitorIssueTitle('microsoft-clarity') },
			{ number: 8, title: buildMonitorIssueTitle('segment') },
		]);

		expect(plan.close).toHaveLength(1);
		expect(plan.close[0]?.vendor).toBe('microsoft-clarity');
	});

	it('ignores skipped vendors and unrelated issues', () => {
		const skipped = makeResult({
			ok: true,
			skipReason: 'edge-injected',
			skipped: true,
			vendor: 'cloudflare-zaraz',
		});
		const plan = planMonitorIssueActions(makeReport([skipped]), [
			{ number: 1, title: 'Unrelated issue' },
		]);

		expect(plan.create).toHaveLength(0);
		expect(plan.update).toHaveLength(0);
		expect(plan.close).toHaveLength(0);
	});
});
