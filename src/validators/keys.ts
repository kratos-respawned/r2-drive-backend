import z from "zod";

export const keyCheckValidator = z.object({
  check: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[A-Za-z0-9_-]+$/, "check must be base64url"),
});
