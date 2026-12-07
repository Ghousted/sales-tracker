import { LeadForm } from "@/components/Forms";
import { listContacts } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function NewLeadPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, contacts] = await Promise.all([searchParams, listContacts()]);
  return (
    <>
      <div className="page-head">
        <h1>New lead</h1>
      </div>
      <div style={{ maxWidth: 760 }}>
        <LeadForm contacts={contacts} error={error} />
      </div>
    </>
  );
}
