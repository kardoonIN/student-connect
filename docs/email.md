# Verification email

Student Connect queues signup and two-step setup codes in SQLite. A running Node server polls every five seconds and sends through an authenticated SMTP relay. A request can succeed before the relay accepts the letter. Acceptance does not guarantee inbox delivery.

## Deployment

Get the college's permission and a verified sender first. Set these in the server's private environment, never in a public variable or committed file. Use a dedicated sending account. Restart after changes.

| Setting | Value |
| --- | --- |
| SC_SMTP_ENABLED | 1 to enable delivery in production |
| SC_SMTP_HOST | Relay hostname without a URL scheme |
| SC_SMTP_PORT | 587 by default for mandatory STARTTLS, or 465 for implicit TLS |
| SC_SMTP_USER | SMTP login |
| SC_SMTP_PASS | SMTP password or provider app password from a secret store |
| SC_SMTP_FROM | A single authorized sender address |

Keep SC_LOCAL and SC_DEMO off on public servers. The normal production data, backup and secret key requirements still apply. Enabled but incomplete SMTP settings prevent server startup. Without opt-in, public verification requests fail with a configuration message. Development and local demo instances never send, even if SMTP credentials are present. Preview messages are never automatically sent after enabling SMTP.

Use a persistent server with a writable SQLite database. Before inviting users, test a signup with an authorized mailbox, check spam placement and confirm the code. Check that the council approval step is still required. Do not enable real mail in automated tests.

## Delivery and recovery

- Verification codes expire after 15 minutes. Retries use the same message ID and code, with delays of 30 seconds, two minutes and five minutes after transient failures. Permanent refusals stop immediately. Transport retries do not use additional resend allowance.
- A pending payload is encrypted using SC_SECRET_KEYS. Keep the previous key available until outstanding codes expire during rotation. The rate-limit outbox stores an empty body for SMTP deliveries.
- A worker claims a row for two minutes. If the process stops, a later poll can reclaim it. An ambiguous timeout or restart can cause duplicate delivery. A message already in flight cannot be recalled.
- Replacing or consuming a code removes its queued message. Workers discard expired, locked or mismatched records. Generic errors omit credentials and recipients. Investigate relay logs privately when delivery stops.
- To pause delivery, turn SC_SMTP_ENABLED off and restart. Still-valid queued messages can resume when enabled again. Never activate SMTP on a restored or cloned production database without reviewing outstanding mail.

## Testing

Run `npm test -- src/lib/mail.test.ts`. The integration test uses a disposable certificate and a loopback SMTP server. It requires OpenSSL with support for `req -addext`. Set OPENSSL_BIN to the executable path if it is not on PATH. The test simulates a temporary refusal, retries and uses the received code to confirm an account. No external mailbox or credentials are needed.
