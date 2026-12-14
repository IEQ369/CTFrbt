// Prueba de las credenciales SMTP del .env. Solo para el organizer:
//   node --env-file=.env --import tsx scripts/email-test.ts <destinatario>
// Ejemplo de prueba: ... scripts/email-test.ts tu-correo@example.com
import nodemailer from "nodemailer";

async function main(): Promise<number> {
  const to = process.argv[2];
  if (!to) {
    console.error("Uso: email-test <destinatario>");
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

  const transport = nodemailer.createTransport({
    host,
    port: Number(port),
    secure: Number(port) === 465,
    auth,
  });

  await transport.verify();
  console.log(`SMTP verificado: ${host}:${port}`);

  const info = await transport.sendMail({
    from,
    to,
    subject: "Prueba de envío — CTF",
    text: "Si recibes este correo, las credenciales SMTP funcionan.",
  });
  console.log(`Enviado a ${to}: ${info.messageId}`);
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
