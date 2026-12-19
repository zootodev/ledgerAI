import { describe, expect, it } from "vitest";
import {
  displayOwnTransferDirection,
  matchOwnTransfer,
} from "@/lib/review/own-transfer";

const HOLDERS = ["Joshua Ifeoluwani Olufunmilayo", "Olufunmilayo Ifeoluwani"];

describe("own-transfer matcher for committed rows", () => {
  it("matches an inward transfer from an account holder", () => {
    const match = matchOwnTransfer(
      "inward transfer  from joshua ifeoluwani olufunmilayo - moniepoint",
      HOLDERS,
    );

    expect(match).not.toBeNull();
    if (!match) return;
    expect(match.direction).toBe("from");
    expect(match.counterparty).toBe("ifeoluwani joshua olufunmilayo");
    expect(match.matchedHolder).toBe("Joshua Ifeoluwani Olufunmilayo");
    expect(displayOwnTransferDirection("inward transfer from joshua", match.direction)).toBe("from");
  });

  it("matches an outward transfer to an account holder", () => {
    const description =
      "outward transfer Joshua Ifeoluwani Olufunmilayo/902... Opay Digital Services";
    const match = matchOwnTransfer(description, HOLDERS);

    expect(match).not.toBeNull();
    if (!match) return;
    expect(match.counterparty).toContain("joshua");
    expect(match.counterparty).toContain("olufunmilayo");
    expect(match.matchedHolder).toBe("Joshua Ifeoluwani Olufunmilayo");
    expect(displayOwnTransferDirection(description, match.direction)).toBe("to");
  });

  it("matches reordered holder names", () => {
    const match = matchOwnTransfer(
      "Local Funds Transfer Olufunmilayo Joshua Ifeoluwani",
      ["Joshua Ifeoluwani Olufunmilayo"],
    );

    expect(match).toEqual({
      direction: "from",
      counterparty: "ifeoluwani joshua olufunmilayo",
      matchedHolder: "Joshua Ifeoluwani Olufunmilayo",
    });
  });

  it("matches a one-character spelling difference", () => {
    const match = matchOwnTransfer(
      "Inward Transfer Olushola Timlehin Olufunmilayo",
      ["Olushola Timilehin Olufunmilayo"],
    );

    expect(match?.matchedHolder).toBe("Olushola Timilehin Olufunmilayo");
  });

  it("does not match a different person with a shared surname", () => {
    expect(
      matchOwnTransfer("Inward Transfer From Foluke Janet Olufunmilayo", HOLDERS),
    ).toBeNull();
    expect(
      matchOwnTransfer("Transfer from Dare David Olufunmilayo", HOLDERS),
    ).toBeNull();
  });

  it("does not match near-miss names that look similar but are different people", () => {
    expect(
      matchOwnTransfer(
        "Inward Transfer Joshua Oluwaseun Olufunmilayo",
        ["Joshua Ifeoluwani Olufunmilayo"],
      ),
    ).toBeNull();
    expect(
      matchOwnTransfer(
        "Outward Transfer Ifeoluwani Olufunmilayo",
        ["Joshua Ifeoluwani Olufunmilayo"],
      ),
    ).toBeNull();
    expect(
      matchOwnTransfer(
        "Transfer from Joshua Ifeoluwani Olufunmilayo Johnson",
        ["Joshua Ifeoluwani Olufunmilayo"],
      ),
    ).toBeNull();
  });

  it("does not match non-transfer narrations", () => {
    expect(matchOwnTransfer("POS ZOOZ COFFEE 06SEP", HOLDERS)).toBeNull();
    expect(matchOwnTransfer("Airtime purchase 2349018363223", HOLDERS)).toBeNull();
  });

  it("returns null when no holder names are configured", () => {
    expect(
      matchOwnTransfer("inward transfer from joshua ifeoluwani olufunmilayo", []),
    ).toBeNull();
  });
});
