"use server";

import { demoGuardResult } from "@/lib/auth/demo";
import { requireWritableAuthContext } from "@/lib/services/auth-context";

import { revalidatePath } from "next/cache";
import { updateOwnProfile } from "@/lib/services/auth";

export interface SettingsActionState {
  ok?: boolean;
  error?: string;
  reason?: "demo";
}

export async function updateProfileAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  try {
    const result = await updateOwnProfile(String(formData.get("name") ?? ""));
    if (!result.ok) return { error: result.error };
    revalidatePath("/settings/profile");
    return { ok: true };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Unable to update your profile.",
    };
  }
}