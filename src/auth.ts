import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { customSession } from "better-auth/plugins";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { user } from "./db/auth-schema";
import { DEFAULT_STORAGE_ALLOCATED_KB } from "./lib/constants";
import { sendEmail } from "./lib/mail";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite" }),
  baseURL: env.BETTER_AUTH_URL,
  // BETTER_AUTH_URL (the API's own origin) is implicitly trusted; native clients
  // send it as their Origin. Never drop it by overriding trustedOrigins fully.
  trustedOrigins: [env.ORIGIN_URL],
  secret: env.BETTER_AUTH_SECRET,

  user: {
    // input: false — clients can never set their own quota at sign-up
    additionalFields: {
      storageAllocated: { type: "number", defaultValue: DEFAULT_STORAGE_ALLOCATED_KB, input: false },
      storageUsed: { type: "number", defaultValue: 0, input: false },
    },
  },

  secondaryStorage: {
    get: async (key: string) => {
      return await env.kv_r2_drive.get(key);
    },
    set: async (key: string, value: string, ttl?: number) => {
      // KV rejects an expirationTtl under 60 seconds
      await env.kv_r2_drive.put(key, value, ttl ? { expirationTtl: Math.max(60, ttl) } : undefined);
    },
    delete: async (key: string) => {
      await env.kv_r2_drive.delete(key);
    },
  },
  rateLimit: { enabled: false },
  advanced: {
    // the default, x-forwarded-for, starts with a value the client chooses
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: env.ALLOW_SIGNUP !== "true",
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your password",
        text: `Click the link to reset your password: ${url}`,
      });
    },
    onPasswordReset: async ({ user }) => {
      await sendEmail({
        to: user.email,
        subject: "Password reset successful",
        text: "Your password has been reset successfully",
      });
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Verify your email address",
        text: `Click the link to verify your email: ${url}`,
      });
    },
    autoSignInAfterVerification: true,
  },
  plugins: [
    customSession(async (sessionObj) => {
      const [userData] = await db.select().from(user).where(eq(user.id, sessionObj.session.userId));
      return {
        user: {
          ...sessionObj.user,
          storageAllocated: userData.storageAllocated,
          storageUsed: userData.storageUsed,
        },
        session: sessionObj.session,
      };
    }),
  ]
});
