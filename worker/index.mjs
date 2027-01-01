import legacy, { hosts, json, identity, provider } from "./yobina.mjs";
import { authFor } from "./auth.mjs";
import {
  billing,
  configured,
  membership,
  ongoing,
  pro,
  webhook,
} from "./billing.mjs";
import { history } from "./history.mjs";
function response(res, redirect = false) {
  if (!res.ok) return json({}, 401);
  const out = redirect
    ? new Response(null, {
        status: 303,
        headers: { Location: "/#account", "Cache-Control": "no-store" },
      })
    : json({ ok: true });
  for (const cookie of res.headers.getSetCookie())
    out.headers.append("Set-Cookie", cookie);
  return out;
}
export async function handle(req, env) {
  const { origin, protocol, host, pathname } = new URL(req.url);
  if (protocol !== "https:" || !hosts.has(host)) return json({}, 404);
  const headers = req.headers;
  if (pathname === "/api/yobina/login" && req.method === "GET") {
    const claims = await identity(req).catch(() => null);
    if (!claims) return json({}, 401);
    const auth = authFor(env, origin, claims);
    return response(
      await auth.api.verifyEmailLogin({ headers, asResponse: true }),
      true,
    );
  }
  if (!pathname.startsWith("/api/account/")) return legacy.fetch(req, env);
  const op = pathname.slice("/api/account/".length);
  const size = Number(headers.get("content-length"));
  if (req.method === "POST") {
    if (
      !size ||
      size >
        (op === "ocr"
          ? 1800000
          : op === "sync"
            ? 1500000
            : op === "webhook"
              ? 131072
              : 8192)
    )
      return json({}, 413);
    if (op === "webhook") return webhook(req, env);
    if (
      headers.get("origin") !== origin ||
      headers.get("content-type") !== "application/json"
    )
      return json({}, 403);
  } else if (req.method !== "GET" || op !== "session") return json({}, 405);
  const auth = authFor(env, origin);
  if (op === "login") {
    const data = await req.json();
    if (
      typeof data?.email !== "string" ||
      typeof data.password !== "string" ||
      data.password.length > 128
    )
      return json({}, 400);
    const email = data.email.trim().toLowerCase();
    for (const key of [
      "ip:" + headers.get("cf-connecting-ip"),
      "email:" + email,
    ])
      if (!(await env.LIMIT.limit({ key })).success) return json({}, 429);
    return response(
      await auth.api.signInEmail({
        headers,
        body: { email, password: data.password },
        asResponse: true,
      }),
    );
  }
  const current = await auth.api.getSession({ headers });
  if (!current?.user.emailVerified) return json({}, 401);
  const { user, session } = current;
  if (["translate", "ocr", "reading"].includes(op))
    return provider(req, env, op, { sub: user.id });
  if (op === "logout")
    return response(await auth.api.signOut({ headers, asResponse: true }));
  const body = op === "session" ? {} : await req.json();
  if (op !== "session" && body?.owner !== user.id) return json({}, 403);
  if (op === "sync") return history(env, user, body);
  if (op === "checkout" || op === "portal")
    return billing(env, user, op, origin);
  const db = (await auth.$context).internalAdapter;
  if (op === "revoke") {
    await db.deleteUserSessions(user.id);
    return json({ ok: true });
  }
  const proof = await env.DB.prepare(
    "SELECT expires FROM proof WHERE sessionId=? AND expires>?",
  )
    .bind(session.id, Date.now())
    .first();
  const b = await membership(env, user.id);
  if (op === "session")
    return json({
      authenticated: true,
      email: user.email,
      id: user.id,
      available: !!env.DEEPSEEK_API_KEY,
      verifiedUntil: proof?.expires ?? 0,
      hasPassword: !!(await db.findCredentialAccount(user.id)),
      billing: configured(env),
      test: env.CREEM_MODE === "test",
      pro: pro(b),
      status: b?.status,
      until: b?.until,
      portal: !!b?.customer,
      ongoing: ongoing(b),
    });
  if (!["password", "delete"].includes(op)) return json({}, 404);
  if (op === "delete" && (ongoing(b) || b?.checkoutAt > Date.now() - 1800000))
    return json({}, 409);
  if (
    op === "password" &&
    (typeof body.password !== "string" ||
      body.password.length < 12 ||
      body.password.length > 128)
  )
    return json({}, 400);
  if (
    !proof ||
    !(
      await env.DB.prepare("DELETE FROM proof WHERE sessionId=? AND expires>?")
        .bind(session.id, Date.now())
        .run()
    ).meta.changes
  )
    return json({}, 403);
  if (op === "delete") {
    await db.deleteUser(user.id);
  } else {
    const hash = await (await auth.$context).password.hash(body.password);
    if (await db.findCredentialAccount(user.id))
      await db.updatePassword(user.id, hash);
    else
      await db.linkAccount({
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: hash,
      });
    await db.deleteUserSessions(user.id);
  }
  return json({ ok: true });
}
export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (e) {
      return json({}, e instanceof SyntaxError ? 400 : 503);
    }
  },
};
