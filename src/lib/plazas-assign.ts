// Relative imports: scripts/plazas-assign.ts runs this file outside Next.
import { prisma, type Prisma } from "./prisma";
import { lockEventMode } from "./event-mode";

type Tx = Prisma.TransactionClient;

/** What an assignment does. A seat, once given, is never given again. */
export interface AssignPlan {
  /** Reasons that forbid it. There is no way to force it. */
  blockers: string[];
  /** Participants that get a seat now. */
  newSeats: number;
  /** Free seats left afterwards. */
  freeLeft: number;
  /** Flags copied to participants who already had a seat (challenges imported later). */
  addedFlags: number;
}

interface Work {
  plan: AssignPlan;
  seats: { teamId: string; plaza: number }[];
  flags: { teamId: string; challengeId: string; flag: string }[];
}

async function inspect(tx: Tx): Promise<Work> {
  const blockers: string[] = [];
  if ((await lockEventMode(tx)) !== "INDIVIDUAL") {
    blockers.push(
      "El evento no está en modo individual: actívalo con pnpm event:mode individual",
    );
  }

  const waiting = await tx.team.findMany({
    where: { plaza: null, members: { some: { isAdmin: false } } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  const free = await tx.plaza.findMany({
    where: { assignedAt: null },
    orderBy: { number: "asc" },
    select: {
      number: true,
      flags: { select: { challengeId: true, flag: true } },
    },
  });
  if (waiting.length > free.length) {
    blockers.push(
      `Faltan ${waiting.length - free.length} plazas: hay ${waiting.length} participantes sin plaza y ${free.length} libres. Genera e importa más.`,
    );
  }

  const seats = waiting
    .slice(0, free.length)
    .map((team, i) => ({
      teamId: team.id,
      plaza: free[i].number,
      flags: free[i].flags,
    }));
  const assigned = await tx.plaza.findMany({
    where: { teamId: { not: null } },
    select: {
      teamId: true,
      flags: { select: { challengeId: true, flag: true } },
    },
  });
  const wanted = [
    ...seats.flatMap((s) => s.flags.map((f) => ({ teamId: s.teamId, ...f }))),
    ...assigned.flatMap((a) =>
      a.flags.map((f) => ({ teamId: a.teamId!, ...f })),
    ),
  ];

  const existing = new Map(
    (
      await tx.teamFlag.findMany({
        where: { teamId: { in: [...new Set(wanted.map((w) => w.teamId))] } },
        select: { teamId: true, challengeId: true, flag: true },
      })
    ).map((row) => [`${row.teamId}/${row.challengeId}`, row.flag]),
  );
  const flags: Work["flags"] = [];
  let conflicts = 0;
  for (const want of wanted) {
    const current = existing.get(`${want.teamId}/${want.challengeId}`);
    if (current === undefined) flags.push(want);
    else if (current !== want.flag) conflicts += 1;
  }
  if (conflicts > 0) {
    blockers.push(
      `${conflicts} flags de participantes ya existen con otro valor (¿se emitieron antes de asignar?). Revísalo antes de asignar.`,
    );
  }

  const newSeatTeams = new Set(seats.map((s) => s.teamId));
  return {
    plan: {
      blockers,
      newSeats: seats.length,
      freeLeft: free.length - seats.length,
      addedFlags: flags.filter((f) => !newSeatTeams.has(f.teamId)).length,
    },
    seats: seats.map(({ teamId, plaza }) => ({ teamId, plaza })),
    flags,
  };
}

/** What {@link applyAssign} would do, without changing anything. */
export async function planAssign(): Promise<AssignPlan> {
  return prisma.$transaction(async (tx) => (await inspect(tx)).plan);
}

/**
 * Gives a free seat to every participant without one and copies the seat's
 * flags to `TeamFlag`, where submissions are checked. Also copies the flags
 * of challenges imported after a participant got a seat. All or nothing.
 *
 * @returns The plan that was applied, or one with blockers if nothing was.
 */
export async function applyAssign(): Promise<AssignPlan> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('plazas-import'))`;
      const work = await inspect(tx);
      if (work.plan.blockers.length > 0) return work.plan;
      const now = new Date();
      for (const seat of work.seats) {
        await tx.plaza.update({
          where: { number: seat.plaza },
          data: { teamId: seat.teamId, assignedAt: now },
        });
      }
      await tx.teamFlag.createMany({ data: work.flags });
      return work.plan;
    },
    { maxWait: 30_000, timeout: 120_000 },
  );
}
