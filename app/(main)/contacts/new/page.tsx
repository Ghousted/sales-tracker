import { ContactForm } from "@/components/Forms";

export const dynamic = "force-dynamic";

export default async function NewContactPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <>
      <div className="page-head">
        <h1>New contact</h1>
      </div>
      <div style={{ maxWidth: 760 }}>
        <ContactForm error={error} />
      </div>
    </>
  );
}
