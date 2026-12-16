// Previsualización del email de credenciales (story 2 de la tanda
// 2026-12-14_1101). Solo para el organizer:
//   pnpm email:preview <destinatario> [alias]
// Genera una password temporal aleatoria y envía el email con estilos que
// simula la entrega real de usuario + contraseña.
import nodemailer from "nodemailer";
import {
  generateTempPassword,
  renderCredentialEmail,
} from "../src/lib/credential-email";

async function main(): Promise<number> {
  const to = process.argv[2];
  const alias = process.argv[3] ?? "participante";
  if (!to) {
    console.error("Uso: email-preview <destinatario> [alias]");
    return 2;
  }

  const host = process.env.MAIL_HOST;
  const port = process.env.MAIL_PORT;
  const user = process.env.MAIL_USER;
  const pass = process.env.MAIL_PASS;
  const from = process.env.MAIL_FROM;

  if (!host || !port || !from) {
    console.error("Faltan MAIL_HOST/MAIL_PORT/MAIL_FROM en el entorno.");
    return 1;
  }

  // MAIL_USER/MAIL_PASS solo con SMTP real (Gmail); mailpit local no
  // requiere autenticación.
  const auth = user && pass ? { user, pass } : undefined;

  const siteUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const tempPassword = generateTempPassword();
  const email = renderCredentialEmail({ alias, tempPassword, siteUrl });

  const transport = nodemailer.createTransport({
    host,
    port: Number(port),
    secure: Number(port) === 465,
    auth,
  });

  await transport.verify();
  const info = await transport.sendMail({
    from,
    to,
    subject: email.subject,
    text: email.text,
    html: email.html,
  });

  console.log(`Enviado a ${to}: ${info.messageId}`);
  console.log(`Alias simulado: ${alias}`);
  console.log(`Password temporal: ${tempPassword}`);
  return 0;
}

main()
  .catch((error) => {
    console.error("No se pudo enviar el email.");
    console.error(error instanceof Error ? error.message : error);
    return 1;
  })
  .then(async (code) => {
    process.exit(code);
  });
