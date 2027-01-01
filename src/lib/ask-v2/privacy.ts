import type { AskV2ConversationMessage } from "@/lib/ask-v2/interpreter";

const EMAIL_ADDRESS = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const LONG_DIGIT_RUN = /\d{8,}/g;

export function maskAskV2Text(text: string): string {
  return text
    .replace(EMAIL_ADDRESS, "[email]")
    .replace(LONG_DIGIT_RUN, "[number]");
}

export function maskAskV2History(
  history: readonly AskV2ConversationMessage[],
): AskV2ConversationMessage[] {
  return history.map(({ role, content }) => ({
    role,
    content: maskAskV2Text(content),
  }));
}
