import { translations as ar } from './ar';
import { translations as bg } from './bg';
import { translations as bn } from './bn';
import { translations as cs } from './cs';
import { translations as cy } from './cy';
import { translations as da } from './da';
import { translations as de } from './de';
import { translations as el } from './el';
import { translations as en } from './en';
import { translations as es } from './es';
import { translations as et } from './et';
import { translations as fi } from './fi';
import { translations as fr } from './fr';
import { translations as ga } from './ga';
import { translations as gu } from './gu';
import { translations as he } from './he';
import { translations as hi } from './hi';
import { translations as hr } from './hr';
import { translations as ht } from './ht';
import { translations as hu } from './hu';
import { translations as id } from './id';
import { translations as is } from './is';
import { translations as it } from './it';
import { translations as ja } from './ja';
import { translations as kn } from './kn';
import { translations as ko } from './ko';
import { translations as lb } from './lb';
import { translations as lt } from './lt';
import { translations as lv } from './lv';
import { translations as ml } from './ml';
import { translations as mr } from './mr';
import { translations as ms } from './ms';
import { translations as mt } from './mt';
import { translations as nb } from './nb';
import { translations as nl } from './nl';
import { translations as nn } from './nn';
import { translations as or } from './or';
import { translations as pa } from './pa';
import { translations as pl } from './pl';
import { translations as pt } from './pt';
import { translations as rm } from './rm';
import { translations as ro } from './ro';
import { translations as ru } from './ru';
import { translations as sk } from './sk';
import { translations as sl } from './sl';
import { translations as sv } from './sv';
import { translations as ta } from './ta';
import { translations as te } from './te';
import { translations as th } from './th';
import { translations as tr } from './tr';
import { translations as ur } from './ur';
import { translations as vi } from './vi';
import { translations as yi } from './yi';
import { translations as zh } from './zh';

/**
 * Base translations object containing all available language translations.
 *
 * Maps ISO 639-1 language codes to their respective translation objects.
 * Includes all 24 official languages of the European Union as well as additional languages.
 *
 * @example
 * ```typescript
 * import { baseTranslations } from '@c15t/translations/all';
 * const english = baseTranslations.en;
 * const german = baseTranslations.de;
 * ```
 */
const baseTranslations = {
	ar,
	bg,
	bn,
	cs,
	cy,
	da,
	de,
	el,
	en,
	es,
	et,
	fi,
	fr,
	ga,
	gu,
	he,
	hi,
	hr,
	ht,
	hu,
	id,
	is,
	it,
	ja,
	kn,
	ko,
	lb,
	lt,
	lv,
	ml,
	mr,
	ms,
	mt,
	nb,
	nl,
	nn,
	or,
	pa,
	pl,
	pt,
	rm,
	ro,
	ru,
	sk,
	sl,
	sv,
	ta,
	te,
	th,
	tr,
	ur,
	vi,
	yi,
	zh,
} as const;

/**
 * Type alias for the base translations object.
 *
 * Represents the readonly type of {@link baseTranslations}, providing type-safe
 * access to all available language translations.
 *
 * @example
 * ```ts
 * import type { BaseTranslations } from '@c15t/translations/all';
 *
 * function processTranslations(translations: BaseTranslations) {
 *   // Type-safe access to translations
 *   const english = translations.en;
 * }
 * ```
 */
type BaseTranslations = typeof baseTranslations;

export type { BaseTranslations };
export { baseTranslations };
