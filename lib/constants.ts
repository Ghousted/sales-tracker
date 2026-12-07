export const DEAL_STAGES = [
  "Qualified",
  "Free review",
  "Recap & scope",
  "Proposal",
  "Negotiation",
  "Won",
  "Lost",
] as const;

export const OPEN_STAGES = DEAL_STAGES.filter((s) => s !== "Won" && s !== "Lost");

export const LEAD_STATUSES = [
  "New",
  "Contacted",
  "Qualifying",
  "Nurture",
  "Not a fit",
  "Converted",
] as const;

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
  "Content / inbound",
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

export const SESSION_COOKIE = "st_session";
