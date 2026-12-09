// Relative imports: scripts/event-mode.ts runs this file outside Next.
import { prisma, type Prisma } from "./prisma";
import type { EventMode } from "./event-mode";
import { createUnit } from "./participants";

export interface SwitchPlan {
  from: EventMode;
  to: EventMode;
  /** Reasons that forbid the change. There is no way to force it. */
  blockers: string[];
  /** What the change does, for the operator to read before confirming. */
  steps: string[];
}

type Tx = Prisma.TransactionClient;

async function inspect(tx: Tx, to: EventMode) {
  const settings = await tx.eventSettings.findUnique({ where: { id: 1 } });
  const from: EventMode =
    settings?.mode === "INDIVIDUAL" ? "INDIVIDUAL" : "TEAMS";
  const blockers: string[] = [];
  const steps: string[] = [];

  const config = await tx.gameConfig.findFirst({
    orderBy: { createdAt: "desc" },
  });
  if (config?.isActive && config.startTime <= new Date()) {
    blockers.push(
      "El evento ya empezó o terminó: fija una fecha de inicio futura o usa una base limpia",
    );
  }

  const activity: [string, number][] = [
    ["envíos", await tx.submission.count()],
    ["puntuaciones", await tx.score.count()],
    ["pistas compradas", await tx.teamHint.count()],
    ["instancias de retos", await tx.challengeInstance.count()],
    ["movimientos de puntos", await tx.teamPointHistory.count()],
    [
      "registros de equipo",
      await tx.activityLog.count({ where: { teamId: { not: null } } }),
    ],
    [
      "equipos con puntos",
      await tx.team.count({ where: { score: { not: 0 } } }),
    ],
  ];
  for (const [name, count] of activity) {
    if (count > 0) blockers.push(`Hay actividad guardada: ${count} ${name}`);
  }

  const teams = await tx.team.findMany({
    include: { members: { select: { id: true, alias: true, isAdmin: true } } },
    orderBy: { name: "asc" },
  });
  const alone = teams.filter((team) => team.members.length === 1);
  const pending = await tx.user.findMany({
    where: { isAdmin: false, teamId: null },
    select: { id: true, alias: true },
    orderBy: { alias: "asc" },
  });
  const ofAdmins = alone.filter((team) => team.members[0].isAdmin);
  const renames = alone.filter(
    (team) => !team.members[0].isAdmin && team.name !== team.members[0].alias,
  );

  if (to === "INDIVIDUAL") {
    for (const team of teams.filter((team) => team.members.length > 1)) {
      blockers.push(
        `El equipo "${team.name}" tiene ${team.members.length} personas: ${team.members
          .map((member) => `@${member.alias}`)
          .join(", ")}`,
      );
    }
    const owner = new Map(teams.map((team) => [team.name, team.id]));
    const named = [
      ...pending.map((user) => ({ alias: user.alias, teamId: "" })),
      ...renames.map((team) => ({
        alias: team.members[0].alias,
        teamId: team.id,
      })),
    ];
    for (const { alias, teamId } of named) {
      const taken = owner.get(alias);
      if (taken && taken !== teamId && !ofAdmins.some((t) => t.id === taken)) {
        blockers.push(`El alias @${alias} es el nombre de otro equipo`);
      }
    }
    steps.push(`Crear la unidad de ${pending.length} participantes sin equipo`);
    steps.push(`Cambiar el nombre de ${renames.length} equipos por el alias`);
    steps.push(`Quitar el equipo a ${ofAdmins.length} administradores`);
  } else {
    steps.push(`Eliminar ${alone.length} unidades individuales sin actividad`);
    steps.push("Cada participante tendrá que crear un equipo o unirse a uno");
  }

  const plan: SwitchPlan = { from, to, blockers, steps };
  return { plan, alone, pending, renames, ofAdmins };
}

/** Read-only: what would happen. */
export async function planSwitch(to: EventMode): Promise<SwitchPlan> {
  return prisma.$transaction(async (tx) => (await inspect(tx, to)).plan);
}

async function removeTeams(tx: Tx, ids: string[]) {
  await tx.user.updateMany({
    where: { teamId: { in: ids } },
    data: { teamId: null, isTeamLeader: false },
  });
  await tx.team.deleteMany({ where: { id: { in: ids } } });
}

/** Checks everything again with writers stopped, then changes all or nothing. */
export async function switchMode(to: EventMode): Promise<SwitchPlan> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '10s'`;
      await tx.$queryRaw`SELECT 1 FROM "EventSettings" WHERE "id" = 1 FOR UPDATE`;
      await tx.$executeRaw`
        LOCK TABLE "User", "Team", "Submission", "Score", "TeamHint",
          "ChallengeInstance", "TeamPointHistory", "ActivityLog", "GameConfig"
        IN SHARE ROW EXCLUSIVE MODE`;

      const { plan, alone, pending, renames, ofAdmins } = await inspect(tx, to);
      if (plan.from === to || plan.blockers.length > 0) return plan;

      if (to === "INDIVIDUAL") {
        await removeTeams(
          tx,
          ofAdmins.map((team) => team.id),
        );
        for (const team of alone.filter((team) => !ofAdmins.includes(team))) {
          const [member] = team.members;
          await tx.user.update({
            where: { id: member.id },
            data: { isTeamLeader: true },
          });
          if (renames.includes(team)) {
            await tx.team.update({
              where: { id: team.id },
              data: { name: member.alias },
            });
          }
        }
        for (const user of pending) await createUnit(tx, user);
      } else {
        await removeTeams(
          tx,
          alone.map((team) => team.id),
        );
      }

      await tx.eventSettings.upsert({
        where: { id: 1 },
        create: { id: 1, mode: to },
        update: { mode: to },
      });
      await tx.activityLog.create({
        data: {
          type: "EVENT_MODE_CHANGED",
          description: `server command: ${plan.from} to ${to}`,
        },
      });
      return plan;
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}
