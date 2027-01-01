import { describe, expect, it } from "vitest";
import { maskAskV2History, maskAskV2Text } from "@/lib/ask-v2/privacy";

describe("Ask v2 privacy masking", () => {
  it("masks email addresses and runs of at least eight digits", () => {
    expect(maskAskV2Text("Email ada@example.com, account 12345678, amount 12500")).toBe(
      "Email [email], account [number], amount 12500",
    );
  });

  it("masks sensitive data in every history message without changing roles", () => {
    expect(
      maskAskV2History([
        { role: "user", content: "Contact me at ada@example.com" },
        { role: "assistant", content: "Card 4242424242424242" },
      ]),
    ).toEqual([
      { role: "user", content: "Contact me at [email]" },
      { role: "assistant", content: "Card [number]" },
    ]);
  });
});
