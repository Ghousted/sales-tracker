import Modal from "@/components/Modal";
import { NewLead } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function NewLeadModal({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <Modal label="New lead">
      <NewLead error={error} />
    </Modal>
  );
}
