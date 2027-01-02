"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Check,
  FileUp,
  Info,
  RefreshCcw,
  SlidersHorizontal,
  UploadCloud,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/use-toast";
import {
  showActionFailureNotice,
  showDemoActionNotice,
} from "@/components/ui/demo-action-notice";
import { WizardStepper } from "@/components/import/import-stepper";
import { ImportSummaryCards } from "@/components/import/import-summary-cards";
import { ImportRowsTable } from "@/components/import/import-rows-table";
import { ImportHistory } from "@/components/import/import-history";
import { ImportExceptions } from "@/components/import/import-exceptions";
import {
  MAX_IMPORT_FILE_BYTES,
  IMPORT_FIELDS,
  type ColumnMapping,
  type ImportRowType,
  type ImportSection,
  type ParsedImportFile,
  type ImportFileFormat,
  type RawImportRow,
  type StatementPeriod,
} from "@/lib/import/types";
import {
  parseCsv,
  parseXlsx,
  detectColumns,
  validateMapping,
  prepareImport,
  tagDuplicates,
  categorizeImportRows,
  buildImportPreview,
  shouldIncludeByDefault,
  filterPreviewRows,
  countByView,
  summarizeStatementPeriod,
  periodsOverlap,
  IMPORT_REVIEW_VIEWS,
  IMPORT_REVIEW_VIEW_LABELS,
  type BuiltPreview,
  type ImportReviewView,
} from "@/lib/import/index";
import type { ImportCategoryOption } from "@/lib/import/types";
import {
  IMPORT_DRAFT_VERSION,
  parseDraft,
  serializeDraft,
  parseMappingMemo,
  serializeMappingMemo,
  parseAccountMemo,
  serializeAccountMemo,
  claimImportOwner,
  draftKey,
  accountKey,
  mappingKey,
  draftMatchesFile,
  readStorage,
  writeStorage,
  removeStorage,
  sessionStore,
  localStore,
  type ImportDraft,
} from "@/lib/import/draft";
import {
  getImportFingerprintsAction,
  commitImportAction,
  parsePdfImportAction,
  getExistingDateRangeAction,
} from "@/lib/actions/imports";
import { getCategoryRulesAction } from "@/lib/actions/rules";
import type { CategoryRuleDto } from "@/types";
import type { AccountServiceData } from "@/lib/services/accounts";
import type { CategoryServiceData } from "@/lib/services/categories";
import type { ImportHistoryItem, ImportCommitServiceResult } from "@/lib/services/imports";
import { countPhrase } from "@/lib/utils/pluralise";
import { formatIsoDate } from "@/lib/utils/dates";

export interface ImportWizardProps {
  accounts: AccountServiceData[];
  categories: CategoryServiceData[];
  histories: ImportHistoryItem[];
  currency: string;
  businessId: string;
  userName?: string;
  userEmail: string;
  businessName: string;
  demo: boolean;
  onSignOut?: () => void;
}

const STEPS = [
  { id: 1, label: "Upload" },
  { id: 2, label: "Columns" },
  { id: 3, label: "Review" },
  { id: 4, label: "Import" },
];

const MAPPING_FIELDS: { field: (typeof IMPORT_FIELDS)[number]; label: string; required?: boolean }[] = [
  { field: "date", label: "Date", required: true },
  { field: "description", label: "Description", required: true },
  { field: "amount", label: "Amount (single column)" },
  { field: "debit", label: "Debit / money out" },
  { field: "credit", label: "Credit / money in" },
  { field: "balance", label: "Balance (for checking)" },
  { field: "reference", label: "Reference" },
  { field: "type", label: "Type column" },
  { field: "category", label: "Category column" },
];

/** Format an ISO day for display, or "Not stated" when absent. */
function formatDay(iso: string | null): string {
  return iso ? formatIsoDate(iso) : "Not stated";
}

/** Draft/selection maps round-trip through JSON with string keys. */
function toNumericBoolMap(source: Record<string, boolean>): Record<number, boolean> {
  const out: Record<number, boolean> = {};
  for (const [key, value] of Object.entries(source)) out[Number(key)] = value;
  return out;
}

function toNumericStringMap(source: Record<string, string>): Record<number, string> {
  const out: Record<number, string> = {};
  for (const [key, value] of Object.entries(source)) out[Number(key)] = value;
  return out;
}

export function ImportWizard({
  accounts,
  categories,
  histories,
  currency,
  businessId,
  userName,
  userEmail,
  businessName,
  demo,
  onSignOut,
}: ImportWizardProps) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [step, setStep] = React.useState(1);
  const [working, setWorking] = React.useState(false);
  const [committing, setCommitting] = React.useState(false);

  const [file, setFile] = React.useState<File | null>(null);
  const [parsed, setParsed] = React.useState<ParsedImportFile | null>(null);
  const [mapping, setMapping] = React.useState<ColumnMapping>({});
  const [preview, setPreview] = React.useState<BuiltPreview | null>(null);
  const [sections, setSections] = React.useState<ImportSection[]>([]);
  const [selectedSectionId, setSelectedSectionId] = React.useState<string | null>(null);
  const [acknowledged, setAcknowledged] = React.useState(false);
  const [typeOverrides, setTypeOverrides] = React.useState<Record<number, ImportRowType>>({});
  const [existing, setExisting] = React.useState<string[]>([]);
  const [rules, setRules] = React.useState<CategoryRuleDto[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [selections, setSelections] = React.useState<Record<number, boolean>>({});
  const [overrides, setOverrides] = React.useState<Record<number, string>>({});
  const [accountId, setAccountId] = React.useState("");
  const [view, setView] = React.useState<ImportReviewView>("all");
  const [bulkCategory, setBulkCategory] = React.useState("");
  const [existingRange, setExistingRange] = React.useState<StatementPeriod | null>(null);
  const [lastResult, setLastResult] = React.useState<ImportCommitServiceResult | null>(null);
  const [resumable, setResumable] = React.useState<ImportDraft | null>(null);

  const buildPreviewFor = React.useCallback(
    async (
      p: ParsedImportFile,
      m: ColumnMapping,
      fps: string[],
      businessRules: CategoryRuleDto[],
      sectionId: string | null,
    ): Promise<BuiltPreview> => {
      // Shared with the server commit: sections, reconciliation, transfer
      // detection and direction are all derived the same way in both places.
      const prepared = prepareImport(p, m, {
        selectedSectionId: sectionId,
        holderName: userName ?? null,
        businessName,
      });
      const tags = tagDuplicates(prepared.rows, new Set(fps));
      const categoryOptions: ImportCategoryOption[] = categories.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
      }));
      const suggestions = await categorizeImportRows(prepared.rows, {
        businessRules,
        categoryOptions,
      });
      return buildImportPreview(
        prepared.rows,
        suggestions,
        tags,
        prepared.reconciliation,
      );
    },
    [categories, userName, businessName],
  );

  const applyDefaults = React.useCallback((built: BuiltPreview): Record<number, boolean> => {
    const next: Record<number, boolean> = {};
    for (const row of built.rows) {
      if (shouldIncludeByDefault(row)) next[row.rowIndex] = true;
    }
    return next;
  }, []);

  // Restore pointers to any unfinished review and the last-used account. The
  // draft is deliberately NOT auto-applied: the user re-selects the file and
  // we match it, so the wrong statement can never be silently resumed. The
  // read runs in a microtask callback (not synchronously) to avoid a cascading
  // render on mount, and is skipped after unmount.
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      // Phase 5: claim the caches for this business first — a different
      // business's leftovers on a shared browser are purged before we read,
      // and expired drafts/hints are dropped outright rather than resumed.
      claimImportOwner(localStore(), sessionStore(), businessId);
      const draftRaw = readStorage(sessionStore(), draftKey(businessId));
      const draft = parseDraft(draftRaw);
      if (!draft && draftRaw) removeStorage(sessionStore(), draftKey(businessId));
      const accountRaw = readStorage(localStore(), accountKey(businessId));
      const rememberedAccount = parseAccountMemo(accountRaw);
      if (!rememberedAccount && accountRaw) {
        removeStorage(localStore(), accountKey(businessId));
      }
      if (cancelled) return;
      if (draft) setResumable(draft);
      if (rememberedAccount && accounts.some((a) => a.id === rememberedAccount)) {
        setAccountId(rememberedAccount);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [businessId, accounts]);

  // Autosave the review decisions so a refresh/accidental navigation does not
  // discard mapping + per-row choices. Only non-sensitive decisions are kept.
  React.useEffect(() => {
    if (!parsed || step < 2) return;
    const draft: ImportDraft = {
      v: IMPORT_DRAFT_VERSION,
      fileName: parsed.fileName,
      fileSize: file?.size ?? 0,
      fileLastModified: file?.lastModified ?? 0,
      fileType: parsed.fileType,
      mapping,
      accountId,
      step,
      selections: Object.fromEntries(Object.entries(selections)),
      overrides: Object.fromEntries(Object.entries(overrides)),
      savedAt: new Date().toISOString(),
    };
    writeStorage(sessionStore(), draftKey(businessId), serializeDraft(draft));
  }, [parsed, file, step, mapping, accountId, selections, overrides, businessId]);

  // Resolve the already-recorded date span when the user reaches confirmation,
  // for the overlapping-statement-period warning.
  React.useEffect(() => {
    if (step !== 4) return;
    let cancelled = false;
    void (async () => {
      const range = await getExistingDateRangeAction(accountId || null);
      if (!cancelled) setExistingRange(range);
    })();
    return () => {
      cancelled = true;
    };
  }, [step, accountId]);

  const clearDraft = React.useCallback(() => {
    removeStorage(sessionStore(), draftKey(businessId));
    setResumable(null);
  }, [businessId]);

  const handleFile = React.useCallback(
    async (next: File) => {
      if (working) return;
      setParseError(null);
      setWorking(true);
      try {
        const ext = next.name.split(".").pop()?.toLowerCase() ?? "";
        if (ext !== "csv" && ext !== "xlsx" && ext !== "pdf") {
          setParseError("Unsupported file type. Upload a .csv, .xlsx or .pdf statement.");
          return;
        }
        if (next.size > MAX_IMPORT_FILE_BYTES) {
          setParseError("This file is larger than 5 MB. Split it and try again.");
          return;
        }
        if (next.size === 0) {
          setParseError("This file is empty.");
          return;
        }

        let headers: string[];
        let rows: RawImportRow[];
        let fileSections: ImportSection[] = [];
        let statement: ParsedImportFile["statement"];
        let bank: string | null = null;
        if (ext === "pdf") {
          // The positioned PDF extractor is Node-only: the PDF is read by the
          // server action, while CSV/XLSX stay on-device. Commit re-parses
          // these same bytes server-side before anything is written.
          const fd = new FormData();
          fd.set("file", next);
          const res = await parsePdfImportAction(fd);
          if (!res.ok || !res.headers || !res.rows) {
            if (showDemoActionNotice(res)) return;
            setParseError(res.error ?? "This PDF could not be read.");
            return;
          }
          headers = res.headers;
          rows = res.rows;
          fileSections = res.sections ?? [];
          statement = res.statement;
          bank = res.bank ?? null;
        } else {
          const arrayBuffer = await next.arrayBuffer();
          const raw =
            ext === "csv"
              ? parseCsv(new TextDecoder("utf-8").decode(arrayBuffer).replace(/^\uFEFF/, ""))
              : parseXlsx(arrayBuffer);
          if (raw.headers.length === 0 || raw.rows.length === 0) {
            setParseError(
              "No data rows found. The first row must be a header and there must be at least one data row.",
            );
            return;
          }
          headers = raw.headers;
          rows = raw.rows;
        }

        const file: ParsedImportFile = {
          fileName: next.name,
          fileType: ext as ImportFileFormat,
          headers,
          rows,
          sections: fileSections,
          statement,
          bank,
        };

        const detected = detectColumns(file.headers);
        const fps = await getImportFingerprintsAction();
        const businessRules = await getCategoryRulesAction();

        // Prefer a remembered mapping for this exact header set, but only when
        // it still validates against the file (server re-validates at commit).
        const remembered = parseMappingMemo(
          readStorage(localStore(), mappingKey(businessId, file.headers)),
        );
        const rememberedValid =
          remembered && validateMapping(remembered, file.headers).length === 0;

        // Resume the same file's earlier review, if one was saved.
        const resume =
          resumable && draftMatchesFile(resumable, next) ? resumable : null;

        let nextMapping: ColumnMapping = rememberedValid ? remembered : detected;
        if (resume && Object.keys(resume.mapping).length > 0) {
          nextMapping = resume.mapping;
        }

        const initialSectionId =
          fileSections.find((section) => section.isDefault)?.id ??
          fileSections[0]?.id ??
          null;

        setFile(next);
        setParsed(file);
        setMapping(nextMapping);
        setSections(fileSections);
        setSelectedSectionId(initialSectionId);
        setAcknowledged(false);
        setTypeOverrides({});
        setExisting(fps);
        setRules(businessRules);

        const built = await buildPreviewFor(
          file,
          nextMapping,
          fps,
          businessRules,
          initialSectionId,
        );
        setPreview(built);

        if (resume) {
          setSelections(toNumericBoolMap(resume.selections));
          setOverrides(toNumericStringMap(resume.overrides));
          if (resume.accountId && accounts.some((a) => a.id === resume.accountId)) {
            setAccountId(resume.accountId);
          }
          setStep(Math.min(Math.max(resume.step, 2), 4));
          clearDraft();
          toast.info({
            title: "Review restored",
            description: `Picked up where you left off with ${resume.fileName}.`,
          });
        } else {
          setSelections(applyDefaults(built));
          setOverrides({});
          setStep(2);
        }
        setView("all");
        setBulkCategory("");
      } catch (e) {
        setParseError(e instanceof Error ? e.message : "This file could not be parsed.");
      } finally {
        setWorking(false);
      }
    },
    [
      buildPreviewFor,
      applyDefaults,
      working,
      businessId,
      resumable,
      accounts,
      clearDraft,
      toast,
    ],
  );

  const changeMapping = React.useCallback(
    async (field: keyof ColumnMapping, value: string) => {
      if (!parsed) return;
      const next: ColumnMapping = { ...mapping, [field]: value === "" ? undefined : value };
      if (field === "amount") {
        next.debit = undefined;
        next.credit = undefined;
      }
      if (field === "debit" || field === "credit") {
        next.amount = undefined;
      }
      setMapping(next);
      setWorking(true);
      try {
        const built = await buildPreviewFor(
          parsed,
          next,
          existing,
          rules,
          selectedSectionId,
        );
        setPreview(built);
        setSelections(applyDefaults(built));
        setOverrides({});
        setTypeOverrides({});
        setAcknowledged(false);
      } finally {
        setWorking(false);
      }
    },
    [
      parsed,
      mapping,
      existing,
      rules,
      selectedSectionId,
      buildPreviewFor,
      applyDefaults,
    ],
  );

  const changeSection = React.useCallback(
    async (sectionId: string) => {
      if (!parsed || sectionId === selectedSectionId) return;
      setWorking(true);
      setParseError(null);
      try {
        const built = await buildPreviewFor(
          parsed,
          mapping,
          existing,
          rules,
          sectionId,
        );
        setSelectedSectionId(sectionId);
        setPreview(built);
        setSelections(applyDefaults(built));
        setOverrides({});
        setTypeOverrides({});
        setAcknowledged(false);
      } catch (e) {
        setParseError(
          e instanceof Error ? e.message : "This section could not be prepared.",
        );
      } finally {
        setWorking(false);
      }
    },
    [
      parsed,
      mapping,
      existing,
      rules,
      selectedSectionId,
      buildPreviewFor,
      applyDefaults,
    ],
  );

  const reset = React.useCallback(() => {
    setStep(1);
    setFile(null);
    setParsed(null);
    setMapping({});
    setPreview(null);
    setSections([]);
    setSelectedSectionId(null);
    setAcknowledged(false);
    setTypeOverrides({});
    setExisting([]);
    setRules([]);
    setParseError(null);
    setSelections({});
    setOverrides({});
    setAccountId("");
    setView("all");
    setBulkCategory("");
    setExistingRange(null);
    setLastResult(null);
    clearDraft();
  }, [clearDraft]);

  const handleCommit = async () => {
    if (!parsed || !preview) return;
    if (preview.summary.requiresAcknowledgement && !acknowledged) {
      toast.error({
        title: "Review before importing",
        description:
          preview.summary.acknowledgementMessage ??
          "The statement totals do not match the parsed rows. Tick the acknowledgement first.",
      });
      return;
    }
    setCommitting(true);
    try {
      const fd = new FormData();
      if (!file) {
        toast.error({ title: "Import failed", description: "Choose the file again and retry." });
        return;
      }
      fd.set("file", file);
      fd.set("fileName", parsed.fileName);
      fd.set("fileType", parsed.fileType);
      fd.set("mapping", JSON.stringify(mapping));
      fd.set("accountId", accountId);
      if (selectedSectionId) fd.set("sectionId", selectedSectionId);
      if (acknowledged) fd.set("acknowledgeReconciliation", "true");
      fd.set(
        "selections",
        JSON.stringify(
          preview.rows.map((row) => ({
            rowIndex: row.rowIndex,
            include: !!selections[row.rowIndex],
            importAnyway:
              !!selections[row.rowIndex] && row.duplicate === "duplicate_existing",
            categoryId: overrides[row.rowIndex] ?? null,
            typeOverride:
              row.type === "transfer" ? typeOverrides[row.rowIndex] ?? null : null,
          })),
        ),
      );

      const res = await commitImportAction({}, fd);
      if (res.ok && res.result) {
        // Remember this format + account for next time (wrapped with a
        // bounded saved-at timestamp), and drop the draft now that it has
        // been committed.
        writeStorage(
          localStore(),
          mappingKey(businessId, parsed.headers),
          serializeMappingMemo(mapping),
        );
        writeStorage(
          localStore(),
          accountKey(businessId),
          serializeAccountMemo(accountId),
        );
        clearDraft();

        const skipped =
          res.result.existingDuplicates + res.result.inFileDuplicates;
        const title =
          res.result.imported === 0 && skipped > 0
            ? `${res.result.imported} imported · ${skipped} skipped as duplicates`
            : `${res.result.imported} of ${countPhrase(res.result.total, "row")} imported`;
        toast.success({
          title,
          description: <ImportSuccessDescription result={res.result} />,
        });
        router.refresh();
        setLastResult(res.result);
        setStep(1);
      } else {
        showActionFailureNotice(res, "Import failed");
      }
    } catch (e) {
      toast.error({ title: "Import failed", description: e instanceof Error ? e.message : "Please try again." });
    } finally {
      setCommitting(false);
    }
  };

  const mappingIssues = parsed ? validateMapping(mapping, parsed.headers) : [];
  const includeCount = preview
    ? Object.values(selections).filter(Boolean).length
    : 0;

  const period = preview ? summarizeStatementPeriod(preview.rows) : null;
  const viewCounts = preview ? countByView(preview.rows) : null;
  const visibleRows = React.useMemo(
    () => (preview ? filterPreviewRows(preview.rows, view) : []),
    [preview, view],
  );
  const overlap =
    step === 4 && period && existingRange ? periodsOverlap(period, existingRange) : false;
  const overrideCount = Object.keys(overrides).length;

  const applyBulkCategory = () => {
    if (!preview || !bulkCategory) return;
    const category = categories.find((c) => c.id === bulkCategory);
    if (!category) return;
    setOverrides((prev) => {
      const next = { ...prev };
      for (const row of preview.rows) {
        if (!selections[row.rowIndex]) continue;
        if (row.type !== category.type) continue;
        next[row.rowIndex] = category.id;
      }
      return next;
    });
  };

  return (
    <AppShell
      onSignOut={onSignOut}
      demo={demo}
      header={{
        title: "Import",
        user: userName ? { name: userName, email: userEmail } : null,
      }}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Import transactions
            </h1>
            <p className="mt-1 text-muted">
              Bring in a CSV, Excel or PDF bank statement · {businessName}
            </p>
          </div>
          {!lastResult && step > 1 && (
            <Button variant="outline" size="sm" onClick={reset} leftIcon={<RefreshCcw className="h-3.5 w-3.5" />}>
              Start over
            </Button>
          )}
        </div>

        {lastResult ? (
          <ImportCompletePanel
            result={lastResult}
            onStartOver={() => {
              setLastResult(null);
              reset();
            }}
          />
        ) : (
          <>
            <WizardStepper steps={STEPS} current={step} />

        {/* ------------------------------------------------------------------ */}
        {/* Step 1 · Upload                                                    */}
        {/* ------------------------------------------------------------------ */}
        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileUp className="h-4 w-4 text-subtle" aria-hidden="true" />
                Choose a statement file
              </CardTitle>
              <CardDescription>
                Supported: .csv, .xlsx (Excel, or Google Sheets downloaded as
                .xlsx) and .pdf. Files up to 5 MB.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {resumable && (
                <div className="mb-4">
                  <Alert
                    tone="info"
                    title="Unfinished review found"
                    onDismiss={clearDraft}
                  >
                    <p>
                      You were reviewing <span className="font-medium">{resumable.fileName}</span>.
                      Choose the same file again to pick up where you left off.
                    </p>
                  </Alert>
                </div>
              )}
              {/* The drop target stays a plain element; the keyboard- and
                  click-accessible affordance is the real "Browse files"
                  button inside it (a div with role="button" could not be
                  triggered by Enter/Space in every browser). */}
              <div
                onDragOver={(e) => {
                  if (working) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                }}
                onDrop={(e) => {
                  if (working) return;
                  e.preventDefault();
                  const next = e.dataTransfer.files?.[0];
                  if (next) void handleFile(next);
                }}
                className={`flex flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-border-strong bg-surface-subtle/30 px-6 py-12 text-center transition-colors ${
                  working
                    ? "opacity-80"
                    : "hover:border-brand/50 hover:bg-brand-soft/20"
                }`}
              >
                {working ? (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
                      <Spinner className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <p className="font-medium text-foreground">
                      Reading your statement…
                    </p>
                    <p className="text-sm text-muted">
                      Parsing the file on our server. This usually takes a few
                      seconds.
                    </p>
                  </>
                ) : (
                  <>
                    <div
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          inputRef.current?.click();
                        }
                      }}
                      className={`flex flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-border-strong bg-surface-subtle/30 px-6 py-12 text-center transition-colors cursor-pointer ${
                        working
                          ? "opacity-80"
                          : "hover:border-brand/50 hover:bg-brand-soft/20"
                      }`}
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
                        <UploadCloud className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <p className="font-medium text-foreground">
                        Drop a statement file here
                      </p>
                      <p className="text-sm text-muted">
                        Statements from Moniepoint, OPay, Kuda, GTBank, Access and
                        similar exports work best. Column names are detected
                        automatically and can be corrected next.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => inputRef.current?.click()}
                      leftIcon={<FileUp className="h-4 w-4" aria-hidden="true" />}
                      className="mt-2"
                    >
                      Browse files
                    </Button>
                  </>
                )}
                <input
                  ref={inputRef}
                  id="import-file"
                  type="file"
                  accept=".csv,.xlsx,.pdf"
                  className="sr-only"
                  aria-label="Choose a CSV, XLSX or PDF file to import"
                  onChange={(e) => {
                    const next = e.currentTarget.files?.[0];
                    if (next) void handleFile(next);
                    e.currentTarget.value = "";
                  }}
                />
              </div>

              <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                The file stays between your browser and our server. CSV and Excel files are read on your device. PDF statements are read on our server to build this preview. Nothing is saved until you confirm the import.
              </p>

              {parseError && (
                <div className="mt-4">
                  <Alert tone="danger" title="Could not read this file" onDismiss={() => setParseError(null)}>
                    {parseError}
                  </Alert>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* Step 2 · Map columns                                               */}
        {/* ------------------------------------------------------------------ */}
        {step === 2 && parsed && (
          <Card>
            <CardHeader>
              <CardTitle>Map columns</CardTitle>
              <CardDescription>
                Match your file&apos;s columns to LedgerAI fields. Date and Description are
                required; the amount can be a single Amount column or a Debit/Credit pair.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {mappingIssues.length > 0 && (
                <Alert tone="danger" title="The mapping is incomplete">
                  <ul className="list-disc pl-4">
                    {mappingIssues.map((issue) => (
                      <li key={issue.field}>{issue.message}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {MAPPING_FIELDS.map(({ field, label, required }) => (
                  <Field key={field} label={label} required={required}>
                    <Select
                      value={mapping[field] ?? ""}
                      onChange={(e) => void changeMapping(field, e.target.value)}
                      aria-label={`Map the ${label} field`}
                    >
                      <option value="">Not mapped</option>
                      {parsed.headers
                        .filter((h) => h.trim() !== "")
                        .map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                    </Select>
                  </Field>
                ))}
              </div>

              {sections.length > 1 && (
                <div className="rounded-field border border-border bg-surface-subtle/40 p-4">
                  <Field label="Statement section">
                    <Select
                      value={selectedSectionId ?? ""}
                      disabled={working}
                      onChange={(e) => void changeSection(e.target.value)}
                      aria-label="Choose the statement section to import"
                    >
                      {sections.map((section) => (
                        <option key={section.id} value={section.id}>
                          {section.label} · {countPhrase(section.rowCount, "row")}
                          {section.isDefault ? " (main)" : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <p className="mt-2 text-xs text-muted">
                    This PDF has more than one account/table. Only the selected section is
                    imported, so a transfer mirrored in the other section is never duplicated.
                  </p>
                </div>
              )}

              {parsed.rows.length > 0 && (
                <AliveSample parsed={parsed} mapping={mapping} />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-sm text-muted">
                  {parsed.rows.length} data {parsed.rows.length === 1 ? "row" : "rows"} detected in{" "}
                  {parsed.fileName}.
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={reset}>
                    Cancel
                  </Button>
                  <Button
                    disabled={mappingIssues.length > 0 || working}
                    loading={working}
                    onClick={() => setStep(3)}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Review rows
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* Step 3 · Review                                                     */}
        {/* ------------------------------------------------------------------ */}
        {step === 3 && preview && parsed && (
          <Card>
            <CardHeader>
              <CardTitle>Review imported rows</CardTitle>
              <CardDescription>
                Rows ready to import are included. Duplicates stay out until you
                choose &quot;Import anyway&quot;. Category corrections are
                remembered for next time.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ImportSummaryCards summary={preview.summary} />

              {preview.summary.hasReconciliation && preview.reconciliation && (
                preview.summary.reconciled ? (
                  <Alert tone="success" title="Statement balances match">
                    <p>
                      {preview.summary.reconcileChecked > 0 &&
                        `${countPhrase(preview.summary.reconcileChecked, "balance check")} verified. `}
                      Opening {preview.reconciliation.openingBalance ?? "not stated"} + credits −
                      debits = closing {preview.reconciliation.closingBalance ?? "not stated"}.
                      {preview.summary.headerMismatches === 0 &&
                        " The statement header totals and row counts also match."}
                    </p>
                  </Alert>
                ) : (
                  <Alert
                    tone="warning"
                    title="The statement totals do not match the parsed rows"
                  >
                    <p>
                      {preview.summary.acknowledgementMessage ??
                        `Parsed ${preview.reconciliation.parsedTotals.count} rows / totals differ. Review before importing.`}
                    </p>
                    {preview.summary.reconcileMismatches > 0 && (
                      <p className="mt-2">
                        The running balance stops adding up for{" "}
                        {countPhrase(preview.summary.reconcileMismatches, "row")}. The rows and
                        amounts below are unchanged. Use the &quot;Doesn&apos;t reconcile&quot;
                        filter to see them.
                      </p>
                    )}
                    {(preview.summary.headerMismatches ?? 0) > 0 && (
                      <p className="mt-2">
                        Header figures that differ:{" "}
                        {preview.reconciliation.headerChecks
                          .filter((check) => !check.ok)
                          .map((check) => check.label)
                          .join(", ")}
                        .
                      </p>
                    )}
                  </Alert>
                )
              )}

              {preview.summary.requiresAcknowledgement && (
                <label className="flex items-start gap-2 rounded-field border border-warning/40 bg-warning/5 p-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-warning"
                    checked={acknowledged}
                    onChange={(e) => setAcknowledged(e.target.checked)}
                  />
                  <span>
                    I reviewed the mismatch and want to import the parsed rows anyway.
                    <span className="mt-0.5 block text-xs text-muted">
                      One-click import stays disabled until this is acknowledged.
                    </span>
                  </span>
                </label>
              )}

              {preview.summary.needsReview > 0 && (
                <Alert tone="warning" title="Some categories need a look">
                  {countPhrase(preview.summary.needsReview, "row", { verb: ["has", "have"] })} a
                  weak category match. Change the category in the table below, or leave it and
                  the fallback category (Other / Other Income) is used.
                </Alert>
              )}

              {period && (period.from || period.to) && (
                <p className="text-sm text-muted">
                  Statement period:{" "}
                  <span className="font-medium text-foreground">
                    {formatDay(period.from)} – {formatDay(period.to)}
                  </span>
                </p>
              )}

              {viewCounts && (
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="group"
                  aria-label="Filter rows by status"
                >
                  {IMPORT_REVIEW_VIEWS.filter((option) => {
                    // Only offer the reconciliation filter when the file
                    // actually carried balances worth checking.
                    if (option === "unreconciled" && !preview.summary.hasBalances) return false;
                    return true;
                  }).map((option) => (
                    <Button
                      key={option}
                      variant={view === option ? "secondary" : "outline"}
                      size="sm"
                      aria-pressed={view === option}
                      disabled={option !== "all" && viewCounts[option] === 0}
                      onClick={() => setView(option)}
                    >
                      {IMPORT_REVIEW_VIEW_LABELS[option]} ({viewCounts[option]})
                    </Button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="w-56"
                  aria-label="Choose a category to apply to selected rows"
                >
                  <option value="">Set category for selected…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!bulkCategory || includeCount === 0}
                  onClick={applyBulkCategory}
                  leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                >
                  Apply to selected rows
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={overrideCount === 0}
                  onClick={() => setOverrides({})}
                >
                  Reset categories{overrideCount > 0 ? ` (${overrideCount})` : ""}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted tabular-nums">
                  {includeCount} of {preview.rows.length} rows selected
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={preview.summary.readyToImport === 0}
                    onClick={() => {
                      const next: Record<number, boolean> = {};
                      for (const row of preview.rows) {
                        if (shouldIncludeByDefault(row)) next[row.rowIndex] = true;
                      }
                      setSelections(next);
                    }}
                  >
                    Select all ready
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelections({})}
                  >
                    Clear
                  </Button>
                </div>
              </div>

              {preview.summary.readyToImport === 0 && (
                <p className="text-sm text-muted">
                  No new rows. Use &quot;Import anyway&quot; on duplicates.
                </p>
              )}

              {working ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-10 animate-pulse rounded-field bg-surface-subtle"
                    />
                  ))}
                </div>
              ) : visibleRows.length === 0 ? (
                <p className="rounded-field border border-border bg-surface-subtle/40 px-3 py-6 text-center text-sm text-muted">
                  No rows match this filter.
                </p>
              ) : (
                <ImportRowsTable
                  rows={visibleRows}
                  currency={currency}
                  categories={categories}
                  selections={selections}
                  categoryOverrides={overrides}
                  typeOverrides={typeOverrides}
                  onToggle={(rowIndex, include) =>
                    setSelections((prev) => ({ ...prev, [rowIndex]: include }))
                  }
                  onCategoryChange={(rowIndex, categoryId) =>
                    setOverrides((prev) => ({ ...prev, [rowIndex]: categoryId }))
                  }
                  onTypeOverride={(rowIndex, type) =>
                    setTypeOverrides((prev) => {
                      const next = { ...prev };
                      if (type === null) delete next[rowIndex];
                      else next[rowIndex] = type;
                      return next;
                    })
                  }
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-sm text-muted">
                  {preview.summary.invalid > 0 &&
                    `${countPhrase(preview.summary.invalid, "invalid row")} cannot be imported.`}
                  {preview.summary.invalid > 0 && preview.summary.skipped > 0 && " "}
                  {preview.summary.skipped > 0 &&
                    `${countPhrase(preview.summary.skipped, "row")} set aside as not a transaction.`}
                  {preview.summary.invalid === 0 &&
                    preview.summary.skipped === 0 &&
                    "Every row in this file looks like a transaction."}
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={reset} disabled={committing}>
                    Cancel import
                  </Button>
                  <Button variant="ghost" onClick={() => setStep(2)} leftIcon={<ArrowLeft className="h-4 w-4" />}>
                    Back
                  </Button>
                  <Button
                    disabled={
                      includeCount === 0 ||
                      (preview.summary.requiresAcknowledgement && !acknowledged)
                    }
                    onClick={() => setStep(4)}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Continue
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* Step 4 · Confirm import                                             */}
        {/* ------------------------------------------------------------------ */}
        {step === 4 && preview && parsed && (
          <Card>
            <CardHeader>
              <CardTitle>Confirm import</CardTitle>
              <CardDescription>
                {parsed.fileName} · {countPhrase(includeCount, "row")} to import.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ImportSummaryCards summary={preview.summary} />

              {period && (period.from || period.to) && (
                <p className="text-sm text-muted">
                  Statement period:{" "}
                  <span className="font-medium text-foreground">
                    {formatDay(period.from)} – {formatDay(period.to)}
                  </span>
                  {existingRange && (existingRange.from || existingRange.to) && (
                    <>
                      {" "}
                      · you already have records from {formatDay(existingRange.from)} to{" "}
                      {formatDay(existingRange.to)}
                    </>
                  )}
                </p>
              )}

              {overlap && (
                <Alert tone="warning" title="This period overlaps transactions you already have">
                  Exact duplicates are skipped automatically; anything genuinely new is still
                  imported.
                </Alert>
              )}

              <label className="flex w-full max-w-sm flex-col gap-1.5">
                <span className="text-xs font-medium text-muted">
                  Account (optional)
                </span>
                <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Choose an account for the imported transactions">
                  <option value="">No account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </label>

              <Alert tone="info" title="What happens next">
                <ul className="list-disc pl-4">
                  <li>Rows marked ready are written together in one step.</li>
                  <li>Duplicates that already exist in your ledger are skipped.</li>
                  <li>Rows you chose to skip, and any that turn out to duplicate, are not saved.</li>
                </ul>
              </Alert>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-sm text-muted">
                  Files are deleted after the import completes.
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setStep(3)} disabled={committing}>
                    Back
                  </Button>
                  <Button
                    loading={committing}
                    disabled={
                      includeCount === 0 ||
                      (preview.summary.requiresAcknowledgement && !acknowledged)
                    }
                    onClick={handleCommit}
                    leftIcon={<Check className="h-4 w-4" />}
                  >
                    Import {countPhrase(includeCount, "transaction")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
          </>
        )}

        <ImportHistory items={histories} />
      </div>
    </AppShell>
  );
}

/** Live sample of how the very first data row parses with the current mapping. */
export function AliveSample({
  parsed,
  mapping,
}: {
  parsed: ParsedImportFile;
  mapping: ColumnMapping;
}) {
  const sample = parsed.rows[0].values;
  const parts: string[] = [];
  const read = (key: string | undefined) => {
    if (!key || key.trim() === "") return "";
    return (sample[key] ?? "").trim();
  };
  const push = (key: string | undefined, label: string) => {
    const value = read(key);
    if (value === "") return;
    parts.push(`${label}: ${value}`);
  };
  push(mapping.date, "Date");
  push(mapping.description, "Description");
  push(mapping.amount, "Amount");
  // Keep the debit/credit pair next to Balance, using the same money-in /
  // money-out language as the mapping fields. Mark the empty side as blank so
  // it is obvious which column a bank statement fills.
  if (mapping.credit || mapping.debit) {
    parts.push(`Money In: ${read(mapping.credit) || "blank"}`);
    parts.push(`Money Out: ${read(mapping.debit) || "blank"}`);
  }
  push(mapping.balance, "Balance");
  push(mapping.reference, "Ref");

  return (
    <p className="text-sm text-muted">
      <span className="text-xs font-medium">Sample row:</span>{" "}
      {parts.length > 0 ? parts.join(" · ") : "No sample values to show yet."}
    </p>
  );
}

export interface ImportSuccessDescriptionProps {
  result: ImportCommitServiceResult;
}

export function ImportSuccessDescription({ result }: ImportSuccessDescriptionProps) {
  const parts: string[] = [];
  if (result.imported > 0) parts.push(`${result.imported} added`);
  if (result.existingDuplicates > 0) parts.push(`${result.existingDuplicates} already in LedgerAI`);
  if (result.inFileDuplicates > 0) parts.push(`${result.inFileDuplicates} duplicated in the file`);
  if (result.invalid > 0) parts.push(`${result.invalid} couldn't be read`);
  if (result.skipped > 0) parts.push(`${result.skipped} skipped (not transactions)`);
  if (result.excluded > 0) parts.push(`${result.excluded} excluded`);

  return (
    <>
      <p>{parts.length > 0 ? parts.join(" · ") : "Nothing to import."}</p>
      {result.learnedRuleCount > 0 && (
        <p className="mt-1">
          Remembered {countPhrase(result.learnedRuleCount, "categorisation rule")}.{" "}
          <Link href="/settings/rules" className="underline">
            Manage them in Settings → Rules
          </Link>
        </p>
      )}
    </>
  );
}

export interface ImportCompletePanelProps {
  result: ImportCommitServiceResult;
  onStartOver: () => void;
}

/**
 * Durable post-import summary shown in place of the wizard. It keeps the
 * exception queue (rows that were not written, with reasons) visible after the
 * transient toast disappears.
 */
function importStatusLabel(result: ImportCommitServiceResult): string {
  const { total, imported } = result;
  if (imported === total) return "All imported";
  if (imported === 0) return "Nothing imported";
  return `Partial — ${imported} of ${total} imported`;
}

function importStatusClass(result: ImportCommitServiceResult) {
  const { total, imported } = result;
  if (imported === total) return "bg-success/20 text-success";
  if (imported === 0) return "bg-error/20 text-error";
  return "bg-warning/20 text-foreground";
}

export function ImportCompletePanel({ result, onStartOver }: ImportCompletePanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Check className="h-4 w-4 text-success" aria-hidden="true" />
          Import complete
        </CardTitle>
        <CardDescription>
          <ImportSuccessDescription result={result} />
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`${importStatusClass(result)} rounded-card border border-border px-4 py-2 text-sm text-foreground mb-4`}>
          {importStatusLabel(result)}
        </div>
        {result.exceptions.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
              <h3 className="text-sm font-medium text-foreground">
                {countPhrase(result.exceptions.length, "row")} not imported
              </h3>
            </div>
            <p className="text-xs text-muted">
              These rows were skipped. Fix the file or add them manually if any are wrong.
            </p>
            <ImportExceptions exceptions={result.exceptions} />
          </div>
        ) : (
          <p className="text-sm text-muted">No rows were left out.</p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={onStartOver}>
            Import another statement
          </Button>
          <Link href="/transactions" className="text-sm text-brand underline">
            View transactions
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}