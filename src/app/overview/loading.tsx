import { getCurrentUser } from "@/lib/auth/server";
import { isDemoUser } from "@/lib/auth/demo";
import { ChartSkeletons, KpiSkeletons, PageLoading } from "@/components/layout/page-loading";

export default async function OverviewLoading() {
  const user = await getCurrentUser();

  return (
    <PageLoading title="Overview" demo={isDemoUser(user)}>
      <KpiSkeletons />
      <ChartSkeletons />
    </PageLoading>
  );
}
