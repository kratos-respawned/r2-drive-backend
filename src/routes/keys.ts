import { zValidator } from "@hono/zod-validator";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { user } from "../db/auth-schema";
import { authMiddleware } from "../middleware";
import { HonoEnv } from "../types";
import { keyCheckValidator } from "../validators/keys";

const keys = new Hono<HonoEnv>();
keys.use(authMiddleware);

keys.get("/check", async (c) => {
  const currentUser = c.get("user");
  const [row] = await db.select({ check: user.keyCheck }).from(user).where(eq(user.id, currentUser.id));
  return c.json({ check: row?.check ?? null });
});

keys.put("/check", zValidator("json", keyCheckValidator), async (c) => {
  const currentUser = c.get("user");
  const { check } = c.req.valid("json");
  const updated = await db
    .update(user)
    .set({ keyCheck: check })
    .where(and(eq(user.id, currentUser.id), isNull(user.keyCheck)))
    .returning({ check: user.keyCheck });
  if (updated.length === 0) {
    return c.json({ error: "Key check is already set" }, 409);
  }
  return c.json({ check: updated[0].check });
});

export default keys;
