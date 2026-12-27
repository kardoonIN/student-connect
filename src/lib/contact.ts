import { COLLEGE } from "../college/college";

// Checked in the browser for a quick answer, and again on the server.
export const COLLEGE_MAIL = `@${COLLEGE.mail}`;

/** What is wrong with this address for signing up, or "". Students need the college's own address, with nothing before or after its domain. */
export function mailProblem(raw: string, alumni: boolean): string {
  const mail = raw.trim().toLowerCase();
  if (alumni) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) ? "" : "Enter a valid email address.";
  // A part after "+" goes to the same mailbox, so it would allow many accounts for one person.
  return mail.endsWith(COLLEGE_MAIL) && /^[a-z0-9]+([._-]+[a-z0-9]+)*$/.test(mail.slice(0, -COLLEGE_MAIL.length)) ? "" : `Use your college mail. It ends in ${COLLEGE_MAIL}, with nothing added.`;
}

/** The number as "+919876543210", or null. Alumni may have a number from another country, written with its + code. */
export function phoneOf(raw: string, alumni: boolean): string | null {
  const typed = raw.replace(/[\s().-]/g, "");
  const indian = /^(?:\+91|0091|91|0)?([6-9]\d{9})$/.exec(typed);
  return indian ? "+91" + indian[1] : alumni && /^\+(?!91)[1-9]\d{7,14}$/.test(typed) ? typed : null;
}
export const PHONE_HELP = "Enter a 10-digit Indian mobile number. It starts with 6, 7, 8 or 9.";
