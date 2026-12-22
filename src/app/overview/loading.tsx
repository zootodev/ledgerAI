import { getDemoNavigationState } from "@/lib/auth/demo";
import { ChartSkeletons, KpiSkeletons, PageLoading } from "@/components/layout/page-loading";

export default async function OverviewLoading() {
  return (
    <PageLoading title="Overview" demo={await getDemoNavigationState()}>
      <KpiSkeletons />
      <ChartSkeletons />
    </PageLoading>
  );
}
