import { PageLoading, TableSkeleton } from "@/components/layout/page-loading";
import { getDemoNavigationState } from "@/lib/auth/demo";

export default async function IncomeLoading() {
  const demo = await getDemoNavigationState();
  return (
    <PageLoading title="Income" demo={demo}>
      <TableSkeleton />
    </PageLoading>
  );
}
