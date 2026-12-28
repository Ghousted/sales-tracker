import Modal from "@/components/Modal";
import { DealView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function DealModal({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const [{ id }, { error, edit }] = await Promise.all([params, searchParams]);
  return (
    <Modal label="Deal" variant="drawer" fullHref={`/deals/${id}`}>
      <DealView id={id} error={error} edit={edit === "1"} />
    </Modal>
  );
}
