import { json } from "./yobina.mjs";
export const configured = (e) =>
  !!(
    e.CREEM_API_KEY &&
    e.CREEM_PRODUCT_ID &&
    e.CREEM_WEBHOOK_SECRET &&
    ["test", "live"].includes(e.CREEM_MODE)
  );
export const membership = (env, id) =>
  env.DB.prepare("SELECT * FROM billing WHERE userId=?").bind(id).first();
export const pro = (b) =>
  !!b &&
  ["active", "scheduled_cancel", "trialing"].includes(b.status) &&
  b.until > Date.now();
export const ongoing = (b) =>
  !!b?.subscription && !["canceled", "expired"].includes(b.status);
async function api(env, path, body) {
  const res = await fetch(
    (env.CREEM_MODE === "live"
      ? "https://api.creem.io"
      : "https://test-api.creem.io") +
      "/v1/" +
      path,
    {
      method: body ? "POST" : "GET",
      headers: {
        "x-api-key": env.CREEM_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!res.ok) throw Error();
  return res.json();
}
function link(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || !/(^|\.)creem\.io$/.test(url.hostname))
    throw Error();
  return json({ url: url.href });
}
export async function billing(env, user, op, origin) {
  if (!configured(env)) return json({}, 503);
  const row = await membership(env, user.id);
  if (op === "portal") {
    if (!row?.customer) return json({}, 409);
    const r = await api(env, "customers/billing", {
      customer_id: row.customer,
    });
    return link(r.customer_portal_link);
  }
  if (ongoing(row)) return json({}, 409);
  const product = await api(
    env,
    "products?product_id=" + encodeURIComponent(env.CREEM_PRODUCT_ID),
  );
  if (
    product.id !== env.CREEM_PRODUCT_ID ||
    product.billing_type !== "recurring" ||
    product.billing_period !== "every-month" ||
    product.currency !== "USD" ||
    product.price !== 499
  )
    return json({}, 503);
  const now = Date.now();
  if (row?.checkout && row.checkoutAt > now - 1800000)
    return link(row.checkout);
  const lock = await env.DB.prepare(
    "INSERT INTO billing(userId,checkoutAt) VALUES(?,?) ON CONFLICT(userId) DO UPDATE SET checkout=NULL,checkoutAt=excluded.checkoutAt WHERE (checkoutAt IS NULL OR checkoutAt<? OR (checkout IS NULL AND checkoutAt<?)) AND (subscription IS NULL OR status IN ('canceled','expired'))",
  )
    .bind(user.id, now, now - 1800000, now - 30000)
    .run();
  if (!lock.meta.changes) return json({}, 409);
  const result = await api(env, "checkouts", {
    product_id: product.id,
    request_id: crypto.randomUUID(),
    customer: row?.customer ? { id: row.customer } : { email: user.email },
    metadata: { referenceId: user.id },
    success_url: origin + "/#account",
  });
  const response = link(result.checkout_url);
  await env.DB.prepare(
    "UPDATE billing SET checkout=? WHERE userId=? AND checkoutAt=?",
  )
    .bind(result.checkout_url, user.id, now)
    .run();
  return response;
}
const id = (obj) => (typeof obj === "string" ? obj : obj?.id);
export async function webhook(req, env) {
  if (!configured(env)) return json({}, 503);
  const sig = req.headers.get("creem-signature");
  if (!/^[a-f0-9]{64}$/i.test(sig ?? "")) return json({}, 401);
  const raw = await req.arrayBuffer(),
    key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.CREEM_WEBHOOK_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(sig.match(/../g), (x) => parseInt(x, 16)),
      raw,
    ))
  )
    return json({}, 401);
  const {
    object: o,
    eventType,
    created_at: stamp,
  } = JSON.parse(new TextDecoder().decode(raw));
  const s =
    eventType === "checkout.completed"
      ? o.subscription
      : eventType.startsWith("subscription.")
        ? o
        : null;
  if (!s || id(s.product ?? o.product) !== env.CREEM_PRODUCT_ID)
    return json({});
  const ref = s.metadata?.referenceId ?? o.metadata?.referenceId;
  const customer = id(s.customer ?? o.customer);
  if (
    !customer ||
    !s.id ||
    !Number.isSafeInteger(stamp) ||
    typeof s.status !== "string"
  )
    return json({}, 400);
  const row = ref
    ? await membership(env, ref)
    : await env.DB.prepare("SELECT * FROM billing WHERE subscription=?")
        .bind(s.id)
        .first();
  if (
    !row ||
    (row.customer && row.customer !== customer) ||
    (row.subscription !== s.id && ongoing(row))
  )
    return json({});
  // Checkout email may be edited. A portal grants access to the customer's
  // other purchases, so require a verified match before binding that identity.
  if (!row.customer) {
    const profile = await api(
      env,
      "customers?customer_id=" + encodeURIComponent(customer),
    );
    const owner = await env.DB.prepare("SELECT email FROM user WHERE id=?")
      .bind(row.userId)
      .first();
    if (
      !owner ||
      profile.id !== customer ||
      profile.email?.toLowerCase() !== owner.email
    )
      return json({}, 409);
  }
  const until = Date.parse(s.current_period_end_date) || 0;
  await env.DB.prepare(
    "UPDATE billing SET customer=?,subscription=?,status=?,until=?,stamp=?,checkout=NULL,checkoutAt=NULL WHERE userId=? AND (stamp IS NULL OR stamp<?) AND (customer IS NULL OR customer=?) AND (subscription IS NULL OR subscription=? OR status IN ('canceled','expired'))",
  )
    .bind(
      customer,
      s.id,
      s.status,
      until,
      stamp,
      row.userId,
      stamp,
      customer,
      s.id,
    )
    .run();
  return json({ ok: true });
}
