/**
 * The first `init()` of a runtime whose `prefetch` was a promise.
 *
 * A host that streams its prefetch passes `streamPrefetch` (this code
 * imported statically) or `lazyStreamPrefetch` (imported once a prefetch is
 * a promise) in the provider runtime's modules; one that never does ships
 * none of this. A provider shared by both kinds of host imports this module
 * through `@c15t/core/runtime/streamed-init` and wraps it with
 * `streamPrefetchWith` where it streams: the Next.js and TanStack Start
 * roots do, through the React provider.
 *
 * - A config that resolves with a policy becomes the init response
 *   outright: no network request. The runtime's own `overrides` win over
 *   the server's, as they do for a ready prefetch.
 * - A config without a policy (stored records, geo, language only) is a
 *   baseline: its overrides and records are applied to the kernel, then the
 *   transport's init runs with those overrides. Merge the newest receipts
 *   first so a newer browser choice holds even when that init fails.
 * - A rejected promise is logged outside production and the transport's
 *   init runs as though there were no prefetch.
 */
import type { InternalKernel } from '../kernel/internals';
import { checkStreamOnApply } from '../kernel/streamed-generation';
import { isProductionBuild } from '../libs/is-production';
import type { kernelConfigToInitResponse } from '../transports/init-output';
import type {
	ConsentKernel,
	InitContext,
	InitResponse,
	KernelConfig,
	KernelOverrides,
	KernelTransport,
} from '../types';
import type { RuntimePrefetch } from './types';

const hasKeys = function hasKeys(value: KernelOverrides): boolean {
	return Object.keys(value).length > 0;
};

const warn = function warn(...message: unknown[]): void {
	if (!isProductionBuild()) {
		console.warn(...message);
	}
};

/**
 * A clear or a newer denial can advance the records generation once.
 * Only a request still current on entry may follow that refresh.
 * A subject change or a second, reentrant clear still wins.
 */
const filterStream = function filterStream(
	config: RuntimePrefetch,
	{ kernel, recordsGeneration }: StreamedInitOptions
) {
	const filter = kernel?.filterStreamedRecords;
	if (!kernel || !filter) {
		return { config, recordsGeneration };
	}
	const before = kernel.getSnapshot();
	const current = kernel.getRecordsGeneration() === recordsGeneration;
	const initialRecords = filter(config.initialRecords);
	const after = kernel.getSnapshot();
	const generation = kernel.getRecordsGeneration();
	const refreshed =
		current &&
		recordsGeneration !== undefined &&
		generation === recordsGeneration + 1 &&
		before.subject?.subjectId === after.subject?.subjectId &&
		before.user === after.user;
	return {
		config:
			initialRecords === config.initialRecords
				? config
				: { ...config, initialRecords },
		recordsGeneration: refreshed ? generation : recordsGeneration,
	};
};

/**
 * Both a policy-bearing stream and a fallback request can cross a clear
 * while their response is in flight. Check at the kernel's commit point.
 */
const checkOnApply = function checkOnApply(
	response: InitResponse,
	options: StreamedInitOptions,
	resolved?: RuntimePrefetch
): InitResponse {
	const pending = { ...response };
	checkStreamOnApply(pending, () => {
		const { config, recordsGeneration } = filterStream(
			resolved ?? { initialRecords: response.records },
			options
		);
		if (resolved) {
			options.onResolved(config);
		}
		pending.records = config.initialRecords;
		return recordsGeneration;
	});
	return pending;
};

/** Inputs for {@link resolveStreamedInit}. */
export interface StreamedInitOptions {
	/** The context the kernel called `init()` with. */
	context: InitContext;
	/** The kernel being initialized, once it exists. */
	kernel:
		| (ConsentKernel & Pick<InternalKernel, 'filterStreamedRecords'>)
		| null;
	/** Called with the resolved config before it is applied. */
	onResolved: (config: KernelConfig) => void;
	/** The runtime's own overrides, which win over the server's. */
	overrides: KernelOverrides | undefined;
	/** The pending prefetch. */
	prefetch: PromiseLike<RuntimePrefetch>;
	/**
	 * The kernel's records generation when `init()` started. Only the
	 * stream's own storage refresh can advance it for this response.
	 */
	recordsGeneration: number | undefined;
	/** Whether the runtime runs an experiment of its own. */
	runsExperiment: boolean;
	/** The transport to fall back to. */
	transport: KernelTransport;
	/**
	 * `kernelConfigToInitResponse`, passed in rather than imported so a
	 * resolver loaded on demand shares no module with the first-load chunk.
	 */
	toInitResponse: typeof kernelConfigToInitResponse;
}

/**
 * Wait for a streamed prefetch and turn it into the first init response.
 *
 * @param options - See {@link StreamedInitOptions}.
 * @returns The init response the kernel applies.
 * @internal
 */
export const resolveStreamedInit = async function resolveStreamedInit(
	options: StreamedInitOptions
): Promise<InitResponse> {
	const { context, kernel, overrides, transport } = options;
	let resolved: RuntimePrefetch;
	try {
		resolved = (await options.prefetch) ?? {};
	} catch (error) {
		warn('c15t: prefetch rejected; using transport init.', error);
		return checkOnApply((await transport.init?.(context)) ?? {}, options);
	}
	if (resolved.experiment && !options.runsExperiment) {
		warn(
			'c15t: the streamed consent state carries an experiment, but the runtime started before it arrived and runs none. Await the server result, or also pass `experiment` to the options.'
		);
	}
	const response = options.toInitResponse(resolved);
	if (response) {
		const resolvedOverrides = {
			...(response.resolvedOverrides ?? {}),
			...(overrides ?? {}),
		};
		if (hasKeys(resolvedOverrides)) {
			response.resolvedOverrides = resolvedOverrides;
		}
		return checkOnApply(response, options, resolved);
	}

	const baseline = {
		...(resolved.initialOverrides ?? {}),
		...(overrides ?? {}),
	};
	if (kernel && hasKeys(baseline)) {
		kernel.set.overrides(baseline);
	}
	const { config, recordsGeneration } = filterStream(resolved, options);
	options.onResolved(config);
	if (
		kernel &&
		config.initialRecords &&
		kernel.getRecordsGeneration() === recordsGeneration
	) {
		(kernel as InternalKernel).mergeServerRecords(config.initialRecords);
	}
	const fallback = await transport.init?.({
		...context,
		overrides: { ...context.overrides, ...baseline },
	});
	return checkOnApply(fallback ?? {}, options);
};
