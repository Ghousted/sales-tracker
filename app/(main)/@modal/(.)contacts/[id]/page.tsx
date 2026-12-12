import RouteModal from "@/components/RouteModal";
import { ContactView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function ContactDrawer({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  return (
    <RouteModal label="Contact" variant="drawer" fullHref={`/contacts/${id}`}>
      <ContactView id={id} error={error} />
    </RouteModal>
  );
}
