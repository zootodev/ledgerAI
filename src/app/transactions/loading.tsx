import { PageLoading, TableSkeleton } from "@/components/layout/page-loading";
import { getDemoNavigationState } from "@/lib/auth/demo";

export default async function TransactionsLoading() {
  const demo = await getDemoNavigationState();
  return (
    <PageLoading title="Transactions" demo={demo}>
      <TableSkeleton />
    </PageLoading>
  );
}
