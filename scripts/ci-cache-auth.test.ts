import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const read = (path: string) =>
	parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

const action = read('.github/actions/setup/action.yml');
const authentication = action.runs.steps.find((step: { uses?: string }) =>
	step.uses?.startsWith('vercel/setup-turborepo-remote-cache-action@')
);

const authenticates = (
	event: string,
	ref: string,
	repository = 'c15t/c15t',
	runnerEnvironment = 'github-hosted'
): boolean =>
	runInNewContext(authentication.if, {
		contains: (values: string[], value: string) => values.includes(value),
		fromJSON: JSON.parse,
		github: { event_name: event, ref, repository },
		runner: { environment: runnerEnvironment },
	});

describe('CI remote cache authentication', () => {
	it.each(['main', 'canary'])('authenticates trusted runs on %s', (branch) => {
		for (const event of ['push', 'schedule', 'workflow_dispatch']) {
			expect(authenticates(event, `refs/heads/${branch}`)).toBe(true);
		}
	});

	it('denies PRs, forks, and other branches even if one identity field matches', () => {
		for (const branch of ['v3', '2.0.0']) {
			expect(authenticates('push', `refs/heads/${branch}`)).toBe(false);
		}
		for (const event of ['pull_request', 'pull_request_target']) {
			expect(authenticates(event, 'refs/heads/canary')).toBe(false);
			expect(authenticates(event, 'refs/pull/1426/merge')).toBe(false);
		}
		expect(authenticates('push', 'refs/heads/canary', 'contributor/c15t')).toBe(
			false
		);
		expect(authenticates('workflow_dispatch', 'refs/heads/feature')).toBe(
			false
		);
		expect(authenticates('issue_comment', 'refs/heads/canary')).toBe(false);
	});

	// Depot runners register as self-hosted and point Turbo at Depot Cache,
	// where a Vercel token is useless. Any runner GitHub does not host stays out.
	it('leaves trusted runs on self-hosted runners to their own cache', () => {
		for (const event of ['push', 'schedule', 'workflow_dispatch']) {
			for (const branch of ['main', 'canary']) {
				expect(
					authenticates(
						event,
						`refs/heads/${branch}`,
						'c15t/c15t',
						'self-hosted'
					)
				).toBe(false);
			}
		}
	});

	it('selects a cache policy and revokes the short-lived token after the job', () => {
		expect(authentication.uses).toMatch(/@[a-f\d]{40}$/u);
		expect(authentication.with).toMatchObject({
			audience: 'https://vercel.com/inth',
			policy: `\${{ env.TURBO_CACHE_POLICY }}`,
			revoke: true,
			team: `\${{ env.TURBO_TEAM }}`,
		});
	});

	it('reads repository variables in workflows, where GitHub supports that context', () => {
		expect(JSON.stringify(action)).not.toMatch(
			/\$\{\{[^}]*\b(?:vars|secrets)\s*\./u
		);
		for (const name of [
			'ci',
			'release',
			'bundle-analysis',
			'benchmark-regression',
		]) {
			expect(read(`.github/workflows/${name}.yml`).env).toMatchObject({
				TURBO_CACHE_POLICY: `\${{ vars.TURBO_CACHE_POLICY }}`,
				TURBO_TEAM: `\${{ vars.TURBO_TEAM }}`,
			});
		}
	});

	it('grants OIDC only to jobs that authenticate or call authenticated workflows', () => {
		interface WorkflowJob {
			permissions?: Record<string, string>;
			steps?: { uses?: string }[];
			uses?: string;
		}
		// A job needs OIDC when it runs the setup action, or calls a workflow
		// with a job that does.
		const usesOidc = (job: WorkflowJob): boolean =>
			Boolean(
				job.steps?.some((step) => step.uses === './.github/actions/setup')
			) ||
			(job.uses?.startsWith('./.github/workflows/') === true &&
				Object.values<WorkflowJob>(read(job.uses.slice(2)).jobs).some(
					usesOidc
				));
		for (const name of [
			'ci',
			'release',
			'validation',
			'bundle-analysis',
			'benchmark-regression',
		]) {
			const workflow = read(`.github/workflows/${name}.yml`);
			expect(workflow.permissions, name).not.toHaveProperty('id-token');
			for (const [id, job] of Object.entries<WorkflowJob>(workflow.jobs)) {
				expect(job.permissions?.['id-token'], `${name}.${id}`).toBe(
					usesOidc(job) ? 'write' : undefined
				);
			}
		}
		const release = read('.github/workflows/release.yml');
		for (const job of ['checks', 'publish']) {
			expect(release.jobs[job].permissions).toHaveProperty('id-token', 'write');
		}
		expect(read('.github/workflows/validation.yml').permissions).toHaveProperty(
			'actions',
			'read'
		);
	});

	it('does not inject or forward stored Vercel API secrets', () => {
		for (const name of ['ci', 'release']) {
			const workflow = JSON.stringify(read(`.github/workflows/${name}.yml`));
			expect(workflow).not.toContain('secrets.TURBO_TOKEN');
			expect(workflow).not.toContain('secrets.TURBO_TEAM');
			expect(read(`.github/workflows/${name}.yml`)).not.toHaveProperty(
				'on.workflow_call.secrets.TURBO_TOKEN'
			);
		}
	});
});
