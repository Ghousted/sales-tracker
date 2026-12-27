import Modal from "@/components/Modal";
import { LeadView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function LeadModal({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const [{ id }, { error, edit }] = await Promise.all([params, searchParams]);
  return (
    <Modal label="Lead" variant="drawer" fullHref={`/leads/${id}`}>
      <LeadView id={id} error={error} edit={edit === "1"} />
    </Modal>
  );
}
