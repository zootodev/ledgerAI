import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/services/auth-context";
import { getNotificationSummary } from "@/lib/services/notifications";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    return NextResponse.json(await getNotificationSummary(), {
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }
}
