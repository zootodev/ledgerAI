"use server";

import { demoGuardResult, type DemoBlockedResult } from "@/lib/auth/demo";
import { requireWritableAuthContext } from "@/lib/services/auth-context";

import { revalidatePath } from "next/cache";
import {
  createCategory,
  updateCategory,
  deleteCategory,
} from "@/lib/services/categories";
import type { CategoryInput } from "@/lib/services/categories";

export interface CategoryActionState {
  ok?: boolean;
  error?: string;
  reason?: "demo";
}

function readInput(formData: FormData): CategoryInput {
  return {
    name: String(formData.get("name") ?? ""),
    type: String(formData.get("type") ?? "") as CategoryInput["type"],
  };
}

export async function createCategoryAction(
  _prev: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  try {
    await createCategory(readInput(formData));
    revalidatePath("/transactions");
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unable to save the category." };
  }
}

export async function updateCategoryAction(
  _prev: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const id = String(formData.get("id") ?? "");
  try {
    await updateCategory(id, readInput(formData));
    revalidatePath("/transactions");
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unable to update the category." };
  }
}

export async function deleteCategoryAction(
  formData: FormData,
): Promise<DemoBlockedResult | void> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const id = String(formData.get("id") ?? "");
  await deleteCategory(id);
  revalidatePath("/transactions");
  revalidatePath("/settings");
}