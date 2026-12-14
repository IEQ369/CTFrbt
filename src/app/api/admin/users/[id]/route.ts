import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { IndividualModeError, lockEventMode } from "@/lib/event-mode";
import { AliasTakenError, createUnit, hasActivity } from "@/lib/participants";
import bcrypt from "bcryptjs";
import { withBcryptSlot, BcryptBusyError } from "@/lib/bcrypt-limit";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from "@/lib/credentials-validation";
import type { ParticipationMode } from "@/lib/participation-mode";
import { parseParticipationMode } from "@/lib/participation-mode";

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
    const { name, isAdmin, isTeamLeader, teamId, password, participationMode } =
      body;

    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (password !== undefined) {
      if (typeof password !== "string") {
        return NextResponse.json(
          { error: "password must be a string" },
          { status: 400 },
        );
      }
      if (/\s/.test(password)) {
        return NextResponse.json(
          { error: "Password must not contain spaces" },
          { status: 400 },
        );
      }
      if (
        password.length < PASSWORD_MIN_LENGTH ||
        password.length > PASSWORD_MAX_LENGTH
      ) {
        return NextResponse.json(
          {
            error: `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`,
          },
          { status: 400 },
        );
      }
    }

    if (name !== undefined) {
      if (typeof name !== "string") {
        return NextResponse.json(
          { error: "name must be a string" },
          { status: 400 },
        );
      }
      if (name.trim().length === 0) {
        return NextResponse.json(
          { error: "name must not be empty" },
          { status: 400 },
        );
      }
      if (name.length > 48) {
        return NextResponse.json(
          { error: "name must be max 48 characters" },
          { status: 400 },
        );
      }
    }

    let mode: ParticipationMode | undefined;
    if (participationMode !== undefined) {
      const parsed = parseParticipationMode(participationMode);
      if (!parsed) {
        return NextResponse.json(
          { error: "participationMode must be IN_PERSON or VIRTUAL" },
          { status: 400 },
        );
      }
      mode = parsed;
    }

    let teamIdValue: string | null | undefined = undefined;
    if (teamId !== undefined) {
      if (teamId === "") {
        teamIdValue = null;
      } else if (typeof teamId === "string") {
        const team = await prisma.team.findUnique({
          where: { id: teamId },
        });
        if (!team) {
          return NextResponse.json(
            { error: "Team not found" },
            { status: 404 },
          );
        }
        teamIdValue = teamId;
      } else {
        return NextResponse.json(
          { error: "teamId must be a string" },
          { status: 400 },
        );
      }
    }

    const becomingLeader = isTeamLeader === true;
    const movingAsLeader =
      user.isTeamLeader &&
      teamIdValue !== undefined &&
      teamIdValue !== user.teamId &&
      teamIdValue !== null;

    if (becomingLeader || movingAsLeader) {
      const targetTeamId =
        teamIdValue !== undefined ? teamIdValue : user.teamId;

      if (!targetTeamId) {
        return NextResponse.json(
          { error: "User must be in a team to be a leader" },
          { status: 400 },
        );
      }

      const existingLeader = await prisma.user.findFirst({
        where: {
          teamId: targetTeamId,
          isTeamLeader: true,
          id: { not: id },
        },
        select: { id: true, alias: true },
      });

      if (existingLeader) {
        return NextResponse.json(
          { error: "Team already has a leader" },
          { status: 400 },
        );
      }
    }

    let hashedPassword: string | undefined;
    if (password !== undefined) {
      hashedPassword = await withBcryptSlot(() => bcrypt.hash(password, 12));
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const individual = (await lockEventMode(tx)) === "INDIVIDUAL";
      if (individual) {
        const current = await tx.user.findUniqueOrThrow({ where: { id } });
        // The form always sends both fields: only a real change is rejected.
        if (
          (teamIdValue !== undefined && teamIdValue !== current.teamId) ||
          (typeof isTeamLeader === "boolean" &&
            isTeamLeader !== current.isTeamLeader)
        ) {
          throw new IndividualModeError();
        }
        if (!current.teamId && isAdmin === false) {
          await createUnit(tx, current);
        }
      }
      const updated = await tx.user.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(typeof isAdmin === "boolean" && { isAdmin }),
          ...(mode !== undefined && { participationMode: mode }),
          ...(!individual &&
            typeof isTeamLeader === "boolean" && {
              isTeamLeader: isTeamLeader,
            }),
          ...(!individual &&
            teamIdValue !== undefined && {
              teamId: teamIdValue,
              ...(user.isTeamLeader &&
                teamIdValue === null && { isTeamLeader: false }),
            }),
          ...(hashedPassword !== undefined && { password: hashedPassword }),
        },
        select: {
          id: true,
          alias: true,
          name: true,
          isAdmin: true,
          isTeamLeader: true,
          participationMode: true,
          teamId: true,
          team: {
            select: {
              id: true,
              name: true,
            },
          },
          createdAt: true,
          updatedAt: true,
        },
      });

      if (hashedPassword !== undefined) {
        await tx.userSession.deleteMany({ where: { userId: id } });
      }

      return updated;
    });

    return NextResponse.json({ user: updatedUser });
  } catch (error) {
    if (error instanceof BcryptBusyError) {
      return NextResponse.json(
        { error: "Server busy, please try again shortly" },
        { status: 503 },
      );
    }
    if (error instanceof IndividualModeError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof AliasTakenError) {
      return NextResponse.json(
        { error: "Alias already exists" },
        { status: 409 },
      );
    }
    const err = error as { code?: string };
    if (err.code === "P2002") {
      return NextResponse.json(
        { error: "Team already has a leader" },
        { status: 400 },
      );
    }
    console.error("Error updating user:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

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

    if (id === session.user.id) {
      return NextResponse.json(
        { error: "Cannot delete your own account" },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      const individual = (await lockEventMode(tx)) === "INDIVIDUAL";
      const { teamId } = await tx.user.findUniqueOrThrow({ where: { id } });
      // A unit with history stays, hidden, and keeps its alias reserved so
      // nobody inherits its flags.
      const emptyUnit =
        individual && teamId && !(await hasActivity(tx, teamId));
      await tx.submission.deleteMany({ where: { userId: id } });
      await tx.score.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
      if (emptyUnit) await tx.team.delete({ where: { id: teamId } });
    });

    return NextResponse.json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("Error deleting user:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
