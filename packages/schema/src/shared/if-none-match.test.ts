import { describe, expect, it } from 'vitest';

import { matchesIfNoneMatch } from './if-none-match';

describe('If-None-Match for an existing representation', () => {
	it.each([
		['"v1"', '"v1"'],
		['W/"v1"', '"v1"'],
		['"v1"', 'W/"v1"'],
		['W/"v1"', 'W/"v1"'],
		['"old,tag" ,\t W/"v1" , "other"', '"v1"'],
		[', "old",, "v1,2" ,', 'W/"v1,2"'],
		['*', undefined],
		[' \t* ', '"v1"'],
	])('matches %s against %s', (header, etag) => {
		expect(matchesIfNoneMatch(header, etag)).toBe(true);
	});

	it.each([
		null,
		undefined,
		'',
		'v1',
		'w/"v1"',
		'W/"V1"',
		'"old", W/"v10"',
		'"old,v1"',
		'"v1", *',
		'"v1" "other"',
	])('ignores a stale or invalid condition %j', (header) => {
		expect(matchesIfNoneMatch(header, '"v1"')).toBe(false);
	});
});
