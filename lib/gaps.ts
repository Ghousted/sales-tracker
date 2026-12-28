import type { Lead } from "@/lib/data";

/** What a lead still needs before you can reach the decision maker. */
export const CONTACT_GAPS = { contact: "No contact", email: "No email", phone: "No phone" } as const;
export type ContactGap = keyof typeof CONTACT_GAPS;

type GapFields = Pick<Lead, "contact_name" | "has_email" | "phone" | "contact_phone">;

export function contactGaps(l: GapFields): ContactGap[] {
  const gaps: ContactGap[] = [];
  if (!l.contact_name) gaps.push("contact");
  if (!l.has_email) gaps.push("email");
  if (!l.phone && !l.contact_phone) gaps.push("phone");
  return gaps;
}

export function isGap(value: string): value is ContactGap {
  return value in CONTACT_GAPS;
}

export type CallContact = {
  id: number;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
};

/** The contact to show in the Log call dialog for a lead, or null when the lead has none. */
export function callContact(
  l: Pick<Lead, "contact_ref_id" | "contact_name" | "contact_role" | "contact_email" | "contact_phone">
): CallContact | null {
  if (!l.contact_ref_id || !l.contact_name) return null;
  return { id: l.contact_ref_id, name: l.contact_name, role: l.contact_role, email: l.contact_email, phone: l.contact_phone };
}
