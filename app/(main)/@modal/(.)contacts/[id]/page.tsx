import Modal from "@/components/Modal";
import { ContactView } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function ContactModal({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const [{ id }, { error, edit }] = await Promise.all([params, searchParams]);
  return (
    <Modal label="Contact" variant="drawer" fullHref={`/contacts/${id}`}>
      <ContactView id={id} error={error} edit={edit === "1"} />
    </Modal>
  );
}
