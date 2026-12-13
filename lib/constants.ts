export const DEAL_STAGES = [
  "Qualified",
  "Free audit",
  "Paid discovery",
  "Build proposal",
  "Negotiation",
  "Won",
  "Lost",
] as const;

export const OPEN_STAGES = DEAL_STAGES.filter((s) => s !== "Won" && s !== "Lost");

export const DEAL_TYPES = ["Paid discovery", "Custom build", "Retainer", "Expansion"] as const;

export const LEAD_STATUSES = [
  "New",
  "Contacted",
  "Qualifying",
  "Nurture",
  "Not a fit",
  "Do not contact",
  "Converted",
] as const;

/** Lead statuses that belong in the call queue. */
export const CALLABLE_STATUSES = ["New", "Contacted", "Qualifying"] as const;

export const TIERS = [
  "Tier 1 - Healthcare",
  "Tier 2 - Other multi-branch",
  "Exception - Single site",
] as const;

export const SOURCES = [
  "Referral",
  "Partner",
  "Warm outreach",
  "Targeted outreach",
  "Lead magnet",
  "Content / inbound",
  "Agent research",
  "Event",
  "Other",
] as const;

export const CHANNELS = [
  "Email",
  "Phone",
  "Viber",
  "Messenger",
  "LinkedIn",
  "In person",
  "Other",
] as const;

export const CALL_OUTCOMES = [
  "No answer",
  "Left voicemail",
  "Gatekeeper",
  "Conversation",
  "Audit booked",
  "Call back later",
  "Not interested",
  "Do not contact",
] as const;

/** How each call outcome changes the lead's status (null = keep current status). */
export const OUTCOME_STATUS: Record<(typeof CALL_OUTCOMES)[number], string | null> = {
  "No answer": "Contacted",
  "Left voicemail": "Contacted",
  Gatekeeper: "Contacted",
  Conversation: "Qualifying",
  "Audit booked": "Qualifying",
  "Call back later": "Contacted",
  "Not interested": "Nurture",
  "Do not contact": "Do not contact",
};

export const SCRIPT_CATEGORIES = [
  "Cold call",
  "Gatekeeper",
  "Voicemail",
  "Objections",
  "Email",
  "LinkedIn",
  "Follow-up",
  "Free audit",
  "Paid discovery",
  "Retainer",
] as const;

export const SESSION_COOKIE = "st_session";
export const WORKSPACE_COOKIE = "st_ws";
