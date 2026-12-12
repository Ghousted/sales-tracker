import Modal from "@/components/Modal";
import { NewDeal } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function NewDealModal({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; stage?: string }>;
}) {
  const { error, stage } = await searchParams;
  return (
    <Modal label="New deal">
      <NewDeal error={error} stage={stage} />
    </Modal>
  );
}
