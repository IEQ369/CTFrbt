import { describe, expect, it } from "vitest";
import {
  CsvParseError,
  MAX_CSV_ROWS,
  columnIndex,
  guessUserColumns,
  parseCsv,
  parseCsvTable,
  quoteCsv,
} from "@/lib/csv-import";

describe("parseCsv", () => {
  it("splits simple rows", () => {
    expect(parseCsv("a,b\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps quoted commas and doubled quotes", () => {
    expect(parseCsv('"a,b","say ""hi"""\n')).toEqual([["a,b", 'say "hi"']]);
  });

  it("keeps newlines inside quotes", () => {
    expect(parseCsv('"line1\nline2",x\n')).toEqual([["line1\nline2", "x"]]);
  });

  it("accepts CRLF endings", () => {
    expect(parseCsv("a,b\r\n1,2\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("refuses more than the maximum rows", () => {
    const text = Array.from(
      { length: MAX_CSV_ROWS + 1 },
      (_, index) => `x${index}`,
    ).join("\n");
    expect(() => parseCsv(text)).toThrow(CsvParseError);
  });
});

describe("parseCsvTable", () => {
  it("uses the first row as trimmed headers", () => {
    const table = parseCsvTable(
      "Usuario, Nombre ,Modalidad\nana ,Presencial,\nbeto,Virtual,x ",
    );
    expect(table.headers).toEqual(["Usuario", "Nombre", "Modalidad"]);
    expect(table.rows).toEqual([
      ["ana", "Presencial", ""],
      ["beto", "Virtual", "x"],
    ]);
  });

  it("trims values, pads ragged rows and drops empty ones", () => {
    const table = parseCsvTable("a,b\n\n1,2\n3\n");
    expect(table.rows).toEqual([
      ["1", "2"],
      ["3", ""],
    ]);
  });

  it("refuses content without usable rows", () => {
    expect(() => parseCsvTable("")).toThrow(CsvParseError);
    expect(() => parseCsvTable("\n\n")).toThrow(CsvParseError);
  });
});

describe("columnIndex", () => {
  it("finds the first match and returns -1 when absent", () => {
    expect(columnIndex(["a", "b", "a"], "a")).toBe(0);
    expect(columnIndex(["a", "b"], "z")).toBe(-1);
  });
});

describe("guessUserColumns", () => {
  it("preselects Google-Forms-style columns", () => {
    expect(
      guessUserColumns([
        "Marca temporal",
        "Nickname",
        "Nombre y apellido",
        "Correo electronico",
        "Comprobante de pago (imagen)",
      ]),
    ).toEqual({
      alias: "Nickname",
      name: "Nombre y apellido",
      email: "Correo electronico",
      mode: "",
    });
  });

  it("skips institution-ish columns when guessing the name", () => {
    const guess = guessUserColumns([
      "Nombre de la institución",
      "¿En qué trabaja?",
      "Nombre y apellido",
    ]);
    expect(guess.name).toBe("Nombre y apellido");
  });

  it("matches an accented email header", () => {
    const guess = guessUserColumns([
      "Usuario",
      "Nombre",
      "Dirección de correo electrónico",
    ]);
    expect(guess.email).toBe("Dirección de correo electrónico");
    expect(guess.alias).toBe("Usuario");
  });

  it("matches a mode column", () => {
    expect(guessUserColumns(["Usuario", "Nombre", "Modalidad"]).mode).toBe(
      "Modalidad",
    );
  });

  it("returns empty strings when nothing matches", () => {
    expect(guessUserColumns(["a", "b"])).toEqual({
      alias: "",
      name: "",
      email: "",
      mode: "",
    });
  });
});

describe("quoteCsv", () => {
  it("quotes a cell and keeps formulas from running", () => {
    expect(quoteCsv('ana "la" 1')).toBe('"ana ""la"" 1"');
    expect(quoteCsv("ana@umss.edu")).toBe('"ana@umss.edu"');
    expect(quoteCsv('=HYPERLINK("x")&"@a.b"')).toBe(
      `"'=HYPERLINK(""x"")&""@a.b"""`,
    );
    for (const first of ["+", "-", "@"])
      expect(quoteCsv(`${first}1@a.b`)).toBe(`"'${first}1@a.b"`);
  });
});
