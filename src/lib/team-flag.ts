import { randomBytes } from "crypto";
import { Prisma, prisma } from "@/lib/prisma";

export const FLAG_CONTENT_RE = /^[a-zA-Z0-9_-]+$/;

export function isFlagContent(value: string): boolean {
  return FLAG_CONTENT_RE.test(value);
}

export interface FlagChallenge {
  id: string;
  flag: string | null;
  containerConfig: { flagContent: string | null } | null;
}

export function flagContentOf(challenge: FlagChallenge): string | null {
  return challenge.containerConfig
    ? challenge.containerConfig.flagContent
    : challenge.flag;
}

export async function issueTeamFlag(challenge: FlagChallenge, teamId: string) {
  const key = {
    challengeId_teamId: { challengeId: challenge.id, teamId },
  };
  const existing = await prisma.teamFlag.findUnique({ where: key });
  if (existing) return existing;

  const gameConfig = await prisma.gameConfig.findFirst({
    orderBy: { createdAt: "desc" },
  });
  const prefix = gameConfig?.flagPrefix ?? "flag";
  const content = flagContentOf(challenge);
  const flag = `${prefix}{${content ? `${content}-` : ""}${randomBytes(8).toString("hex")}}`;

  try {
    return await prisma.teamFlag.create({
      data: { challengeId: challenge.id, teamId, flag },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const row = await prisma.teamFlag.findUnique({ where: key });
      if (row) return row;
    }
    throw error;
  }
}
