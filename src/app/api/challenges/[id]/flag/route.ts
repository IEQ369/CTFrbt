import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isChallengeUnlockedForTeam } from "@/lib/unlock";
import { issueTeamFlag } from "@/lib/team-flag";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const teamId = session.user.teamId ?? null;
  if (!teamId) {
    return NextResponse.json(
      { error: "You must be in a team to get flags" },
      { status: 403 },
    );
  }

  const challenge = await prisma.challenge.findUnique({
    where: { id },
    include: { containerConfig: { select: { flagContent: true } } },
  });
  if (!challenge) {
    return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  }
  if (!challenge.dynamicFlags) {
    return NextResponse.json(
      { error: "This challenge has no per-team flag" },
      { status: 404 },
    );
  }

  const unlocked = await isChallengeUnlockedForTeam(
    challenge.id,
    challenge.isLocked,
    teamId,
  );
  if (!unlocked) {
    return NextResponse.json({ error: "Challenge is locked" }, { status: 403 });
  }

  if (challenge.containerConfig) {
    const row = await prisma.teamFlag.findUnique({
      where: { challengeId_teamId: { challengeId: challenge.id, teamId } },
    });
    if (row) {
      return NextResponse.json({ flag: row.flag });
    }
    const instance = await prisma.challengeInstance.findUnique({
      where: { challengeId_teamId: { challengeId: challenge.id, teamId } },
      select: { flag: true },
    });
    if (instance?.flag) {
      return NextResponse.json({ flag: instance.flag });
    }
    return NextResponse.json(
      { error: "Start the instance to receive your flag" },
      { status: 409 },
    );
  }

  const row = await issueTeamFlag(challenge, teamId);
  return NextResponse.json({ flag: row.flag });
}
