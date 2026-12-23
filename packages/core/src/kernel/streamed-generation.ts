import type { InitResponse } from '../types';

/**
 * Only the response composed from a stream can refresh its records
 * generation. Filter after the last await, since another layout can clear
 * consent while the response travels back through the transport.
 * @internal
 */
const streamedResponses = new WeakMap<InitResponse, () => number | undefined>();

/** Register the storage check only on this response, never on a reused transport result. @internal */
export const checkStreamOnApply = (
	response: InitResponse,
	refresh: () => number | undefined
): void => {
	streamedResponses.set(response, refresh);
};

/** A superseded request cannot touch the live kernel, even to refresh storage. @internal */
export const generationForResponse = (
	response: InitResponse,
	original: number,
	current: boolean
): number =>
	current ? (streamedResponses.get(response)?.() ?? original) : original;
