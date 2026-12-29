import { z } from "zod";

type Env = Record<string, string | undefined>;
const settings = z.object({
  host: z.string().trim().min(1).regex(/^[a-zA-Z0-9.-]+$/),
  port: z.coerce.number().int().min(1).max(65535),
  user: z.string().trim().min(1),
  pass: z.string().min(1),
  from: z.email(),
});
export type SmtpSettings = z.infer<typeof settings>;

/** Explicit production opt-in. A demo must never deliver a message. */
export function smtpSettings(env: Env = process.env): SmtpSettings | null {
  if (env.NODE_ENV !== "production" || env.SC_LOCAL === "1" || env.SC_DEMO === "1" || env.SC_SMTP_ENABLED !== "1") return null;
  const parsed = settings.safeParse({
    host: env.SC_SMTP_HOST, port: env.SC_SMTP_PORT ?? "587",
    user: env.SC_SMTP_USER, pass: env.SC_SMTP_PASS, from: env.SC_SMTP_FROM,
  });
  if (!parsed.success) throw new Error("Check SC_SMTP_HOST, SC_SMTP_PORT, SC_SMTP_USER, SC_SMTP_PASS and SC_SMTP_FROM.");
  return parsed.data;
}
