import { DealForm } from "@/components/Forms";
import { listContacts } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function NewDealPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, contacts] = await Promise.all([searchParams, listContacts()]);
  return (
    <>
      <div className="page-head">
        <h1>New deal</h1>
      </div>
      <div style={{ maxWidth: 760 }}>
        <DealForm contacts={contacts} error={error} />
      </div>
    </>
  );
}
