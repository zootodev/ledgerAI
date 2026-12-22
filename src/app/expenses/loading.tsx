import { PageLoading, TableSkeleton } from "@/components/layout/page-loading";
import { getDemoNavigationState } from "@/lib/auth/demo";

export default async function ExpensesLoading() {
  const demo = await getDemoNavigationState();
  return (
    <PageLoading title="Expenses" demo={demo}>
      <TableSkeleton />
    </PageLoading>
  );
}
