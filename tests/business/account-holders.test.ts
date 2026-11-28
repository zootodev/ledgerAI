import { describe, expect, it } from "vitest";
import {
  parseAccountHolderNames,
  withStatementDefault,
} from "@/lib/business/account-holders";

describe("account holder names", () => {
  it("parses comma and newline input, trimming and deduplicating", () => {
    expect(
      parseAccountHolderNames("Joshua Olufunmilayo\nmary jane, JOSHUA olufunmilayo, ,"),
    ).toEqual(["Joshua Olufunmilayo", "mary jane"]);
  });

  it("defaults from a captured statement name only when the setting is empty", () => {
    expect(withStatementDefault([], [" Joshua Ifeoluwani Olufunmilayo ", null])).toEqual([
      "Joshua Ifeoluwani Olufunmilayo",
    ]);
    expect(withStatementDefault(["Owner"], ["Statement Name"])).toEqual(["Owner"]);
    expect(withStatementDefault([], [null, undefined])).toEqual([]);
  });
});
