// Gives a seat to every participant without one. Only for whoever runs the
// server, after the sign-ups close (and again for late sign-ups):
//   pnpm plazas:assign            show what it does
//   pnpm plazas:assign --apply    assign
// It never prints a flag.
import {
  applyAssign,
  planAssign,
  type AssignPlan,
} from "../src/lib/plazas-assign";
import { prisma } from "../src/lib/prisma";

function blocked(plan: AssignPlan): boolean {
  if (plan.blockers.length === 0) return false;
  console.error("No se puede asignar:");
  plan.blockers.forEach((blocker) => console.error(`  - ${blocker}`));
  console.error("No se cambió nada.");
  return true;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  if (args.length > (apply ? 1 : 0)) {
    console.error("Uso: plazas-assign [--apply]");
    return 2;
  }

  const database = new URL(process.env.DATABASE_URL ?? "");
  console.log(`Base de datos: ${database.host}${database.pathname}`);

  const plan = await planAssign();
  if (blocked(plan)) return 1;
  console.log(`  - Participantes que reciben plaza: ${plan.newSeats}`);
  console.log(`  - Flags de retos importados después: ${plan.addedFlags}`);
  console.log(`  - Plazas libres que quedan: ${plan.freeLeft}`);
  if (plan.newSeats + plan.addedFlags === 0) {
    console.log("Todos tienen su plaza. No se cambió nada.");
    return 0;
  }
  if (!apply) {
    console.log("No se cambió nada. Para asignar, repite con --apply.");
    return 0;
  }

  // Someone may have signed up since the plan: it is checked again inside.
  const done = await applyAssign();
  if (blocked(done)) return 1;
  console.log(`Listo: ${done.newSeats} plazas asignadas.`);
  return 0;
}

main()
  .catch((error) => {
    console.error("No se pudo asignar. No se cambió nada.");
    console.error(error instanceof Error ? error.message : error);
    return 1;
  })
  .then(async (code) => {
    await prisma.$disconnect();
    process.exit(code);
  });
