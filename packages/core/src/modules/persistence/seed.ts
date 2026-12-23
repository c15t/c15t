/**
 * Read-only checks shared by startup and streamed state. A provider can
 * adopt a seed before persistence mounts, without loading the writer.
 * @internal
 */
import type { InternalKernel } from '../../kernel/internals';
import type {
	ConsentSnapshot,
	ExplicitChoice,
	HydrationRecords,
} from '../../types';
import {
	choiceSinceEpoch,
	noticeSinceEpoch,
	streamedRecordsSinceEpoch,
	vendorChoiceSinceEpoch,
} from './epoch';
import { readStoredRecordsForReconcile } from './hydrate';
import type { StoredRecords } from './hydrate';
import { isNewerDenial, resolveStorageKeys } from './record-storage';
import type { StorageConfig } from './types';

// By consent key, the kernel whose writes wait for the write code, while
// they wait. A handle mounted meanwhile (a provider remounted right after a
// choice) starts from that kernel's records, not from storage that does not
// hold them yet. A later handle's own write replaces the entry; the earlier
// write landing afterwards keeps the newer decision per category, as every
// write does, and leaves the newer entry alone. Entries are compared by
// kernel, so handles sharing a kernel share one. Landing, a landed write
// and `clear()` remove the entry. A disposed handle whose load retries give
// up keeps it: its writes never reach storage, so a later mount still needs
// its records. That holds one kernel per key until a handle for the key
// writes or clears.
/**
 * Exported for tests.
 *
 * @internal
 */
export const queuedWrites = new Map<string, InternalKernel>();

/**
 * The choice a seeded kernel takes when it mounts, or `undefined` to keep
 * the seed. A seed the clear epoch voided whole yields to storage. Seeded
 * decisions that outlive the clear stay, and only a newer stored denial is
 * laid over them. A seeded category the epoch voided takes what storage
 * holds for it.
 */
export const seededChoicePatch = function seededChoicePatch(
	seeded: ExplicitChoice | null,
	surviving: ExplicitChoice | null,
	stored: ExplicitChoice | null | undefined
): ExplicitChoice | null | undefined {
	if (seeded && !surviving) {
		return stored ?? null;
	}
	const kept = surviving?.categories ?? {};
	const denials = Object.entries(stored?.categories ?? {}).filter(
		([category, decision]) =>
			isNewerDenial(decision, kept[category as keyof typeof kept])
	);
	if (surviving === seeded && denials.length === 0) {
		return undefined;
	}
	// Only a category the epoch voided yields to storage. One that survived
	// wins, and one the seed never held takes no stored grant.
	const yielded = Object.entries(stored?.categories ?? {}).filter(
		([category]) =>
			seeded !== null && category in seeded.categories && !(category in kept)
	);
	return {
		categories: {
			...Object.fromEntries(yielded),
			...kept,
			...Object.fromEntries(denials),
		},
		version: 3,
	};
};

/**
 * Whether another handle's queued records include one from before the clear
 * epoch. Such a queue never saw that clear, so a seeded page takes from it
 * only what was recorded since.
 */
const queueMissedClear = function queueMissedClear(
	queued: ConsentSnapshot,
	epoch: number
): boolean {
	return [
		choiceSinceEpoch(queued.explicitChoice, epoch, false) !==
			queued.explicitChoice,
		noticeSinceEpoch(queued.noticeDismissal, epoch) !== queued.noticeDismissal,
		vendorChoiceSinceEpoch(queued.vendorChoice, epoch) !== queued.vendorChoice,
	].includes(true);
};

/**
 * The record made later, or the one that exists. The stored record wins a
 * tie, as it does when the writer reconciles.
 */
const laterOf = function laterOf<RecordType>(
	stored: RecordType | null,
	queued: RecordType | null,
	madeAt: (record: RecordType) => number
): RecordType | null {
	if (!(stored && queued)) {
		return queued ?? stored;
	}
	return madeAt(queued) > madeAt(stored) ? queued : stored;
};

/**
 * Storage's records with another handle's queued ones laid over them, for a
 * queue that missed the clear `epoch` marks. A queued record from before
 * that clear is void. Of the rest, the later of the queued and the stored
 * one stands, category by category for a choice.
 */
const queuedSinceClear = function queuedSinceClear(
	stored: HydrationRecords,
	queued: ConsentSnapshot,
	epoch: number
): HydrationRecords {
	const choice = choiceSinceEpoch(queued.explicitChoice, epoch, false);
	const categories = { ...stored.choice?.categories };
	for (const [category, decision] of Object.entries(choice?.categories ?? {})) {
		const key = category as keyof typeof categories;
		categories[key] = laterOf(
			categories[key] ?? null,
			decision,
			(made) => made.confirmedAt
		) as (typeof categories)[typeof key];
	}
	return {
		...stored,
		choice:
			Object.keys(categories).length > 0 ? { categories, version: 3 } : null,
		noticeDismissal: laterOf(
			stored.noticeDismissal ?? null,
			noticeSinceEpoch(queued.noticeDismissal, epoch),
			(made) => made.dismissedAt
		),
		vendorChoice: laterOf(
			stored.vendorChoice ?? null,
			vendorChoiceSinceEpoch(queued.vendorChoice, epoch),
			(made) => made.confirmedAt
		),
	};
};

/** Include decisions still waiting for the writer without reviving a cleared queue. */
export const pendingRecords = function pendingRecords(
	read: StoredRecords,
	consentKey: string,
	owner?: InternalKernel
): HydrationRecords {
	const pending = queuedWrites.get(consentKey);
	if (!pending || pending === owner) {
		return read.records;
	}
	const queued = pending.getSnapshot();
	return queueMissedClear(queued, read.epoch)
		? queuedSinceClear(read.records, queued, read.epoch)
		: { ...read.records, ...queued, choice: queued.explicitChoice };
};

/**
 * Layout effects can adopt a seed before persistence mounts. Apply the same
 * clear and denial checks before any callback can observe a cached grant.
 * @internal
 */
export const filterStreamedSeed = function filterStreamedSeed(
	records: HydrationRecords,
	storageConfig: StorageConfig | undefined,
	at: number
): HydrationRecords {
	const read = readStoredRecordsForReconcile(storageConfig, at);
	const seed = streamedRecordsSinceEpoch(records, read.epoch);
	if (!(seed.choice || seed.noticeDismissal || seed.vendorChoice)) {
		return seed;
	}
	const stored = pendingRecords(
		read,
		resolveStorageKeys(storageConfig).consent
	);
	// Only categories removed by the clear may take a stored grant. A
	// surviving server refusal remains authoritative over a browser grant.
	const choice = seededChoicePatch(
		records.choice ?? null,
		seed.choice ?? null,
		stored.choice
	);
	return choice === undefined ? seed : { ...seed, choice };
};
