import RouteModal from "@/components/RouteModal";
import { DealView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function DealDrawer({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  return (
    <RouteModal label="Deal" variant="drawer" fullHref={`/deals/${id}`}>
      <DealView id={id} error={error} />
    </RouteModal>
  );
}
