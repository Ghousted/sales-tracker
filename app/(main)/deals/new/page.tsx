import { NewDeal } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function NewDealPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; stage?: string }>;
}) {
  const { error, stage } = await searchParams;
  return <NewDeal error={error} stage={stage} />;
}
