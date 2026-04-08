import { StockDashboard } from "@/components/stock-dashboard";

export default async function StockDetailPage({ params }: { params: Promise<{ ticker: string }> }) {
  const resolved = await params;
  return <StockDashboard stockKey={resolved.ticker} />;
}
