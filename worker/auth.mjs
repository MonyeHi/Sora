import { betterAuth } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";

// Only invoked with the verified Access assertion from the protected login route.
// No Better Auth HTTP router is mounted. Expose individual operations explicitly.
export function authFor(env, origin, claims) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: origin,
    basePath: "/api/account",
    trustedOrigins: [origin],
    logger: { disabled: true },
    advanced: {
      useSecureCookies: true,
      cookiePrefix: "yobina",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: { expiresIn: 7 * 86400, disableSessionRefresh: true },
    plugins: [
      {
        id: "access-bridge",
        endpoints: {
          verifyEmailLogin: createAuthEndpoint.serverOnly(
            { method: "POST" },
            async (ctx) => {
              const email = claims.email.trim().toLowerCase();
              const db = ctx.context.internalAdapter;
              const prior = await db.findUserByEmail(email);
              const user =
                prior?.user ??
                (await db.createUser({
                  email,
                  emailVerified: true,
                  name: "Learner",
                }));
              if (!user.emailVerified) throw Error();
              const session = await db.createSession(user.id);
              const issued = Number(claims.auth_time ?? claims.iat) * 1000;
              if (issued <= Date.now() + 30000 && issued > Date.now() - 600000)
                await env.DB.prepare("INSERT INTO proof VALUES (?,?)")
                  .bind(session.id, issued + 600000)
                  .run();
              await setSessionCookie(ctx, { user, session });
              return ctx.json({ ok: true });
            },
          ),
        },
      },
    ],
  });
}
