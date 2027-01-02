"use server";

import { demoGuardResult, type DemoBlockedResult } from "@/lib/auth/demo";
import { requireWritableAuthContext } from "@/lib/services/auth-context";

import { revalidatePath } from "next/cache";
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  confirmTransactionCategory,
  setTransactionCategory,
} from "@/lib/services/transactions";
import type { TransactionInput } from "@/lib/services/transactions";

export interface TransactionActionState {
  ok?: boolean;
  error?: string;
  reason?: "demo";
}

const TRANSACTION_PATHS = ["/transactions", "/income", "/expenses", "/overview"];

function emptyToNull(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

function readInput(formData: FormData): TransactionInput {
  return {
    date: String(formData.get("date") ?? ""),
    description: String(formData.get("description") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    type: String(formData.get("type") ?? "") as TransactionInput["type"],
    accountId: emptyToNull(String(formData.get("accountId") ?? "")),
    categoryId: emptyToNull(String(formData.get("categoryId") ?? "")),
    reference: emptyToNull(String(formData.get("reference") ?? "")),
    notes: emptyToNull(String(formData.get("notes") ?? "")),
  };
}

/** Create a transaction owned by the session business via the service layer. */
export async function createTransactionAction(
  _prev: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  try {
    await createTransaction(readInput(formData));
    TRANSACTION_PATHS.forEach((p) => revalidatePath(p));
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unable to save the transaction." };
  }
}

/** Update a transaction (id + fields) owned by the session business. */
export async function updateTransactionAction(
  _prev: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const id = String(formData.get("id") ?? "");
  try {
    await updateTransaction(id, readInput(formData));
    TRANSACTION_PATHS.forEach((p) => revalidatePath(p));
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unable to update the transaction." };
  }
}

/** Delete a transaction owned by the session business. */
export async function deleteTransactionAction(
  formData: FormData,
): Promise<DemoBlockedResult | void> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const id = String(formData.get("id") ?? "");
  await deleteTransaction(id);
  TRANSACTION_PATHS.forEach((p) => revalidatePath(p));
}

/** Accept the AI's suggested category for a transaction (keeps it, confirms). */
export async function confirmTransactionCategoryAction(
  formData: FormData,
): Promise<TransactionActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const id = String(formData.get("id") ?? "");
  try {
    await confirmTransactionCategory(id);
    TRANSACTION_PATHS.forEach((p) => revalidatePath(p));
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unable to accept the category." };
  }
}

/**
 * Set a transaction's category directly from the review queue ("" clears it).
 * The server re-validates the category for the row's type and business.
 */
export async function setTransactionCategoryAction(
  formData: FormData,
): Promise<TransactionActionState> {
  const demo = await demoGuardResult();
  if (demo) return demo;
  await requireWritableAuthContext();
  const id = String(formData.get("id") ?? "");
  const raw = String(formData.get("categoryId") ?? "").trim();
  try {
    await setTransactionCategory(id, raw === "" ? null : raw);
    TRANSACTION_PATHS.forEach((p) => revalidatePath(p));
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unable to update the category." };
  }
}