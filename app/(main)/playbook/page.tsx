import { wsId } from "@/lib/auth";
import Link from "next/link";
import { funnelCounts } from "@/lib/data";
import { formatPeso } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Playbook" };

type Stage = {
  title: string;
  tag: string;
  goal: string;
  actions: string[];
  moveOn: string;
  track: string;
  assets?: { label: string; href: string }[];
  live: { label: string; value: string }[];
};

export default async function PlaybookPage() {
  const c = await funnelCounts(await wsId());
  const deal = (stage: string) => c.dealsByStage[stage] ?? { count: 0, value: 0 };
  const dealBadge = (stage: string) => {
    const d = deal(stage);
    return { label: stage, value: `${d.count} · ${formatPeso(d.value)}` };
  };

  const stages: Stage[] = [
    {
      title: "Targeted outbound and account-based marketing",
      tag: "Top of funnel",
      goal: "Start real conversations with a short, curated list of the right companies instead of casting a wide net.",
      actions: [
        "Build a list of 50-100 multi-branch companies in Leads, healthcare first. Agent research can add them through the leads API.",
        "For each one, note branches, buying signals (new branch, hiring across sites), and the likely decision-maker.",
        "Reach the Head of Operations, IT Director, or Founder by LinkedIn, a personalized email, and a call.",
        "Lead with an industry insight about their branches, not a pitch. Plan 3-4 touches over 2-3 weeks.",
        "Log every call on the Calls page. Mark anyone who asks to stop as Do not contact.",
      ],
      moveOn: "They reply with interest or agree to an audit. Set the lead to Qualifying.",
      track: "Leads with status New or Contacted, call outcomes in notes.",
      assets: [
        { label: "Cold call", href: "/scripts#cold-call" },
        { label: "Gatekeeper", href: "/scripts#gatekeeper" },
        { label: "Voicemail", href: "/scripts#voicemail" },
        { label: "Email", href: "/scripts#email" },
        { label: "LinkedIn", href: "/scripts#linkedin" },
        { label: "Call queue", href: "/calls" },
      ],
      live: [
        { label: "Active leads", value: String(c.leadsActive) },
        { label: "Do not contact", value: String(c.leadsDoNotContact) },
      ],
    },
    {
      title: "High-value diagnostic lead magnet",
      tag: "Lead capture",
      goal: "Give people who are not ready to talk a useful reason to raise their hand, instead of a generic Contact Us button.",
      actions: [
        "Offer one asset built for multi-location pain: a Multi-Branch Tech Stack Checklist, a Branch Reporting Bottleneck Calculator, or a short case study on unifying data across sites.",
        "Use a case study only with the client's written consent, and never show patient or staff data.",
        "Link it in outreach emails and posts, and offer it at the end of any \"not now\" call.",
        "Follow up within a day of a download with one helpful note and an audit invitation.",
      ],
      moveOn: "They respond or ask a question. Offer the free audit.",
      track: "Leads with source Lead magnet.",
      assets: [{ label: "Follow-up", href: "/scripts#follow-up" }],
      live: [{ label: "Leads from the magnet", value: String(c.leadsFromMagnet) }],
    },
    {
      title: "Free Multi-Branch Systems and Workflow Audit",
      tag: "Qualification",
      goal: "Qualify the lead and earn trust in a 20-30 minute call that maps where their branches lose time or money.",
      actions: [
        "Map one process end to end: manual inventory syncs, disconnected POS or ERP data, slow branch-to-HQ reporting, or payroll across sites.",
        "Put a number on the problem: hours lost, stock written off, errors per month.",
        "Share 2-3 quick wins they can use without you, and send a written recap within a day.",
        "Confirm fit: branches, who owns the problem, who decides, and timing.",
      ],
      moveOn: "They want it fixed properly. Offer the paid discovery phase.",
      track: "Convert the lead to a deal, stage Free audit.",
      assets: [
        { label: "Audit agenda and recap", href: "/scripts#free-audit" },
        { label: "Qualifying questions", href: "/scripts#cold-call" },
      ],
      live: [dealBadge("Qualified"), dealBadge("Free audit")],
    },
    {
      title: "Paid Discovery and Architecture Blueprint",
      tag: "Low-friction entry",
      goal: "Get paid to scope the project and lower the buyer's risk before a large custom build.",
      actions: [
        "Sell a fixed-price Discovery and Architecture phase, typically 1-2 weeks.",
        "Deliver wireframes, a technical roadmap branch by branch, and an exact build quote and timeline.",
        "Keep the price fixed and simple. Consider crediting it toward the build if they go ahead.",
        "Walk through the blueprint live, not by email.",
      ],
      moveOn: "They accept the blueprint and review the build quote.",
      track: "Deal type Paid discovery, stage Paid discovery.",
      assets: [{ label: "Discovery offer", href: "/scripts#paid-discovery" }],
      live: [dealBadge("Paid discovery")],
    },
    {
      title: "Core custom build and retainer",
      tag: "Conversion and expansion",
      goal: "Turn the approved blueprint into the full build, then into a long-term relationship.",
      actions: [
        "Turn the blueprint into the build proposal, with phases, a deposit, and milestone payments.",
        "Deliver in phases, starting with one branch or one module live.",
        "At go-live, offer a maintenance, feature expansion, or per-branch support retainer.",
        "Hold quarterly reviews to plan expansion work, and ask for a referral and a case study after a clear result.",
      ],
      moveOn: "Signed build, then a signed retainer.",
      track: "Stages Build proposal, Negotiation, Won. Deal types Custom build, Retainer, Expansion.",
      assets: [{ label: "Retainer offer", href: "/scripts#retainer" }],
      live: [
        dealBadge("Build proposal"),
        dealBadge("Negotiation"),
        dealBadge("Won"),
        { label: "Retainers won", value: String(c.retainers) },
      ],
    },
  ];

  return (
    <>
      <div className="page-head">
        <h1>Playbook</h1>
      </div>
      <p className="playbook-intro">
        How we turn a curated list of multi-branch companies into paying, long-term clients. Five stages, each with
        one job. The numbers on each stage come live from this tracker.
      </p>

      <section className="panel" style={{ marginBottom: 24 }}>
        <h2>Who we sell to</h2>
        <div className="stage-grid">
          <div>
            <h3>Tier 1, preferred</h3>
            <p>Healthcare businesses with several branches: dialysis centers, clinic groups, labs, diagnostic centers.</p>
          </div>
          <div>
            <h3>Tier 2, accepted</h3>
            <p>Any other business with several branches (roughly 3-30), such as retail, food chains, and service companies.</p>
          </div>
          <div>
            <h3>Who we talk to</h3>
            <p>Founder or owner, Head of Operations, IT Director. HR or finance heads often feel the pain first.</p>
          </div>
          <div>
            <h3>Walk away when</h3>
            <p>There is no clear problem, no one owns it, they want the cheapest option, or the scope exceeds our capacity.</p>
          </div>
        </div>
      </section>

      {stages.map((s, i) => (
        <section key={s.title} className="stage-row">
          <div className="stage-num">{i + 1}</div>
          <div className="panel">
            <h2>{s.title}</h2>
            <span className="tag">{s.tag}</span>
            <div className="stage-grid">
              <div>
                <h3>Goal</h3>
                <p>{s.goal}</p>
              </div>
              <div>
                <h3>Move on when</h3>
                <p>{s.moveOn}</p>
              </div>
              <div>
                <h3>What we do</h3>
                <ul>
                  {s.actions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>Track it in the tracker</h3>
                <p>{s.track}</p>
                {s.assets && (
                  <>
                    <h3 style={{ marginTop: 10 }}>Scripts and tools</h3>
                    <div className="chips" style={{ marginBottom: 0 }}>
                      {s.assets.map((a) => (
                        <Link key={a.href + a.label} href={a.href} className="chip">{a.label}</Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="live">
              {s.live.map((l) => (
                <span key={l.label} className="badge">{l.label}: <span className="tabular">{l.value}</span></span>
              ))}
            </div>
          </div>
        </section>
      ))}

      <section className="panel" style={{ marginTop: 8 }}>
        <h2>Ground rules</h2>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 15 }}>
          <li>Call published business lines. Keep a note of where every number came from.</li>
          <li>Respect &quot;stop&quot; immediately: mark the lead Do not contact. The call queue and the leads API skip them.</li>
          <li>Never collect or show patient or staff records in sales work.</li>
          <li>Only take on what we can deliver: 2-3 projects at a time.</li>
          <li>Have contracts, ownership terms, and data duties reviewed by a lawyer.</li>
        </ul>
        <h3 style={{ fontSize: 13, fontWeight: 450, color: "var(--ash)", margin: "20px 0 6px" }}>References from the original outline (not reviewed here)</h3>
        <ul className="refs">
          <li><a href="https://www.youtube.com/watch?v=Jx0muHw5NUY&t=74" target="_blank" rel="noreferrer">Outbound and ABM video 1</a>, <a href="https://www.youtube.com/watch?v=nZS7xjR3bD0&t=20" target="_blank" rel="noreferrer">video 2</a>, <a href="https://www.youtube.com/watch?v=aDOxVzIz_Hk&t=318" target="_blank" rel="noreferrer">video 3</a></li>
          <li><a href="https://salesmotion.io/blog/b-2-b-sales-funnel" target="_blank" rel="noreferrer">B2B sales funnel, Salesmotion</a></li>
          <li><a href="https://salesdose.io/en/blog/sales-funnel-b2b" target="_blank" rel="noreferrer">B2B sales funnel, Salesdose</a></li>
          <li><a href="https://bubblegummarketing.com/sales-funnels-agency/" target="_blank" rel="noreferrer">Agency sales funnels, Bubblegum Marketing</a></li>
          <li><a href="https://www.youtube.com/watch?v=hbS7xF70fvI&t=858" target="_blank" rel="noreferrer">Paid discovery video</a></li>
        </ul>
      </section>
    </>
  );
}
