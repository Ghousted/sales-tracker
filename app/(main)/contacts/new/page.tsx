import { NewContact } from "@/components/Views";

export const dynamic = "force-dynamic";

export default async function NewContactPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <NewContact error={error} />;
}
