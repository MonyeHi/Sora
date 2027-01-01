import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { handle } from "./index.mjs";
import { authFor } from "./auth.mjs";
const origin = "https://yobina.quest";
function setup() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(
    readFileSync(new URL("migrations/0001.sql", import.meta.url), "utf8"),
  );
  const env = {
    DB: {
      batch() {},
      exec() {},
      prepare(q) {
        const s = sql.prepare(q);
        return {
          bind(...args) {
            return {
              first: () => s.get(...args),
              run: () => ({ meta: s.run(...args) }),
              all: () => ({
                results: s.all(...args),
                meta: sql.prepare("select changes() as changes").get(),
              }),
            };
          },
        };
      },
    },
    LIMIT: { limit: () => ({ success: true }) },
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    CREEM_API_KEY: "fixture",
    CREEM_MODE: "test",
    CREEM_PRODUCT_ID: "prod_test",
    CREEM_WEBHOOK_SECRET: crypto.randomUUID(),
  };
  return env;
}
function request(env, op, cookie = "", data, extra = {}) {
  const body = JSON.stringify(data);
  return handle(
    new Request(origin + "/api/account/" + op, {
      method: body ? "POST" : "GET",
      headers: {
        origin,
        cookie,
        "content-type": "application/json",
        "content-length": String(body?.length ?? 0),
        ...extra,
      },
      body,
    }),
    env,
  );
}
const cookies = (res) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
async function verified(env, email = "test@example.org") {
  const auth = authFor(env, origin, { email, iat: Date.now() / 1000 });
  const res = await auth.api.verifyEmailLogin({
    headers: new Headers(),
    asResponse: true,
  });
  assert.equal(res.status, 200);
  return cookies(res);
}
test("verified email to password, recovery, revocation and deletion", async () => {
  const env = setup(),
    cookie = await verified(env);
  const req = (...args) => request(env, ...args);
  const {
    id: owner,
    email,
    verifiedUntil,
  } = await (await req("session", cookie)).json();
  assert.ok(owner && verifiedUntil > Date.now());
  const password = "reusable test fixture";
  assert.equal(
    (
      await req(
        "password",
        cookie,
        { owner, password },
        { origin: "https://evil.example" },
      )
    ).status,
    403,
  );
  assert.equal(
    (await req("password", cookie, { owner, password })).status,
    200,
  );
  assert.equal((await req("session", cookie)).status, 401);
  assert.equal(
    (await req("login", "", { email, password: password + "!" })).status,
    401,
  );
  const login = await req("login", "", { email, password });
  assert.equal(login.status, 200);
  const active = cookies(login);
  assert.equal((await req("session", active)).status, 200);
  assert.equal((await req("delete", active, { owner })).status, 403);
  assert.equal(
    (
      await req("password", await verified(env), {
        owner,
        password: password + "2",
      })
    ).status,
    200,
  );
  assert.equal((await req("session", active)).status, 401);
  assert.equal((await req("login", "", { email, password })).status, 401);
  assert.equal(
    (await req("delete", await verified(env), { owner })).status,
    200,
  );
  assert.equal(
    (await req("login", "", { email, password: password + "2" })).status,
    401,
  );
});
test("private sync, stale writes and signed billing lifecycle", async (t) => {
  const env = setup(),
    c = await verified(env),
    req = (op, data) => request(env, op, c, data);
  const { id: owner } = await (await req("session")).json();
  const state = {
    "word:123:sense:1": {
      mastery: 0,
      confidence: 0,
      encounters: 1,
      last_day: 1,
      half_life: 14,
      langScans: { en: [1] },
    },
  };
  assert.equal(
    (await req("sync", { owner, version: null, state })).status,
    200,
  );
  assert.equal(
    (await req("sync", { owner, version: null, state })).status,
    409,
  );
  assert.deepEqual((await (await req("sync", { owner })).json()).state, state);
  assert.equal(
    (await req("sync", { owner, version: null, state: { photo: "no" } }))
      .status,
    400,
  );
  assert.equal(
    (
      await request(env, "sync", await verified(env, "second@example.org"), {
        owner,
      })
    ).status,
    403,
  );
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(
      url.includes("customers?")
        ? { id: "cust", email: "test@example.org" }
        : url.includes("products?")
          ? {
              id: "prod_test",
              billing_type: "recurring",
              billing_period: "every-month",
              currency: "USD",
              price: 499,
            }
          : url.endsWith("/billing")
            ? { customer_portal_link: "https://creem.io/manage" }
            : { checkout_url: "https://test.creem.io/pay" },
    ),
  );
  assert.equal((await req("checkout", { owner })).status, 200);
  const send = (status, created_at, key = env.CREEM_WEBHOOK_SECRET) => {
    const data = {
      eventType: "subscription." + status,
      created_at,
      object: {
        status,
        id: "sub",
        customer: "cust",
        product: "prod_test",
        metadata: { referenceId: owner },
        current_period_end_date: new Date(Date.now() + 600000),
      },
    };
    return request(env, "webhook", "", data, {
      "creem-signature": createHmac("sha256", key)
        .update(JSON.stringify(data))
        .digest("hex"),
    });
  };
  assert.equal((await send("active", 1, "wrong")).status, 401);
  await send("active", 1);
  assert.equal((await (await req("session")).json()).pro, true);
  assert.equal((await req("checkout", { owner })).status, 409);
  assert.equal((await req("portal", { owner })).status, 200);
  await send("canceled", 2);
  await send("active", 1);
  assert.equal((await (await req("session")).json()).pro, false);
  assert.equal((await req("logout", {})).status, 200);
  assert.equal((await req("session")).status, 401);
});
