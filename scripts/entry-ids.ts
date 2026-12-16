export function duplicateEntryId(seen: Map<string, string>, id: string, path: string) {
  const first = seen.get(id);
  if (first !== undefined) return `${path}: duplicate entry id "${id}" (already used by ${first})`;
  seen.set(id, path);
}
