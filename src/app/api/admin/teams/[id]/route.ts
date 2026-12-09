import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { IndividualModeError, lockEventMode } from "@/lib/event-mode";

// PATCH /api/admin/teams/[id] - Update team name
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, icon, color, code } = body;

    const team = await prisma.team.findUnique({
      where: { id },
    });

    if (!team) {
      return NextResponse.json({ error: "Team not found" }, { status: 404 });
    }

    // Validate field types and basic constraints when provided
    if (
      name !== undefined &&
      (typeof name !== "string" || name.trim().length === 0 || name.length > 32)
    ) {
      return NextResponse.json(
        { error: "name must be a string of max 32 characters" },
        { status: 400 },
      );
    }
    if (icon !== undefined && typeof icon !== "string") {
      return NextResponse.json(
        { error: "icon must be a string" },
        { status: 400 },
      );
    }
    if (color !== undefined && typeof color !== "string") {
      return NextResponse.json(
        { error: "color must be a string" },
        { status: 400 },
      );
    }
    if (
      code !== undefined &&
      (typeof code !== "string" || code.length === 0 || code.length > 12)
    ) {
      return NextResponse.json(
        { error: "code must be a string of 1-12 characters" },
        { status: 400 },
      );
    }

    if (code !== undefined && code !== team.code) {
      const existing = await prisma.team.findUnique({
        where: { code },
      });
      if (existing) {
        return NextResponse.json(
          { error: "Team code is already taken" },
          { status: 409 },
        );
      }
    }

    const updatedTeam = await prisma.$transaction(async (tx) => {
      // A unit is always named after its owner.
      if (
        (await lockEventMode(tx)) === "INDIVIDUAL" &&
        ((name !== undefined && name !== team.name) ||
          (code !== undefined && code !== team.code))
      ) {
        throw new IndividualModeError();
      }
      return tx.team.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(icon !== undefined && { icon }),
          ...(color !== undefined && { color }),
          ...(code !== undefined && { code }),
        },
        select: {
          id: true,
          name: true,
          code: true,
          icon: true,
          color: true,
          score: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });

    return NextResponse.json({ team: updatedTeam });
  } catch (error) {
    if (error instanceof IndividualModeError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    const err = error as { code?: string };
    if (err.code === "P2002") {
      return NextResponse.json(
        { error: "Team name or code is already taken" },
        { status: 409 },
      );
    }
    console.error("Error updating team:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

// DELETE /api/admin/teams/[id] - Delete a team (removes teamId from members, doesn't delete users)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await params;

    // Check if team exists
    const team = await prisma.team.findUnique({
      where: { id },
    });

    if (!team) {
      return NextResponse.json({ error: "Team not found" }, { status: 404 });
    }

    // Remove the team's own activity first: submissions, scores, team hints
    // and activity logs reference the team with RESTRICT semantics, so they
    // must be deleted explicitly. Point history cascades on delete. Members
    // keep their accounts, detached from the team.
    await prisma.$transaction(async (tx) => {
      if ((await lockEventMode(tx)) === "INDIVIDUAL") {
        throw new IndividualModeError();
      }
      await tx.submission.deleteMany({ where: { teamId: id } });
      await tx.score.deleteMany({ where: { teamId: id } });
      await tx.teamHint.deleteMany({ where: { teamId: id } });
      await tx.activityLog.deleteMany({ where: { teamId: id } });
      await tx.user.updateMany({
        where: { teamId: id },
        data: { teamId: null },
      });
      await tx.team.delete({ where: { id } });
    });

    return NextResponse.json({ message: "Team deleted successfully" });
  } catch (error) {
    if (error instanceof IndividualModeError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Error deleting team:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
