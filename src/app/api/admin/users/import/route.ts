import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEventMode, lockEventMode } from "@/lib/event-mode";
import { AliasTakenError, createUnit } from "@/lib/participants";
import { generateTempPassword } from "@/lib/credential-email";
import {
  createMailTransport,
  mailSettings,
  sendCredentialEmail,
} from "@/lib/mailer";
import { BcryptBusyError, withBcryptSlot } from "@/lib/bcrypt-limit";
import {
  isValidEmail,
  validateNewUserCredentials,
} from "@/lib/credentials-validation";
import {
  normalizeParticipationMode,
  type ParticipationMode,
} from "@/lib/participation-mode";
import {
  CsvParseError,
  MAX_CSV_CHARS,
  columnIndex,
  parseCsvTable,
  type UserImportMapping,
} from "@/lib/csv-import";

/** A row that could not be imported; `row` is the 1-based line (header = 1). */
interface RowError {
  row: number;
  message: string;
}

interface ParsedRow {
  row: number;
  alias: string;
  name: string;
  mode: ParticipationMode;
  email: string;
  tempPassword: string;
  emailStatus: "sent" | "pending";
  emailError?: string;
}

/** An alias conflicts with an existing account or unit; nothing was imported. */
class ConflictError extends Error {}

/**
 * POST /api/admin/users/import — creates participant accounts from a CSV.
 *
 * All-or-nothing: every row passes the same validators the admin form uses,
 * and the whole batch is refused when any row fails. The response carries the
 * temporary passwords once; they are never stored. Credential emails are sent
 * after the commit; rows that could not be emailed stay "pending" in the
 * report for manual distribution.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Minimal CSRF guard: reject explicit cross-site signals or an Origin that
  // does not match this request. Missing headers remain allowed because tests
  // and non-browser clients may omit them.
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

  const { csv, mapping } = parsed as { csv?: unknown; mapping?: unknown };
  if (typeof csv !== "string" || csv.trim() === "") {
    return NextResponse.json(
      { error: "csv must be a non-empty string" },
      { status: 400 },
    );
  }
  if (csv.length > MAX_CSV_CHARS) {
    return NextResponse.json(
      { error: `El CSV excede los ${MAX_CSV_CHARS} caracteres máximos` },
      { status: 400 },
    );
  }
  if (
    typeof mapping !== "object" ||
    mapping === null ||
    Array.isArray(mapping)
  ) {
    return NextResponse.json(
      { error: "mapping must be an object" },
      { status: 400 },
    );
  }

  const map = mapping as Partial<UserImportMapping>;
  if (
    typeof map.alias !== "string" ||
    map.alias === "" ||
    typeof map.name !== "string" ||
    map.name === ""
  ) {
    return NextResponse.json(
      { error: "mapping debe indicar la columna de alias y la de nombre" },
      { status: 400 },
    );
  }

  let table;
  try {
    table = parseCsvTable(csv);
  } catch (error) {
    if (error instanceof CsvParseError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
  if (table.rows.length === 0) {
    return NextResponse.json(
      { error: "El CSV no tiene filas de datos" },
      { status: 400 },
    );
  }

  const aliasIndex = columnIndex(table.headers, map.alias);
  const nameIndex = columnIndex(table.headers, map.name);
  if (aliasIndex < 0) {
    return NextResponse.json(
      { error: `La columna de alias "${map.alias}" no existe en el CSV` },
      { status: 400 },
    );
  }
  if (nameIndex < 0) {
    return NextResponse.json(
      { error: `La columna de nombre "${map.name}" no existe en el CSV` },
      { status: 400 },
    );
  }

  const modeColumn = typeof map.mode === "string" ? map.mode : "";
  const emailColumn = typeof map.email === "string" ? map.email : "";
  let modeIndex = -1;
  let emailIndex = -1;
  if (modeColumn !== "") {
    modeIndex = columnIndex(table.headers, modeColumn);
    if (modeIndex < 0) {
      return NextResponse.json(
        {
          error: `La columna de modalidad "${modeColumn}" no existe en el CSV`,
        },
        { status: 400 },
      );
    }
  }
  if (emailColumn !== "") {
    emailIndex = columnIndex(table.headers, emailColumn);
    if (emailIndex < 0) {
      return NextResponse.json(
        { error: `La columna de email "${emailColumn}" no existe en el CSV` },
        { status: 400 },
      );
    }
  }

  // Without a mode column every row takes the chosen default.
  let fixedMode: ParticipationMode | null = null;
  if (modeIndex < 0) {
    const fallback = normalizeParticipationMode(map.modeDefault);
    if (!fallback) {
      return NextResponse.json(
        {
          error:
            "Sin columna de modalidad, modeDefault debe ser IN_PERSON o VIRTUAL",
        },
        { status: 400 },
      );
    }
    fixedMode = fallback;
  }

  const errors: RowError[] = [];
  const valid: ParsedRow[] = [];
  const seen = new Map<string, number>();

  table.rows.forEach((cells, index) => {
    // 1-based line number: the header is line 1.
    const row = index + 2;
    const alias = cells[aliasIndex];
    const name = cells[nameIndex];
    const email = emailIndex >= 0 ? cells[emailIndex] : "";
    const tempPassword = generateTempPassword();

    const validation = validateNewUserCredentials({
      alias,
      name,
      password: tempPassword,
    });
    if (!validation.ok) {
      errors.push({ row, message: validation.error });
      return;
    }

    let mode: ParticipationMode;
    if (modeIndex >= 0) {
      const parsedMode = normalizeParticipationMode(cells[modeIndex]);
      if (parsedMode === null) {
        errors.push({
          row,
          message: `Modalidad no válida: "${cells[modeIndex]}" (Presencial o Virtual)`,
        });
        return;
      }
      mode = parsedMode;
    } else {
      // fixedMode was validated above; TypeScript cannot see that here.
      mode = fixedMode as ParticipationMode;
    }

    if (email !== "" && !isValidEmail(email)) {
      errors.push({ row, message: `Email no válido: "${email}"` });
      return;
    }

    const previous = seen.get(alias);
    if (previous !== undefined) {
      errors.push({
        row,
        message: `Alias "${alias}" duplicado (también en la fila ${previous})`,
      });
      return;
    }
    seen.set(alias, row);
    valid.push({
      row,
      alias,
      name,
      mode,
      email,
      tempPassword,
      emailStatus: "pending",
    });
  });

  // Refuse the batch when any row failed; nothing is stored.
  const aliases = valid.map((entry) => entry.alias);
  if (aliases.length > 0) {
    const takenUsers = await prisma.user.findMany({
      where: { alias: { in: aliases } },
      select: { alias: true },
    });
    const takenUserAliases = new Set(takenUsers.map((user) => user.alias));

    // In an individual event a unit is named after the alias: that name is
    // reserved too.
    const individual = (await getEventMode()) === "INDIVIDUAL";
    const takenTeams = individual
      ? await prisma.team.findMany({
          where: { name: { in: aliases } },
          select: { name: true },
        })
      : [];
    const takenTeamNames = new Set(takenTeams.map((team) => team.name));

    for (const entry of valid) {
      if (takenUserAliases.has(entry.alias)) {
        errors.push({
          row: entry.row,
          message: `El alias "${entry.alias}" ya existe`,
        });
      } else if (takenTeamNames.has(entry.alias)) {
        errors.push({
          row: entry.row,
          message: `El alias "${entry.alias}" está reservado por el nombre de un equipo`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return NextResponse.json(
      {
        error: `${errors.length} fila(s) inválida(s): no se importó nada.`,
        errors,
      },
      { status: 400 },
    );
  }

  // Hash outside the transaction: bcrypt must not hold the transaction open.
  const hashed: string[] = [];
  try {
    for (const entry of valid) {
      hashed.push(
        await withBcryptSlot(() => bcrypt.hash(entry.tempPassword, 12)),
      );
    }
  } catch (error) {
    if (error instanceof BcryptBusyError) {
      return NextResponse.json(
        { error: "Server busy, please try again shortly" },
        { status: 503 },
      );
    }
    throw error;
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('users-import'))`;
        const individual = (await lockEventMode(tx)) === "INDIVIDUAL";

        // The pre-check may be stale: re-check inside the transaction.
        const raced = await tx.user.findMany({
          where: { alias: { in: aliases } },
          select: { alias: true },
        });
        if (raced.length > 0) {
          throw new ConflictError(`El alias "${raced[0].alias}" ya existe`);
        }
        if (individual) {
          const racedTeams = await tx.team.findMany({
            where: { name: { in: aliases } },
            select: { name: true },
          });
          if (racedTeams.length > 0) {
            throw new ConflictError(
              `El alias "${racedTeams[0].name}" está reservado por el nombre de un equipo`,
            );
          }
        }

        for (let index = 0; index < valid.length; index += 1) {
          const entry = valid[index];
          const user = await tx.user.create({
            data: {
              alias: entry.alias,
              name: entry.name,
              password: hashed[index],
              participationMode: entry.mode,
            },
          });
          if (individual) {
            await createUnit(tx, { id: user.id, alias: user.alias });
          }
        }
      },
      // A big batch of rows needs more than Prisma's 5 s default.
      { timeout: 60_000 },
    );
  } catch (error) {
    if (error instanceof ConflictError || error instanceof AliasTakenError) {
      return NextResponse.json(
        {
          error:
            "Conflicto de alias: la cuenta o la unidad ya existe. No se importó nada.",
        },
        { status: 409 },
      );
    }
    console.error("Error importing users:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }

  // Delivery happens after the commit: an SMTP failure must not undo the
  // accounts. Rows without email or with a failing SMTP stay "pending" in the
  // report for manual distribution.
  const settings = mailSettings();
  if (!settings) {
    console.warn("MAIL_* not configured; credential emails marked as pending");
  }
  const transport = settings ? createMailTransport(settings) : null;
  for (const entry of valid) {
    if (entry.email === "") {
      entry.emailError = "sin email en el CSV";
      continue;
    }
    if (!settings || !transport) {
      entry.emailError = "SMTP no configurado (MAIL_HOST/MAIL_PORT/MAIL_FROM)";
      continue;
    }
    const result = await sendCredentialEmail(
      transport,
      settings.from,
      entry.email,
      entry.alias,
      entry.tempPassword,
    );
    if (result.ok) {
      entry.emailStatus = "sent";
    } else {
      console.warn(
        `Credential email to ${entry.alias} failed: ${result.error}`,
      );
      entry.emailError = result.error;
    }
  }

  return NextResponse.json(
    {
      created: valid.map((entry) => ({
        alias: entry.alias,
        name: entry.name,
        tempPassword: entry.tempPassword,
        email: entry.email,
        participationMode: entry.mode,
        emailStatus: entry.emailStatus,
        ...(entry.emailError ? { emailError: entry.emailError } : {}),
      })),
      count: valid.length,
    },
    { status: 201 },
  );
}
