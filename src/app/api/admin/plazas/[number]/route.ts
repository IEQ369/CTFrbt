import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * One seat in detail, for an organizer answering a claim on the event day:
 * each imported challenge with this seat's flag and files. The tab keeps the
 * flags hidden until asked.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ number: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const number = Number((await params).number);
  if (!Number.isSafeInteger(number)) {
    return NextResponse.json({ error: "Plaza not found" }, { status: 404 });
  }
  const plaza = await prisma.plaza.findUnique({
    where: { number },
    select: {
      number: true,
      assignedAt: true,
      team: { select: { id: true, name: true } },
      flags: { select: { challengeId: true, flag: true } },
      files: {
        select: { challengeId: true, name: true, size: true },
        orderBy: { name: "asc" },
      },
    },
  });
  if (!plaza) {
    return NextResponse.json({ error: "Plaza not found" }, { status: 404 });
  }

  const challenges = await prisma.challenge.findMany({
    where: { sourceId: { not: null } },
    select: { id: true, sourceId: true, title: true },
    orderBy: { title: "asc" },
  });
  const flagOf = new Map(plaza.flags.map((f) => [f.challengeId, f.flag]));

  return NextResponse.json({
    number: plaza.number,
    team: plaza.team,
    assignedAt: plaza.assignedAt,
    challenges: challenges.map((challenge) => ({
      id: challenge.id,
      sourceId: challenge.sourceId,
      title: challenge.title,
      flag: flagOf.get(challenge.id) ?? null,
      files: plaza.files
        .filter((file) => file.challengeId === challenge.id)
        .map(({ name, size }) => ({ name, size })),
    })),
  });
}
