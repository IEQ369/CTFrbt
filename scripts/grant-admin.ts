// Makes an existing account an admin. Only for whoever runs the server, to get
// the first admin without the seed: sign up on the site, then
//   pnpm admin:grant <alias>
import { prisma } from "../src/lib/prisma";

async function main(): Promise<number> {
  const [alias, ...rest] = process.argv.slice(2);
  if (!alias || rest.length > 0) {
    console.error("Uso: grant-admin <alias>");
    return 2;
  }
  const user = await prisma.user.findUnique({ where: { alias } });
  if (!user) {
    console.error(
      `No existe la cuenta ${alias}. Regístrala primero en la página.`,
    );
    return 1;
  }
  if (user.isAdmin) {
    console.log(`${alias} ya es admin. No se cambió nada.`);
    return 0;
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { isAdmin: true },
  });
  console.log(
    `Listo: ${alias} es admin. Debe cerrar sesión y volver a entrar.`,
  );
  return 0;
}

main()
  .catch((error) => {
    console.error("No se pudo dar el permiso.");
    console.error(error instanceof Error ? error.message : error);
    return 1;
  })
  .then(async (code) => {
    await prisma.$disconnect();
    process.exit(code);
  });
