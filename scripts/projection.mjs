// Only the fields needed by offline study and inference may leave the build.
export function projection(rows) {
  const ids = new Set(rows.map((r) => r.uid));
  return rows.map(
    ({
      uid,
      name,
      reading,
      meaning,
      english,
      englishRank,
      level,
      kind,
      threshold,
      margin,
      temporal,
      utility,
      phrase,
      affix,
      links,
    }) => ({
      uid,
      name,
      reading,
      meaning,
      english,
      englishRank,
      level,
      kind,
      threshold,
      margin,
      temporal,
      utility,
      phrase,
      affix: affix.filter((id) => ids.has(id)),
      links: links
        .slice(0, 5)
        .map(({ name, uid }) => ({ name, uid: ids.has(uid) ? uid : "" })),
    }),
  );
}
