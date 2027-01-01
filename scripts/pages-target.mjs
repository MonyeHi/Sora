// Resolve the site without printing credentials or unrelated account projects.
import { appendFileSync } from "node:fs";
const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, GITHUB_OUTPUT } =
  process.env;
const configured = process.env.CLOUDFLARE_PAGES_PROJECT?.trim();
if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN || !GITHUB_OUTPUT)
  throw Error("Missing Cloudflare Pages configuration");
const base =
  "https://api.cloudflare.com/client/v4/accounts/" +
  encodeURIComponent(CLOUDFLARE_ACCOUNT_ID) +
  "/pages/projects";
async function request(path) {
  const response = await fetch(base + path, {
    headers: { Authorization: "Bearer " + CLOUDFLARE_API_TOKEN },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok || !data.success)
    throw Error(
      "Cloudflare Pages lookup failed (" +
        (data.errors?.[0]?.code ?? response.status) +
        "). Check the account and Pages permissions.",
    );
  return data;
}
let name;
if (configured) {
  name = (await request("/" + encodeURIComponent(configured))).result.name;
} else {
  // Prefer the exact domain. The existing deployment name is the only fallback.
  for (let page = 1; ; page++) {
    const data = await request("?page=" + page + "&per_page=50");
    const site = data.result.find((project) =>
      project.domains?.includes("yobina.quest"),
    );
    if (site) {
      name = site.name;
      break;
    }
    if (data.result.some((project) => project.name === "yobina"))
      name = "yobina";
    if (!data.result.length || page >= (data.result_info?.total_pages ?? 1))
      break;
  }
}
if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name))
  throw Error(
    "No Pages project matches yobina.quest or yobina. Set the CLOUDFLARE_PAGES_PROJECT repository variable to the exact Pages project name and verify the account.",
  );
appendFileSync(GITHUB_OUTPUT, "project=" + name + "\n");
