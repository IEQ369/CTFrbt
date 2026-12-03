// Shows or changes the event mode. Only for whoever runs the server:
//   pnpm event:mode                show the current mode
//   pnpm event:mode individual     check, show the changes and ask
//   pnpm event:mode teams
import { createInterface } from "node:readline/promises";
import { getEventMode, type EventMode } from "../src/lib/event-mode";
import {
  planSwitch,
  switchMode,
  type SwitchPlan,
} from "../src/lib/event-mode-switch";
import { prisma } from "../src/lib/prisma";

const MODES: Record<string, EventMode> = {
  teams: "TEAMS",
  individual: "INDIVIDUAL",
};

function blocked(plan: SwitchPlan): boolean {
  if (plan.blockers.length === 0) return false;
  console.error("No se puede cambiar el modo:");
  plan.blockers.forEach((blocker) => console.error(`  - ${blocker}`));
  console.error("No se cambió nada.");
  return true;
}

async function main(): Promise<number> {
  const [name, ...rest] = process.argv.slice(2);
  if (name === undefined) {
    console.log(`Modo actual: ${(await getEventMode()).toLowerCase()}`);
    return 0;
  }
  if (!Object.hasOwn(MODES, name) || rest.length > 0) {
    console.error("Uso: event-mode [individual | teams]");
    return 2;
  }
  const to = MODES[name];
  const plan = await planSwitch(to);
  if (plan.from === to) {
    console.log(`El evento ya está en modo ${name}. No se cambió nada.`);
    return 0;
  }
  if (blocked(plan)) return 1;

  const database = new URL(process.env.DATABASE_URL ?? "");
  console.log(`Base de datos: ${database.host}${database.pathname}`);
  console.log(`Cambio: ${plan.from.toLowerCase()} → ${name}`);
  plan.steps.forEach((step) => console.log(`  - ${step}`));

  if (!process.stdin.isTTY) {
    console.error(
      "Se necesita una terminal para confirmar. No se cambió nada.",
    );
    return 1;
  }
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await terminal.question(`Escribe ${name} para confirmar: `);
  terminal.close();
  if (answer.trim() !== name) {
    console.log("Cancelado. No se cambió nada.");
    return 1;
  }

  // Something may have happened while waiting for the answer.
  if (blocked(await switchMode(to))) return 1;
  console.log(`Listo: el evento está en modo ${name}.`);
  return 0;
}

main()
  .catch((error) => {
    console.error("No se pudo cambiar el modo. No se cambió nada.");
    console.error(error instanceof Error ? error.message : error);
    return 1;
  })
  .then(async (code) => {
    await prisma.$disconnect();
    process.exit(code);
  });
