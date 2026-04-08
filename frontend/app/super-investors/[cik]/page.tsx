import { ManagerDashboard } from "@/components/manager-dashboard";

export default async function SuperInvestorDetailPage({ params }: { params: Promise<{ cik: string }> }) {
  const resolved = await params;
  return <ManagerDashboard cik={resolved.cik} backMode="super-investors" />;
}
