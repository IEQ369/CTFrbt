// Relative imports: scripts/event-mode.ts runs this file outside Next.
import crypto from "crypto";
import { Prisma, prisma } from "./prisma";
import type { ParticipationMode } from "../../prisma/generated/client";
import { IndividualModeError, lockEventMode } from "./event-mode";

// In an individual event every participant owns a "unit": a Team with a single
// member, named after the alias. Scores, flags, hints and instances hang from
// it. Admins do not compete and have none.

/** The alias is the name of an existing team or of a reserved unit. */
export class AliasTakenError extends Error {}

type Tx = Prisma.TransactionClient;

export async function createUnit(
  tx: Tx,
  user: { id: string; alias: string },
): Promise<void> {
  try {
    const unit = await tx.team.create({
      data: {
        name: user.alias,
        code: crypto.randomBytes(6).toString("hex").toUpperCase(),
      },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { teamId: unit.id, isTeamLeader: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AliasTakenError();
    }
    throw error;
  }
}

interface NewAccount {
  alias: string;
  name: string;
  password: string;
  isAdmin?: boolean;
  isTeamLeader?: boolean;
  teamId?: string | null;
  participationMode?: ParticipationMode;
}

/** Every account is created here: in an individual event, with its unit or not at all. */
export async function createAccount(data: NewAccount) {
  return prisma.$transaction(async (tx) => {
    const individual = (await lockEventMode(tx)) === "INDIVIDUAL";
    if (individual && (data.teamId || data.isTeamLeader)) {
      throw new IndividualModeError();
    }
    const user = await tx.user.create({ data });
    if (individual && !user.isAdmin) await createUnit(tx, user);
    return tx.user.findUniqueOrThrow({ where: { id: user.id } });
  });
}

/** Anything that gives a unit a history worth keeping. */
export async function hasActivity(tx: Tx, teamId: string): Promise<boolean> {
  const where = { teamId };
  const counts = [
    await tx.submission.count({ where }),
    await tx.score.count({ where }),
    await tx.teamHint.count({ where }),
    await tx.teamPointHistory.count({ where }),
    await tx.challengeInstance.count({ where }),
    await tx.activityLog.count({ where }),
    await tx.team.count({ where: { id: teamId, score: { not: 0 } } }),
  ];
  return counts.some((count) => count > 0);
}
