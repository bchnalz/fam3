import { describe, expect, it } from "vitest";
import { generateFamilyCode, normalizeFamilyCode } from "../family-code";

const fixed = (bytes: number[]) => () => new Uint8Array(bytes);

describe("family codes", () => {
  it("has the FAM-XXXX-XXX shape", () => {
    expect(generateFamilyCode()).toMatch(/^FAM-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{3}$/);
  });

  it("round-trips through normalisation", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateFamilyCode();
      expect(normalizeFamilyCode(code)).toBe(code);
    }
  });

  it("forgives lower case, spaces, missing dashes and look-alike letters", () => {
    const code = generateFamilyCode(fixed([0, 1, 10, 20, 30, 5]));
    const messy = ` ${code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l")} `;
    expect(normalizeFamilyCode(messy)).toBe(code);
    expect(normalizeFamilyCode(code.replace("FAM-", ""))).toBe(code);
  });

  it("rejects single-character typos", () => {
    const code = generateFamilyCode(fixed([3, 7, 11, 19, 23, 29]));
    const raw = code.replace(/^FAM-|-/g, "");
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let rejected = 0;
    let total = 0;
    for (let i = 0; i < raw.length; i++) {
      for (const ch of alphabet) {
        if (ch === raw[i]) continue;
        total++;
        if (normalizeFamilyCode(raw.slice(0, i) + ch + raw.slice(i + 1)) === null) rejected++;
      }
    }
    expect(rejected / total).toBeGreaterThan(0.95);
  });

  it("rejects codes of the wrong length", () => {
    expect(normalizeFamilyCode("FAM-1234")).toBeNull();
    expect(normalizeFamilyCode("")).toBeNull();
  });
});
