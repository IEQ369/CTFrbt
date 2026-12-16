import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { invalidate, CACHE_KEYS } from "@/lib/cache";
import { isValidChallengeLink, isValidPoints } from "@/lib/validation";
import { isFlagContent } from "@/lib/team-flag";
import { rm } from "fs/promises";
import { uploadDirFor } from "@/lib/uploads";
import { deleteInstance } from "@/lib/orchestrator";
import {
  HintConflictError,
  parseHints,
  replaceHints,
} from "@/lib/challenge-hints";

// PUT /api/admin/challenges/[id] — Update a challenge
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = await request.json();
    const {
      title,
      description,
      points,
      flag,
      multipleFlags,
      dynamicFlags,
      category,
      difficulty,
      isActive,
      isLocked,
      link,
      solveExplanation,
    } = body;

    for (const [field, value] of Object.entries({
      title,
      description,
      category,
      difficulty,
    })) {
      if (value !== undefined && (typeof value !== "string" || !value.trim())) {
        return NextResponse.json(
          { error: `${field} must not be empty` },
          { status: 400 },
        );
      }
    }

    const hints = body.hints === undefined ? null : parseHints(body.hints);
    if (body.hints !== undefined && hints === null) {
      return NextResponse.json(
        { error: "hints must be a list of { id?, content, cost }" },
        { status: 400 },
      );
    }

    if (points !== undefined && !isValidPoints(points)) {
      return NextResponse.json(
        { error: "points must be a non-negative integer" },
        { status: 400 },
      );
    }

    if (link !== undefined && !isValidChallengeLink(link)) {
      return NextResponse.json(
        { error: "link must be an http(s) URL" },
        { status: 400 },
      );
    }

    const existing = await prisma.challenge.findUnique({
      where: { id },
      select: {
        id: true,
        flag: true,
        multipleFlags: true,
        dynamicFlags: true,
        containerConfig: { select: { challengeId: true } },
      },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Challenge not found" },
        { status: 404 },
      );
    }

    if (dynamicFlags !== undefined && typeof dynamicFlags !== "boolean") {
      return NextResponse.json(
        { error: "dynamicFlags must be a boolean" },
        { status: 400 },
      );
    }

    const toggle =
      dynamicFlags !== undefined
        ? Boolean(dynamicFlags)
        : existing.dynamicFlags;
    if (toggle) {
      const multi =
        multipleFlags !== undefined
          ? Boolean(multipleFlags)
          : existing.multipleFlags;
      if (multi) {
        return NextResponse.json(
          { error: "dynamicFlags cannot be used with multipleFlags" },
          { status: 400 },
        );
      }
      if (
        existing.containerConfig == null &&
        dynamicFlags === true &&
        !existing.dynamicFlags
      ) {
        return NextResponse.json(
          {
            error: "dynamicFlags is only available on dynamic challenges",
          },
          { status: 400 },
        );
      }
      if (existing.containerConfig == null) {
        const effectiveFlag = flag !== undefined ? flag : existing.flag;
        if (effectiveFlag && !isFlagContent(effectiveFlag)) {
          return NextResponse.json(
            {
              error:
                "dynamicFlags requires the flag to be content: letters, digits, - and _",
            },
            { status: 400 },
          );
        }
      }
    }

    const challenge = await prisma.$transaction(async (tx) => {
      if (hints) await replaceHints(tx, id, hints);
      return tx.challenge.update({
        where: { id },
        data: {
          ...(title !== undefined && { title }),
          ...(description !== undefined && { description }),
          ...(points !== undefined && { points: Number(points) }),
          ...(flag !== undefined && { flag }),
          ...(multipleFlags !== undefined && {
            multipleFlags: Boolean(multipleFlags),
          }),
          ...(dynamicFlags !== undefined && {
            dynamicFlags: Boolean(dynamicFlags),
          }),
          ...(category !== undefined && { category }),
          ...(difficulty !== undefined && { difficulty }),
          ...(isActive !== undefined && { isActive: Boolean(isActive) }),
          ...(isLocked !== undefined && { isLocked: Boolean(isLocked) }),
          ...(link !== undefined && { link: link || null }),
          ...(solveExplanation !== undefined && {
            solveExplanation: solveExplanation || null,
          }),
        },
        include: {
          hints: { include: { _count: { select: { teamHints: true } } } },
          containerConfig: true,
        },
      });
    });

    invalidate(CACHE_KEYS.CHALLENGES);
    return NextResponse.json({ challenge });
  } catch (error) {
    if (error instanceof HintConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Challenge update error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

// DELETE /api/admin/challenges/[id] — Delete a challenge
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const existing = await prisma.challenge.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Challenge not found" },
        { status: 404 },
      );
    }

    // Remove a running test instance, if any (best effort).
    const config = await prisma.containerConfig.findUnique({
      where: { challengeId: id },
      select: { testContainerId: true },
    });
    if (config?.testContainerId) {
      await deleteInstance(config.testContainerId);
    }

    await prisma.challenge.delete({ where: { id } });
    await rm(uploadDirFor(id), { recursive: true, force: true }).catch(
      () => {},
    );
    invalidate(CACHE_KEYS.CHALLENGES);
    return NextResponse.json({ message: "Challenge deleted" });
  } catch (error) {
    console.error("Challenge deletion error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
