import { describe, expect, it } from "vitest";
import {
  generateTempPassword,
  renderCredentialEmail,
} from "@/lib/credential-email";

describe("generateTempPassword", () => {
  it("produces the requested length from the readable alphabet", () => {
    const password = generateTempPassword();
    expect(password).toHaveLength(12);
    // No 0/O/o/1/l/I: the alphabet stays readable when transcribed by hand.
    expect(password).toMatch(
      /^[ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789]+$/,
    );
  });

  it("does not repeat the same password", () => {
    const seen = new Set(
      Array.from({ length: 20 }, () => generateTempPassword()),
    );
    expect(seen.size).toBe(20);
  });
});

describe("renderCredentialEmail", () => {
  const email = renderCredentialEmail({
    alias: "ana",
    tempPassword: "Abcdef234567",
    siteUrl: "https://ctf.example",
  });

  it("carries the credentials in text and html", () => {
    expect(email.subject).toContain("CTF");
    expect(email.text).toContain("ana");
    expect(email.text).toContain("Abcdef234567");
    expect(email.text).toContain("https://ctf.example");
    expect(email.html).toContain("ana");
    expect(email.html).toContain("Abcdef234567");
  });

  it("says how to change the password, where it can be changed", () => {
    for (const body of [email.text, email.html]) {
      expect(body).toContain("passwd");
      expect(body).not.toContain("/profile");
    }
  });

  it("escapes html-sensitive characters", () => {
    const risky = renderCredentialEmail({
      alias: 'a<b>"&',
      tempPassword: "x",
      siteUrl: "https://ctf.example",
    });
    expect(risky.html).toContain("&lt;b&gt;&quot;&amp;");
    expect(risky.html).not.toContain("<b>");
  });
});
