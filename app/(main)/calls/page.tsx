import { wsId } from "@/lib/auth";
import Link from "next/link";
import { LogCallButton } from "@/components/ActionDialog";
import { DueDate, Fit, StatusBadge } from "@/components/Badges";
import { callQueue, type Lead } from "@/lib/data";
import { formatDate, todayManila } from "@/lib/format";
import { siteUrl } from "@/lib/links";
import { plural, points, shortTier } from "@/lib/text";
import { callContact } from "@/lib/gaps";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calls" };

function CallCard({ l, today }: { l: Lead; today: string }) {
  const site = siteUrl(l.website);
  const phone = l.phone || l.contact_phone;
  const signals = points(l.signals);
  const meta = [l.city, l.branches != null ? plural(l.branches, "branch", "branches") : null, shortTier(l.tier)].filter(Boolean);

  return (
    <article className="call-card">
      <div className="call-main">
        <div className="call-title">
          <Link href={`/leads/${l.id}`} className="company">
            {l.company}
          </Link>
          <StatusBadge status={l.status} />
        </div>
        <div className="call-meta">
          {meta.length > 0 && <span>{meta.join(" · ")}</span>}
          <Fit score={l.fit_score} />
        </div>
        {l.contact_name ? (
          <div className="call-ask">
            Ask for <strong>{l.contact_name}</strong>
            {l.contact_role ? `, ${l.contact_role}` : ""}
          </div>
        ) : (
          <div className="call-ask unset">No decision maker yet. Ask who decides, then add them in Log call.</div>
        )}
        {(l.brief || signals.length > 0) && (
          <dl className="call-prep">
            {l.brief && (
              <div>
                <dt>Brief</dt>
                <dd>{l.brief}</dd>
              </div>
            )}
            {signals.length > 0 && (
              <div>
                <dt>Signals</dt>
                <dd>{signals.join(". ")}.</dd>
              </div>
            )}
          </dl>
        )}
      </div>
      <div className="call-side">
        {phone ? (
          <a className="phone" href={`tel:${phone.replace(/[^0-9+]/g, "")}`}>
            {phone}
          </a>
        ) : (
          <span className="unset">No phone yet</span>
        )}
        <div className="call-next">
          {l.next_step || l.next_date ? (
            <>
              <span>{l.next_step || "Next step"}</span>
              {l.next_date && <DueDate date={l.next_date} today={today} />}
            </>
          ) : (
            <span className="unset">No next step</span>
          )}
        </div>
        <div className="call-last">{l.last_contacted ? `Last call ${formatDate(l.last_contacted)}` : "Never called"}</div>
        <div className="call-buttons">
          <LogCallButton leadId={l.id} company={l.company} contact={callContact(l)} className="btn small" />
          {site && (
            <a className="btn small quiet" href={site} target="_blank" rel="noreferrer">
              Website
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

function Group({ title, leads, today }: { title: string; leads: Lead[]; today: string }) {
  if (leads.length === 0) return null;
  return (
    <section className="call-group">
      <h2 className="section-title">
        {title} <span className="count-chip">{leads.length}</span>
      </h2>
      <div className="call-list">
        {leads.map((l) => (
          <CallCard key={l.id} l={l} today={today} />
        ))}
      </div>
    </section>
  );
}

export default async function CallsPage() {
  const leads = await callQueue(await wsId());
  const today = todayManila();
  const due = leads.filter((l) => l.next_date && l.next_date <= today);
  const later = leads.filter((l) => !(l.next_date && l.next_date <= today));
  const fresh = leads.filter((l) => !l.last_contacted).length;
  const noPhone = leads.filter((l) => !l.phone && !l.contact_phone).length;
  const noContact = leads.filter((l) => !l.contact_name).length;

  const summary = [
    plural(leads.length, "lead"),
    due.length ? `${due.length} due` : null,
    fresh ? `${fresh} never called` : null,
  ].filter(Boolean);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Calls</h1>
          {leads.length > 0 && (
            <div className="page-sub">
              {summary.join(" · ")}
              {noContact > 0 && (
                <>
                  {" · "}
                  <Link href="/leads?gap=contact">{noContact} with no contact</Link>
                </>
              )}
              {noPhone > 0 && (
                <>
                  {" · "}
                  <Link href="/leads?gap=phone">{noPhone} with no phone</Link>
                </>
              )}
            </div>
          )}
        </div>
        <div className="actions">
          <Link href="/scripts#cold-call" className="btn">
            Call scripts
          </Link>
        </div>
      </div>

      {leads.length === 0 ? (
        <div className="panel empty">
          <span className="serif">No one to call yet</span>
          <span>Add leads, or let the weekly lead hunt fill this list.</span>
          <Link href="/leads/new" className="btn primary">
            New lead
          </Link>
        </div>
      ) : (
        <div className="call-groups">
          <Group title="Due today or overdue" leads={due} today={today} />
          <Group title={due.length ? "Up next" : "To call"} leads={later} today={today} />
        </div>
      )}
    </>
  );
}
