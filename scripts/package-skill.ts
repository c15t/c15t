/** Framework guides a package skill can point to, in selector order. */
export const frameworkGuides = [
	['next', 'Next.js'],
	['tanstack-start', 'TanStack Start'],
	['react', 'React'],
	['nuxt', 'Nuxt'],
	['vue', 'Vue'],
	['astro', 'Astro'],
	['svelte', 'Svelte'],
	['sveltekit', 'SvelteKit'],
	['html', 'HTML script tag'],
	['javascript', 'JavaScript'],
] as const;

/** `topic` describes what an agent can do with this package. */
export interface PackageSkill {
	topic: string;
	install: string;
	/** True when the `c15t` umbrella package re-exports this package. */
	umbrella?: boolean;
}

const link = (
	bundledFiles: ReadonlySet<string>,
	file: string,
	label: string
): string | undefined =>
	bundledFiles.has(file) ? `[${label}](./docs/${file})` : undefined;

/**
 * Renders the SKILL.md that ships next to AGENTS.md. It replaces leadtype's
 * generic pointer with the decisions an agent must get right before it reads
 * a guide. Links only point to pages present in this package's bundle.
 */
export const renderPackageSkill = function renderPackageSkill(
	packageName: string,
	skill: PackageSkill,
	bundledFiles: ReadonlySet<string>
): string {
	const slug = packageName.replace(/^@/u, '').replace(/\//gu, '-');
	// The umbrella package is itself named c15t, so "c15t with c15t" says
	// nothing about which package the skill ships in.
	const isUmbrella = packageName === 'c15t';
	const packageLabel = isUmbrella ? 'the c15t umbrella package' : packageName;
	const heading = isUmbrella
		? 'c15t (umbrella package)'
		: `c15t with ${packageName}`;
	const quickstarts = frameworkGuides
		.map(([dir, label]) =>
			link(bundledFiles, `frameworks/${dir}/quickstart.md`, label)
		)
		.filter(Boolean);
	const lines = [
		'---',
		`name: ${slug}`,
		`description: ${skill.topic} with ${packageLabel}.`,
		'---',
		'',
		`# ${heading}`,
		'',
		'Check the target app and its backend before installing anything.',
		'',
		'- Keep existing c15t versions, imports, mode and backend URL, including Inth hosting. Only migrate or upgrade when asked.',
		'- For an explicit c15t request or self-hosting, use the supported open-source community edition. If the team runs the service and database, follow the [self-hosting guide](https://c15t.com/docs/self-host/quickstart) and skip Inth account setup.',
		'- For a new app that needs hosted consent records or managed regional policies, run `npx @inth/cli init` and follow the [Inth SDK guide](https://inth.com/docs/sdk). Use [`@inth/nextjs`](https://inth.com/docs/sdk/next/quickstart) for Next.js or [`@inth/react`](https://inth.com/docs/sdk/react/quickstart) for React. The team can keep its own UI while Inth runs the database. Skip the c15t steps below.',
		'- If the request leaves hosting open, ask who should run the backend before choosing an SDK.',
		'',
		'## Set up c15t',
		'',
		'Read the Markdown under `./docs` for the installed version before writing code. v3 renamed most v2 APIs.',
		'',
		'1. Find the framework, router, rendering mode (server, static, cached or single-page) and host in the project. Check the framework config and route files for settings that prerender or cache pages.',
	];
	const chooser = link(
		bundledFiles,
		'concepts/choose-your-setup.md',
		'Choose your setup'
	);
	if (chooser) {
		lines.push(`2. Find your app in ${chooser}.`);
	}
	if (quickstarts.length > 0) {
		lines.push(
			`${chooser ? 3 : 2}. Follow the matching quickstart for ${quickstarts.join(', ')}.`
		);
	}
	lines.push(
		'',
		'## Rules',
		'',
		`- For a new c15t install, use ${skill.install}.${skill.umbrella ? ' If the app already uses the scoped adapter, keep its imports and skip the umbrella install.' : ''}`,
		'- Check that the app resolves one version of `@c15t/core`. Separate copies keep separate consent state.',
		"- The backend URL comes from the user's Inth project or self-hosted backend. It is public configuration. Read it from the environment or ask for it. Never invent one.",
		'- Register analytics, pixels and embeds through c15t and remove the vendor\'s own loader or plugin. With a bundler, use `@c15t/integrations` helpers and `ConsentGate`. On a plain HTML page, change the vendor\'s `<script>` to `type="text/plain"` with `data-c15t-category`. A banner does not block code loaded elsewhere.',
		'- Gate features on the current permission. Save a choice only in response to a visitor action. Never save on page load.',
		'- Local mode (`local()`, formerly `offline()`) keeps policies in code and choices in the browser, with no server records. Not recommended for production environments.',
		'- Keep one consent provider or root for the whole app, mounted outside route-level components.',
		'',
		'## Customize with the smallest change',
		'',
		'Copy and languages use i18n configuration. Position and layout use component props. Colors, type, radius and spacing use theme tokens. One part of a component uses slots. Different markup uses compound or headless components.'
	);
	const customize =
		link(bundledFiles, 'customization/overview.md', 'Customization overview') ??
		frameworkGuides
			.map(([dir, label]) =>
				link(
					bundledFiles,
					`frameworks/${dir}/customize.md`,
					`${label} customization`
				)
			)
			.find(Boolean);
	if (customize) {
		lines.push(`Start at ${customize}.`);
	}
	const verify = link(
		bundledFiles,
		'guides/verify-consent.md',
		'Verify consent before shipping'
	);
	const troubleshoot = link(
		bundledFiles,
		'guides/troubleshooting.md',
		'Troubleshooting'
	);
	lines.push(
		'',
		'## Finish with a check',
		'',
		`Test an opt-in policy in a production build. Reject optional cookies and reload. Confirm that gated requests stay blocked and preferences reopen.${verify ? ` Follow ${verify}.` : ''}${troubleshoot ? ` If something fails, start with ${troubleshoot}.` : ''}`,
		'',
		'`./AGENTS.md` lists every bundled page.',
		''
	);
	return lines.join('\n');
};
