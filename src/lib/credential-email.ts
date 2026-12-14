import crypto from "crypto";

// Readable alphabet: no 0/O/o/1/l/I, so the password is easy to read and
// transcribe from the email.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** Random temporary password for imported participant accounts. */
export function generateTempPassword(length = 12): string {
  const limit = Math.floor(256 / ALPHABET.length) * ALPHABET.length;
  const chars: string[] = [];
  while (chars.length < length) {
    const byte = crypto.randomBytes(1)[0];
    if (byte >= limit) continue; // rejection sampling: no modulo bias
    chars.push(ALPHABET[byte % ALPHABET.length]);
  }
  return chars.join("");
}

export interface CredentialEmail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * The email each participant receives after the import: their username and
 * the temporary password, with the instruction to change it after logging in.
 */
export function renderCredentialEmail(options: {
  alias: string;
  tempPassword: string;
  siteUrl: string;
}): CredentialEmail {
  const { alias, tempPassword, siteUrl } = options;
  const safeAlias = escapeHtml(alias);
  const safeUrl = escapeHtml(siteUrl);

  const subject = "Tu cuenta del CTF SCESI-UMSS";
  const text = [
    `Usuario: ${alias}`,
    `Contraseña temporal: ${tempPassword}`,
    "",
    `Inicia sesión en ${siteUrl} y cambia tu contraseña en ${siteUrl}/profile.`,
    "El evento es el 19/12/2026. Esta contraseña es temporal: cámbiala al entrar.",
  ].join("\n");

  const html = [
    `<div style="margin:0;padding:24px;background:#0b0e14;font-family:'Segoe UI',Arial,sans-serif;">`,
    `  <div style="max-width:520px;margin:0 auto;background:#11151f;border:1px solid #232a3a;border-radius:12px;padding:28px;">`,
    `    <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#7c8aa5;">CTF SCESI-UMSS</div>`,
    `    <h1 style="margin:12px 0 4px;font-size:22px;color:#ffffff;">¡Tu cuenta está lista!</h1>`,
    `    <p style="margin:0 0 20px;font-size:14px;color:#aab4c8;">Estas son tus credenciales para el CTF del 19/12/2026:</p>`,
    `    <div style="background:#0b0e14;border:1px solid #232a3a;border-radius:8px;padding:16px;margin-bottom:20px;">`,
    `      <div style="font-size:12px;color:#7c8aa5;margin-bottom:4px;">Usuario</div>`,
    `      <div style="font-size:16px;font-family:'Courier New',monospace;color:#ffffff;margin-bottom:12px;">${safeAlias}</div>`,
    `      <div style="font-size:12px;color:#7c8aa5;margin-bottom:4px;">Contraseña temporal</div>`,
    `      <div style="font-size:18px;font-family:'Courier New',monospace;color:#4ade80;letter-spacing:1px;">${escapeHtml(tempPassword)}</div>`,
    `    </div>`,
    `    <a href="${safeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;">Entrar al CTF</a>`,
    `    <p style="margin:16px 0 0;font-size:13px;color:#aab4c8;">Al entrar, cambia tu contraseña en <a href="${safeUrl}/profile" style="color:#60a5fa;">/profile</a>: esta contraseña es temporal.</p>`,
    `    <div style="margin-top:20px;padding-top:16px;border-top:1px solid #232a3a;font-size:11px;color:#5c677d;">CTF SCESI-UMSS · UMSS</div>`,
    `  </div>`,
    `</div>`,
  ].join("\n");

  return { subject, text, html };
}
