import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateTempPassword } from "@/lib/credential-email";
import {
  createMailTransport,
  mailSettings,
  sendCredentialEmail,
} from "@/lib/mailer";
import { BcryptBusyError, withBcryptSlot } from "@/lib/bcrypt-limit";
import { isValidEmail } from "@/lib/credentials-validation";

/**
 * POST /api/admin/users/[id]/credentials — regenerates a user's password and
 * emails the new credentials to the address given in the body.
 *
 * The password change and the session revocation commit together; the email is
 * sent after the commit, so an SMTP failure never undoes the change. The new
 * password is returned once so the organizer can distribute it manually when
 * the delivery is marked "pending".
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Minimal CSRF guard, same as the users import route.
  const origin = request.headers.get("origin");
  if (origin) {
    const expected = new URL(process.env.NEXTAUTH_URL ?? request.url).origin;
    if (origin !== expected) {
      return NextResponse.json(
        { error: "Invalid request origin" },
        { status: 403 },
      );
    }
  }
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403 },
    );
  }

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return NextResponse.json(
      { error: "Body must be an object" },
      { status: 400 },
    );
  }

  const { email } = parsed as { email?: unknown };
  if (typeof email !== "string" || !isValidEmail(email)) {
    return NextResponse.json(
      { error: "email must be a valid address" },
      { status: 400 },
    );
  }
  const destination = email.trim();

  const { id } = await params;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, alias: true, name: true },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const tempPassword = generateTempPassword();

  // Hash outside the transaction: bcrypt must not hold the transaction open.
  let hashedPassword: string;
  try {
    hashedPassword = await withBcryptSlot(() => bcrypt.hash(tempPassword, 12));
  } catch (error) {
    if (error instanceof BcryptBusyError) {
      return NextResponse.json(
        { error: "Server busy, please try again shortly" },
        { status: 503 },
      );
    }
    throw error;
  }

  // The new password and the session revocation commit together.
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { password: hashedPassword },
    });
    await tx.userSession.deleteMany({ where: { userId: id } });
  });

  // Delivery happens after the commit: an SMTP failure must not undo the
  // password change.
  const settings = mailSettings();
  let emailStatus: "sent" | "pending" = "pending";
  let emailError: string | undefined;
  if (!settings) {
    console.warn("MAIL_* not configured; credential email marked as pending");
    emailError = "SMTP no configurado (MAIL_HOST/MAIL_PORT/MAIL_FROM)";
  } else {
    const result = await sendCredentialEmail(
      createMailTransport(settings),
      settings.from,
      destination,
      user.alias,
      tempPassword,
    );
    if (result.ok) {
      emailStatus = "sent";
    } else {
      console.warn(`Credential email to ${user.alias} failed: ${result.error}`);
      emailError = result.error;
    }
  }

  return NextResponse.json({
    user: { id: user.id, alias: user.alias, name: user.name },
    email: destination,
    tempPassword,
    emailStatus,
    ...(emailError ? { emailError } : {}),
  });
}
