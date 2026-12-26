/**
 * A heading in capitals whose Scripture reference keeps its own letters, parted where the reference begins:
 * «SHORT READING (1 Jn 1, 5b. 7)», and in the Latin «LECTIO BREVIS Heb 13, 7-9a», without parentheses.
 */
export function headingReference(heading: string): [title: string, reference: string] | undefined {
  const bracketed = /^([\s\S]*?)(\s*\((?:[^()]|\([^()]*\))*\))$/.exec(heading);
  if (bracketed && bracketed[1].trim() && /\d/.test(bracketed[2])) return [bracketed[1], bracketed[2]];
  const latin = /^(\p{Lu}[\p{Lu}\s]*\p{Lu})(\s+(?:[1-4I]{1,3}\s+)?\p{Lu}\p{Ll}[^\\]*\d[^\\]*)$/u.exec(heading);
  return latin ? [latin[1], latin[2]] : undefined;
}
