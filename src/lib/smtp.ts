import { createTransport } from "nodemailer";
import type { DB } from "./db";
import { deliverNext, type Deliver } from "./mail";
import type { SmtpSettings } from "./smtp-settings";

export function smtpDelivery({ host, port, user, pass, from }: SmtpSettings, ca?: string): Deliver {
  const transport = createTransport({
    host, port, secure: port === 465, requireTLS: true,
    auth: { user, pass }, tls: { rejectUnauthorized: true, ca },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return async ({ id, to, subject, text }) => {
    await transport.sendMail({ from, to, subject, text, messageId: `<${id}@${from.split("@")[1]}>` });
  };
}

export function startDelivery(db: DB, settings: SmtpSettings) {
  const deliver = smtpDelivery(settings);
  let busy = false;
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      for (let i = 0; i < 20; i++) if (!await deliverNext(db, deliver)) break;
    } catch {
      console.error("Verification email worker failed. Check the database and server settings.");
    } finally {
      busy = false;
    }
  }
  void poll();
  return setInterval(poll, 5000).unref();
}
