import type { InitResponse } from '../types';

/**
 * A stream can discover a clear and refresh storage while filtering its
 * receipts. Only that response has been checked against the refreshed
 * records. A subsequent change still invalidates it like any other init.
 * @internal
 */
const refreshedStreams = new WeakMap<InitResponse, number>();

/** @internal */
export const rememberStreamRefresh = (
	response: InitResponse,
	generation: number | undefined,
	original: number | undefined
): void => {
	if (generation !== undefined && generation !== original) {
		refreshedStreams.set(response, generation);
	}
};

/** @internal */
export const generationForResponse = (
	response: InitResponse,
	original: number
): number => refreshedStreams.get(response) ?? original;
