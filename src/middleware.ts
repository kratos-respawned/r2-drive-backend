import { createMiddleware } from "hono/factory";
import { auth } from "./auth";
import { HonoEnv } from "./types";

export const authMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", session.user);
  c.set("session", session.session);
  return next();
});

const rateLimitedAuthPaths = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
  "/api/auth/request-password-reset",
  "/api/auth/send-verification-email",
]);

export const authRateLimit = createMiddleware<HonoEnv>(async (c, next) => {
  const path = c.req.path;
  const ip = c.req.header("cf-connecting-ip");
  if (!ip || !rateLimitedAuthPaths.has(path)) return next();
  const { success } = await c.env.auth_rate_limit.limit({ key: `${ip}|${path}` });
  if (!success) {
    return c.json({ error: "Too many requests" }, 429);
  }
  return next();
});
