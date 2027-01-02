"use server";

import { demoGuardResult } from "@/lib/auth/demo";
import { requireWritableAuthContext } from "@/lib/services/auth-context";

import { revalidatePath } from "next/cache";
import { parseAccountHolderNames } from "@/lib/business/account-holders";
import {
  getBusinessProfile,
  updateBusiness,
  type UpdateBusinessInput,
} from "@/lib/services/business";

export interface SettingsActionState {
  ok?: boolean;
  error?: string;
  reason?: "demo";
}

function emptyToNull(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

export async function updateBusinessAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const input: UpdateBusinessInput = {
    name: String(formData.get("name") ?? ""),
    type: emptyToNull(String(formData.get("type") ?? "")),
    country: String(formData.get("country") ?? ""),
    currency: String(formData.get("currency") ?? ""),
    size: emptyToNull(String(formData.get("size") ?? "")),
  };

  try {
    // The share form does not edit goals. Carry them through so validation's
    // default [] never wipes them. Holder names come from this form, but an
    // older client that omits the field must not clear a configured list.
    const current = await getBusinessProfile();
    const namesField = formData.get("accountHolderNames");
    await updateBusiness({
      ...input,
      goals: current.goals,
      accountHolderNames:
        namesField === null ? current.accountHolderNames : parseAccountHolderNames(String(namesField)),
    });
    revalidatePath("/settings/business");
    return { ok: true };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Unable to update business settings.",
    };
  }
}