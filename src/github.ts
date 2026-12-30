// Read only. Pin all reads to a single commit, even during a concurrent Yomu sync.
export async function pullArchive(
  repo: string,
  token: string,
  request = fetch,
) {
  if (
    !/^[\w-]+\/[\w.-]+$/.test(repo) ||
    repo.endsWith("/.") ||
    repo.endsWith("/..") ||
    !token
  )
    throw Error("Enter owner/repository and a read-only token");
  const base = "https://api.github.com/repos/" + repo;
  async function read(path: string, raw = false) {
    const res = await request(base + path, {
      headers: {
        Authorization: "Bearer " + token,
        Accept: raw
          ? "application/vnd.github.raw+json"
          : "application/vnd.github+json",
      },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok)
      throw Error(
        "GitHub " + res.status + " · Check repository and Contents read access",
      );
    return res.text();
  }
  const head = JSON.parse(await read("/commits/HEAD")).sha;
  if (!/^[0-9a-f]{40}$/.test(head)) throw Error("Invalid revision");
  const file = (p: string) => read("/contents/" + p + "?ref=" + head, true);
  const index = JSON.parse(await file("archive/v1/index.json"));
  if (
    index.format !== "yomu-archive" ||
    index.version !== 1 ||
    !Array.isArray(index.parts)
  )
    throw Error("Expected a Yomu v1 archive");
  const parts = [
    ...new Set<string>(
      index.parts.filter(
        (p: unknown) =>
          typeof p === "string" &&
          /^archive\/v1\/learning\/[0-9a-f]\.jsonl$/.test(p),
      ),
    ),
  ];
  const rows = [];
  for (let i = 0; i < parts.length; i += 3) {
    const files = await Promise.all(parts.slice(i, i + 3).map(file));
    for (const text of files)
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const row = JSON.parse(line);
        if (row.kind !== "learning" || !row.clock || !row.data)
          throw Error("Invalid learning record");
        if (
          Object.values(row.clock).some(
            (v) => typeof v === "string" && v > (row.deleted || ""),
          )
        )
          rows.push({ ...row, deleted: "" });
      }
  }
  return { format: "yomu-update", version: 1, rows };
}
