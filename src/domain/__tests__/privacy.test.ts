import { describe, expect, it } from "vitest";
import { accessFor, isLiving, redactPerson } from "../privacy";
import type { PersonNode } from "../types";

const living: PersonNode = {
  id: "p1", treeId: "t1", givenName: "Andi", surname: "Pratama", sex: "L", birthYear: 1992,
  isDeceased: false, birthPlace: "Yogyakarta", domicile: "Jakarta", notes: "Suka memancing", photoUrl: "/a.jpg",
};
const deceased: PersonNode = { ...living, id: "p2", givenName: "Soedarmo", birthYear: 1938, deathYear: 2015, isDeceased: true };

describe("isLiving", () => {
  it("treats people without a death record as living", () => expect(isLiving(living, 2026)).toBe(true));
  it("treats recorded deaths as deceased", () => expect(isLiving(deceased, 2026)).toBe(false));
  it("treats anyone born 110+ years ago as deceased", () => expect(isLiving({ isDeceased: false, birthYear: 1910 }, 2026)).toBe(false));
  it("assumes living when the birth year is unknown", () => expect(isLiving({ isDeceased: false, birthYear: null }, 2026)).toBe(true));
});

describe("redactPerson", () => {
  it("shows everything to members", () => expect(redactPerson(living, "member", 2026)).toEqual(living));

  it("shows linked families only name, photo and birth year of living people", () => {
    const r = redactPerson(living, "linked", 2026);
    expect(r.givenName).toBe("Andi");
    expect(r.birthYear).toBe(1992);
    expect(r.domicile).toBeUndefined();
    expect(r.birthPlace).toBeUndefined();
    expect(r.notes).toBeUndefined();
    expect(r.redacted).toBe(true);
  });

  it("hides living people completely from the public", () => {
    const r = redactPerson(living, "public", 2026);
    expect(r.givenName).toBe("Orang hidup");
    expect(r.surname).toBeUndefined();
    expect(r.birthYear).toBeUndefined();
    expect(r.photoUrl).toBeUndefined();
  });

  it("shares deceased people but never their private notes", () => {
    const r = redactPerson(deceased, "public", 2026);
    expect(r.givenName).toBe("Soedarmo");
    expect(r.notes).toBeNull();
  });
});

describe("accessFor", () => {
  it("ranks membership above links above public", () => {
    const member = new Set(["t1"]);
    const linked = new Set(["t2"]);
    expect(accessFor("t1", member, linked)).toBe("member");
    expect(accessFor("t2", member, linked)).toBe("linked");
    expect(accessFor("t3", member, linked)).toBe("public");
  });
});
