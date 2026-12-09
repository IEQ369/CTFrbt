import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Admin «Plazas» tab: one row per generator seat, never its flags. `flags`
 * is compared with `challenges` (imported challenges) to spot a seat that is
 * missing one.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [challenges, plazas] = await Promise.all([
    prisma.challenge.count({ where: { sourceId: { not: null } } }),
    prisma.plaza.findMany({
      orderBy: { number: "asc" },
      select: {
        number: true,
        assignedAt: true,
        team: { select: { id: true, name: true } },
        _count: { select: { flags: true, files: true } },
      },
    }),
  ]);

  return NextResponse.json({
    challenges,
    plazas: plazas.map((plaza) => ({
      number: plaza.number,
      team: plaza.team,
      assignedAt: plaza.assignedAt,
      flags: plaza._count.flags,
      files: plaza._count.files,
    })),
  });
}
