import Modal from "@/components/Modal";
import { NewContact } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function NewContactModal({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <Modal label="New contact">
      <NewContact error={error} />
    </Modal>
  );
}
