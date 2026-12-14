// Isomorphic: the admin panel uses this file in the browser to preview an
// import, and the server route uses it to validate and create accounts.

/** Rows a single import may carry; anything bigger is refused. */
export const MAX_CSV_ROWS = 5000;

/** Characters a single CSV may occupy (request body bound). */
export const MAX_CSV_CHARS = 1_000_000;

/** The CSV could not be read as text. */
export class CsvParseError extends Error {}

/**
 * RFC4180 parser: quoted fields, doubled quotes as escapes, newlines inside
 * quotes, CRLF or LF endings. Values keep their inner spacing untouched;
 * {@link parseCsvTable} trims them.
 *
 * @param text the raw CSV content
 * @returns one array of raw cells per line
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          quoted = false;
          i += 1;
        }
      } else {
        field += char;
        i += 1;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      i += 1;
    } else if (char === ",") {
      row.push(field);
      field = "";
      i += 1;
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else {
      field += char;
      i += 1;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length > MAX_CSV_ROWS) {
    throw new CsvParseError(`El CSV excede las ${MAX_CSV_ROWS} filas máximas`);
  }
  return rows;
}

export interface CsvTable {
  /** The first line, trimmed. Duplicate names resolve to the first match. */
  headers: string[];
  /** The remaining lines, trimmed and padded to the header width. */
  rows: string[][];
}

/**
 * The parsed CSV as a table: first row as headers, fully-empty rows dropped,
 * every value trimmed and ragged rows padded.
 *
 * @param text the raw CSV content
 * @returns the table
 * @throws CsvParseError when the content has no usable rows
 */
export function parseCsvTable(text: string): CsvTable {
  const parsed = parseCsv(text).filter((cells) =>
    cells.some((cell) => cell.trim() !== ""),
  );
  if (parsed.length === 0) {
    throw new CsvParseError("El CSV está vacío");
  }
  const [headers, ...rows] = parsed;
  return {
    headers: headers.map((header) => header.trim()),
    rows: rows.map((cells) =>
      headers.map((_, index) => (cells[index] ?? "").trim()),
    ),
  };
}

/**
 * Position of the first column whose header equals `name` exactly.
 * @param headers the table headers
 * @param name the header name to look for
 * @returns its index, or -1 when the column is absent
 */
export function columnIndex(headers: string[], name: string): number {
  return headers.indexOf(name);
}

/** Which CSV column fills each imported field; "" means "not mapped". */
export interface UserImportMapping {
  /** Header with the participant alias. */
  alias: string;
  /** Header with the participant name. */
  name: string;
  /** Header with the participation mode ("Presencial"/"Virtual"/enum). */
  mode?: string;
  /** Header with the email; transient, never stored. */
  email?: string;
  /** Mode applied to every row when no mode column is mapped. */
  modeDefault?: string;
}

/** Header patterns that preselect the import columns; the organizer can change them. */
const ALIAS_PATTERN = /nickname|alias|usuario/i;
const NAME_PATTERN = /nombre/i;
const NAME_EXCLUDE = /institucion|trabaja/i;
const MODE_PATTERN = /modalidad/i;
const EMAIL_PATTERN = /correo|e-?mail/i;

/**
 * Best-guess column for each import field from the header names
 * (Google-Forms style). Returns "" when nothing matches; the modal lets the
 * organizer fix any guess.
 *
 * @param headers the trimmed CSV headers
 * @returns the guessed column per field
 */
export function guessUserColumns(headers: string[]): {
  alias: string;
  name: string;
  email: string;
  mode: string;
} {
  // Match against accent-stripped, lowercased text so "institución" is
  // excluded and "Correo" matches "correo electrónico".
  const fold = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const first = (pattern: RegExp, exclude?: RegExp) =>
    headers.find(
      (header) => pattern.test(fold(header)) && !exclude?.test(fold(header)),
    ) ?? "";
  return {
    alias: first(ALIAS_PATTERN),
    name: first(NAME_PATTERN, NAME_EXCLUDE),
    email: first(EMAIL_PATTERN),
    mode: first(MODE_PATTERN),
  };
}

/**
 * A cell of a CSV to open in a spreadsheet. Emails come from a public form:
 * one that starts like a formula would run next to the passwords.
 */
export function quoteCsv(value: string): string {
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}
