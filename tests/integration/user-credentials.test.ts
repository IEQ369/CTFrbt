vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

const { mailSettingsMock, sendCredentialEmailMock } = vi.hoisted(() => ({
  mailSettingsMock: vi.fn(),
  sendCredentialEmailMock: vi.fn(),
}));

vi.mock("@/lib/mailer", () => ({
  mailSettings: mailSettingsMock,
  createMailTransport: vi.fn(() => ({})),
  sendCredentialEmail: sendCredentialEmailMock,
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { POST } from "@/app/api/admin/users/[id]/credentials/route";
import { prisma } from "../helpers/db";
import { createAdminUser, createUser, mockSession } from "../helpers/factories";

const post = (id: string, body: unknown, origin?: string) =>
  POST(
    new Request(`http://localhost/api/admin/users/${id}/credentials`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(origin ? { Origin: origin } : {}),
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

const asAdmin = async () => {
  mockSession(await createAdminUser());
};

describe("admin user credentials regeneration", () => {
  beforeEach(() => {
    // vi.fn() keeps its call history across tests; start each test clean.
    vi.clearAllMocks();
    mailSettingsMock.mockReturnValue({
      host: "localhost",
      port: 1025,
      from: "CTF SCESI-UMSS <noreply@test.local>",
    });
    sendCredentialEmailMock.mockResolvedValue({ ok: true });
  });

  it("rejects non-admins", async () => {
    const user = await createUser();
    mockSession(user);
    const res = await post(user.id, { email: "ana@umss.edu" });
    expect(res.status).toBe(403);
  });

  it("rejects a cross-site origin", async () => {
    await asAdmin();
    const user = await createUser();
    const res = await post(
      user.id,
      { email: "ana@umss.edu" },
      "http://evil.example",
    );
    expect(res.status).toBe(403);
  });

  it("rejects an invalid email", async () => {
    await asAdmin();
    const user = await createUser();
    const res = await post(user.id, { email: "no-es-un-email" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("email");
  });

  it("returns 404 for an unknown user", async () => {
    await asAdmin();
    const res = await post("no-existe", { email: "ana@umss.edu" });
    expect(res.status).toBe(404);
  });

  it("regenerates the password, revokes sessions and sends the email", async () => {
    await asAdmin();
    const user = await createUser();
    await prisma.userSession.create({
      data: {
        userId: user.id,
        sessionToken: `tok-${user.id}`,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });

    const res = await post(user.id, { email: " Ana@umss.edu " });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.user).toMatchObject({ id: user.id, alias: user.alias });
    expect(body.email).toBe("Ana@umss.edu");
    expect(body.emailStatus).toBe("sent");
    expect(body.tempPassword).toHaveLength(12);

    expect(sendCredentialEmailMock).toHaveBeenCalledTimes(1);
    expect(sendCredentialEmailMock).toHaveBeenCalledWith(
      expect.anything(),
      "CTF SCESI-UMSS <noreply@test.local>",
      "Ana@umss.edu",
      user.alias,
      body.tempPassword,
    );

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    // The old password no longer works; the returned one is the stored hash.
    expect(await bcrypt.compare("password", stored.password)).toBe(false);
    expect(await bcrypt.compare(body.tempPassword, stored.password)).toBe(true);
    expect(await prisma.userSession.count({ where: { userId: user.id } })).toBe(
      0,
    );
  });

  it("keeps the regenerated password when SMTP fails", async () => {
    sendCredentialEmailMock.mockResolvedValue({
      ok: false,
      error: "ECONNREFUSED",
    });
    await asAdmin();
    const user = await createUser();

    const res = await post(user.id, { email: "ana@umss.edu" });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.emailStatus).toBe("pending");
    expect(body.emailError).toContain("ECONNREFUSED");
    expect(body.tempPassword).toHaveLength(12);

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(await bcrypt.compare(body.tempPassword, stored.password)).toBe(true);
  });

  it("marks the email pending when SMTP is not configured", async () => {
    mailSettingsMock.mockReturnValue(null);
    await asAdmin();
    const user = await createUser();

    const res = await post(user.id, { email: "ana@umss.edu" });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.emailStatus).toBe("pending");
    expect(body.emailError).toContain("MAIL_");
    expect(sendCredentialEmailMock).not.toHaveBeenCalled();
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
  });
});
