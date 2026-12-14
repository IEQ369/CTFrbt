import nodemailer, { type Transporter } from "nodemailer";
import { renderCredentialEmail } from "./credential-email";

export interface MailSettings {
  host: string;
  port: number;
  from: string;
  user?: string;
  pass?: string;
}

/** The SMTP configuration from the environment, or null when incomplete. */
export function mailSettings(): MailSettings | null {
  const host = process.env.MAIL_HOST;
  const port = process.env.MAIL_PORT;
  const from = process.env.MAIL_FROM;
  if (!host || !port || !from) return null;
  const user = process.env.MAIL_USER;
  const pass = process.env.MAIL_PASS;
  return {
    host,
    port: Number(port),
    from,
    ...(user && pass ? { user, pass } : {}),
  };
}

/** The transporter for {@link mailSettings}; port 465 means implicit TLS. */
export function createMailTransport(settings: MailSettings): Transporter {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.port === 465,
    // Bound every SMTP phase: an unreachable server must not stall the
    // import response for minutes.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
    ...(settings.user && settings.pass
      ? { auth: { user: settings.user, pass: settings.pass } }
      : {}),
  });
}

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * Sends one credential email, retrying once so a transient network failure
 * does not leave the participant without their password.
 */
export async function sendCredentialEmail(
  transport: Transporter,
  from: string,
  to: string,
  alias: string,
  tempPassword: string,
): Promise<SendResult> {
  const email = renderCredentialEmail({
    alias,
    tempPassword,
    siteUrl: process.env.NEXTAUTH_URL ?? "http://localhost:3000",
  });

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await transport.sendMail({
        from,
        to,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      return { ok: true };
    } catch (error) {
      lastError = error;
    }
  }
  return {
    ok: false,
    error: lastError instanceof Error ? lastError.message : String(lastError),
  };
}
