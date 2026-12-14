/**
 * Weak comparison for GET and HEAD of an existing representation (RFC 9110
 * §13.1.2). The wildcard matches even when the origin supplied no ETag.
 *
 * @internal
 */
export const matchesIfNoneMatch = function matchesIfNoneMatch(
	header: string | null | undefined,
	etag: string | undefined
): boolean {
	if (!header) {
		return false;
	}
	if (/^[ \t]*\*[ \t]*$/u.test(header)) {
		return true;
	}
	if (!etag) {
		return false;
	}

	const current = etag.replace(/^W\//u, '');
	// Skip whitespace and empty list members in one pass (RFC 9110 §5.6.1).
	// A comma inside a quoted tag belongs to the tag, not the list.
	const member = /(?:W\/)?(?<tag>"[\x21\x23-\x7e\x80-\xff]*")[ \t]*(?:,|$)/uy;
	let matched = false;
	while (member.lastIndex < header.length) {
		const char = header[member.lastIndex];
		if (char === ' ' || char === '\t' || char === ',') {
			member.lastIndex += 1;
			continue;
		}
		const match = member.exec(header);
		if (!match) {
			return false;
		}
		matched ||= match.groups?.tag === current;
	}
	return matched;
};
