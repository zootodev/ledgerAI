import { describe, expect, it } from "vitest";
import { matchesAccountHolder } from "@/lib/review/names";

describe("account holder matching for own transfers", () => {
  it("ignores word order and one-character spelling differences", () => {
    expect(
      matchesAccountHolder("joshua ifeoluwani olufunmilayo", [
        "Olufunmilayo Joshua Ifeoluwani",
      ]),
    ).toBe(true);
    expect(
      matchesAccountHolder("olufunmilayo olushola timilehin", ["Olushola Timlehin Olufunmilayo"]),
    ).toBe(true);
  });

  it("does not match a different counterparty", () => {
    expect(
      matchesAccountHolder("foluke janet olufunmilayo", ["Joshua Ifeoluwani Olufunmilayo"]),
    ).toBe(false);
  });
});
