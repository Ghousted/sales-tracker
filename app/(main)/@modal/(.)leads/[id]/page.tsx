import RouteModal from "@/components/RouteModal";
import { LeadView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function LeadDrawer({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  return (
    <RouteModal label="Lead" variant="drawer" fullHref={`/leads/${id}`}>
      <LeadView id={id} error={error} />
    </RouteModal>
  );
}
