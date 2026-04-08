import { ManagerDashboard } from "@/components/manager-dashboard";

export default async function ManagerDetailPage({ params }: { params: Promise<{ cik: string }> }) {
  const resolved = await params;
  return <ManagerDashboard cik={resolved.cik} />;
}
