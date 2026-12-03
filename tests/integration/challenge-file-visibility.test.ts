vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { afterEach, describe, expect, it, vi } from "vitest";
import { rm } from "fs/promises";
import { POST as uploadFiles } from "@/app/api/admin/challenges/[id]/files/route";
import { GET as downloadFile } from "@/app/api/files/[fileId]/route";
import { GET as legacyDownload } from "@/app/api/downloads/[...path]/route";
import { GET as listChallenges } from "@/app/api/challenges/route";
import { CACHE_KEYS, invalidate } from "@/lib/cache";
import { uploadDirFor } from "@/lib/uploads";
import { prisma } from "../helpers/db";
import {
  createAdminUser,
  createChallenge,
  createUserWithTeam,
  mockSession,
  setGameConfig,
} from "../helpers/factories";

const params = (id: string) => ({ params: Promise.resolve({ id }) });

function uploadRequest(
  files: Array<{ name: string; content: string }>,
  purpose?: string,
) {
  const fd = new FormData();
  if (purpose !== undefined) fd.append("purpose", purpose);
  for (const file of files) {
    fd.append("file", new Blob([file.content]), file.name);
  }
  return new Request("http://localhost/api/admin/challenges/x/files", {
    method: "POST",
    body: fd,
  });
}

async function activeEvent() {
  return setGameConfig(
    new Date(Date.now() - 60_000),
    new Date(Date.now() + 3 * 3600_000),
  );
}

/** Files an unlocked player sees for a challenge in the list payload. */
async function playerFileIds(
  challengeId: string,
): Promise<Array<{ id: string; name: string }>> {
  invalidate(CACHE_KEYS.CHALLENGES);
  const res = await listChallenges();
  expect(res.status).toBe(200);
  const body = await res.json();
  const all = (
    Object.values(body.challengesByCategory) as Array<
      Array<{ id: string; files?: Array<{ id: string; name: string }> }>
    >
  ).flat();
  return all.find((c) => c.id === challengeId)?.files ?? [];
}

const downloadReq = () => new Request("http://localhost/api/files/x");

const cleanupDirs: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  for (const dir of cleanupDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

describe("FIX-2 challenge file visibility", () => {
  it("serves an upload without a purpose as a player attachment, as today", async () => {
    await activeEvent();
    const admin = await createAdminUser();
    const { user } = await createUserWithTeam();
    const challenge = await createChallenge();
    cleanupDirs.push(uploadDirFor(challenge.id));

    mockSession(admin);
    const created = await uploadFiles(
      uploadRequest([{ name: "writeup.pdf", content: "attachment" }]),
      params(challenge.id),
    );
    expect(created.status).toBe(201);
    const [info] = (await created.json()).files;

    const row = await prisma.challengeFile.findUnique({
      where: { id: info.id as string },
    });
    expect(row?.visibility).toBe("ATTACHMENT");

    mockSession(user);
    expect((await playerFileIds(challenge.id)).map((f) => f.id)).toContain(
      info.id,
    );

    const res = await downloadFile(downloadReq(), {
      params: Promise.resolve({ fileId: info.id as string }),
    });
    expect(res.status).toBe(200);
  });

  it("stores an upload tagged purpose=BUILD as build context", async () => {
    await activeEvent();
    const admin = await createAdminUser();
    const challenge = await createChallenge();
    cleanupDirs.push(uploadDirFor(challenge.id));

    mockSession(admin);
    const created = await uploadFiles(
      uploadRequest(
        [{ name: "binary-with-flag.bin", content: "scesinoel{secret}" }],
        "BUILD",
      ),
      params(challenge.id),
    );
    expect(created.status).toBe(201);
    const [info] = (await created.json()).files;
    expect(info.visibility).toBe("BUILD");

    const row = await prisma.challengeFile.findUnique({
      where: { id: info.id as string },
    });
    expect(row?.visibility).toBe("BUILD");
  });

  it("keeps a BUILD file out of the player's challenge list", async () => {
    await activeEvent();
    const admin = await createAdminUser();
    const { user } = await createUserWithTeam();
    const challenge = await createChallenge();
    cleanupDirs.push(uploadDirFor(challenge.id));

    mockSession(admin);
    const build = await uploadFiles(
      uploadRequest(
        [{ name: "binary-with-flag.bin", content: "scesinoel{secret}" }],
        "BUILD",
      ),
      params(challenge.id),
    );
    expect(build.status).toBe(201);
    const buildId = (await build.json()).files[0].id as string;

    const handout = await uploadFiles(
      uploadRequest([{ name: "handout.txt", content: "for players" }]),
      params(challenge.id),
    );
    expect(handout.status).toBe(201);
    const handoutId = (await handout.json()).files[0].id as string;

    mockSession(user);
    const ids = (await playerFileIds(challenge.id)).map((f) => f.id);
    expect(ids).toContain(handoutId);
    expect(ids).not.toContain(buildId);
  });

  it("refuses a player download of a BUILD file and serves it to admins", async () => {
    await activeEvent();
    const admin = await createAdminUser();
    const { user } = await createUserWithTeam();
    const challenge = await createChallenge();
    cleanupDirs.push(uploadDirFor(challenge.id));

    mockSession(admin);
    const created = await uploadFiles(
      uploadRequest(
        [{ name: "binary-with-flag.bin", content: "scesinoel{secret}" }],
        "BUILD",
      ),
      params(challenge.id),
    );
    expect(created.status).toBe(201);
    const buildId = (await created.json()).files[0].id as string;

    mockSession(user);
    const player = await downloadFile(downloadReq(), {
      params: Promise.resolve({ fileId: buildId }),
    });
    expect(player.status).toBe(403);

    mockSession(admin);
    const adminRes = await downloadFile(downloadReq(), {
      params: Promise.resolve({ fileId: buildId }),
    });
    expect(adminRes.status).toBe(200);
    expect(await adminRes.text()).toBe("scesinoel{secret}");
  });

  it("refuses a player's legacy /uploads download of a BUILD file", async () => {
    await activeEvent();
    const admin = await createAdminUser();
    const { user } = await createUserWithTeam();
    const challenge = await createChallenge();
    cleanupDirs.push(uploadDirFor(challenge.id));

    mockSession(admin);
    const build = await uploadFiles(
      uploadRequest(
        [{ name: "binary-with-flag.bin", content: "scesinoel{secret}" }],
        "BUILD",
      ),
      params(challenge.id),
    );
    const buildInfo = (await build.json()).files[0];

    const handout = await uploadFiles(
      uploadRequest([{ name: "handout.txt", content: "for players" }]),
      params(challenge.id),
    );
    const handoutInfo = (await handout.json()).files[0];

    const legacy = (storedName: string) =>
      legacyDownload(
        new Request(`http://localhost/uploads/${challenge.id}/${storedName}`),
        {
          params: Promise.resolve({
            path: [challenge.id, storedName],
          }),
        },
      );

    mockSession(user);
    expect((await legacy(buildInfo.storedName as string)).status).toBe(403);
    const playerHandout = await legacy(handoutInfo.storedName as string);
    expect(playerHandout.status).toBe(200);
    expect(await playerHandout.text()).toBe("for players");
  });

  it("rejects an unknown purpose without storing anything", async () => {
    await activeEvent();
    const admin = await createAdminUser();
    const challenge = await createChallenge();
    cleanupDirs.push(uploadDirFor(challenge.id));

    mockSession(admin);
    const res = await uploadFiles(
      uploadRequest([{ name: "mystery.bin", content: "x" }], "SECRET"),
      params(challenge.id),
    );
    expect(res.status).toBe(400);

    expect(
      await prisma.challengeFile.findMany({
        where: { challengeId: challenge.id },
      }),
    ).toHaveLength(0);
  });
});
