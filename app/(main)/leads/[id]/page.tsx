import { LeadView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function LeadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const [{ id }, { error, edit }] = await Promise.all([params, searchParams]);
  return <LeadView id={id} error={error} edit={edit === "1"} />;
}
