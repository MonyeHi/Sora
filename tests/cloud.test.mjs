import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/yobina.mjs";
import { generateKeyPairSync, sign } from "node:crypto";

test("Access token validation and bounded DeepSeek requests", async (t) => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const issuer = "https://yobina.cloudflareaccess.com",
    base = "https://yobina.quest";
  const aud = [
    "c74fec366b3feaa8006b82825fc2117eeda25f9fa9354b014e22a6ae357f9b32",
  ];
  const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  function token(extra = {}) {
    const data =
      encode({ alg: "RS256", kid: "test" }) +
      "." +
      encode({
        iss: issuer,
        sub: "test",
        type: "app",
        email: "test@example.test",
        aud,
        exp: Date.now() / 1000 + 300,
        ...extra,
      });
    return (
      data +
      "." +
      sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")
    );
  }
  let calls = 0,
    limit = true;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (url === issuer + "/cdn-cgi/access/certs")
      return Response.json({
        keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test" }],
      });
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer fixture");
    assert.equal(JSON.parse(opts.body).model, "deepseek-flash");
    calls++;
    return Response.json({ choices: [{ message: { content: "translated" } }] });
  });
  const env = {
    DEEPSEEK_API_KEY: "fixture",
    LIMIT: { limit: async () => ({ success: limit }) },
  };
  const request = (op, jwt, body, origin = base) => {
    const headers = { "Content-Type": "application/json", Origin: origin };
    if (jwt) headers["Cf-Access-Jwt-Assertion"] = jwt;
    const data = body ? JSON.stringify(body) : undefined;
    if (data) headers["Content-Length"] = String(Buffer.byteLength(data));
    return worker.fetch(
      new Request(base + "/api/yobina/" + op, {
        headers,
        method: body ? "POST" : "GET",
        body: data,
      }),
      env,
    );
  };
  const valid = token(),
    input = { text: "ドア", lang: "en", model: "other" };
  for (const jwt of [
    null,
    valid + "a",
    token({ exp: 0 }),
    token({ aud: ["wrong"] }),
    token({ iss: "elsewhere" }),
    token({ email: null }),
  ]) {
    assert.equal((await request("translate", jwt, input)).status, 401);
  }
  assert.equal(
    (await request("translate", valid, input, "https://example.com")).status,
    403,
  );
  assert.equal(
    (await request("ocr", valid, { image: "https://example.com" })).status,
    400,
  );
  assert.equal(
    (await request("translate", valid, { ...input, text: "a".repeat(3000) }))
      .status,
    400,
  );
  assert.equal(calls, 0);
  const session = await request("session", valid);
  assert.match(session.headers.get("Cache-Control"), /no-store/);
  assert.deepEqual(await session.json(), {
    authenticated: true,
    email: "test@example.test",
    available: true,
  });
  assert.deepEqual(await (await request("translate", valid, input)).json(), {
    text: "translated",
  });
  limit = false;
  assert.equal((await request("reading", valid, input)).status, 429);
  assert.equal(calls, 1);
});
