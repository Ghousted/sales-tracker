import { wsId } from "@/lib/auth";
import Link from "next/link";
import { LogCallButton } from "@/components/ActionDialog";
import { callQueue } from "@/lib/data";
import { formatDate, isOverdue, todayManila } from "@/lib/format";
import { siteUrl } from "@/lib/links";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calls" };

export default async function CallsPage() {
  const leads = await callQueue(await wsId());
  const today = todayManila();
  const due = leads.filter((l) => l.next_date && l.next_date <= today).length;
  const fresh = leads.filter((l) => !l.last_contacted).length;
  const withPhone = leads.filter((l) => l.phone || l.contact_phone).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Calls</h1>
        </div>
        <div className="actions">
          <Link href="/scripts#cold-call" className="btn">
            Call scripts
          </Link>
        </div>
      </div>
      <div className="stats">
        <div className="stat accent">
          <span className="label">In the queue</span>
          <span className="value">{leads.length}</span>
          <span className="hint">New, Contacted, or Qualifying. Best fit first.</span>
        </div>
        <div className="stat">
          <span className="label">Never called</span>
          <span className="value">{fresh}</span>
        </div>
        <div className="stat">
          <span className="label">Have a phone number</span>
          <span className="value">{withPhone}</span>
        </div>
        <div className={`stat${due ? " alert" : ""}`}>
          <span className="label">Due today or overdue</span>
          <span className="value">{due}</span>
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
        <div className="call-list">
          {leads.map((l) => {
            const site = siteUrl(l.website);
            const phone = l.phone || l.contact_phone;
            return (
              <article key={l.id} className="call-card">
                <div>
                  <Link href={`/leads/${l.id}`} className="company">
                    {l.company}
                  </Link>
                  <div className="meta">
                    {[
                      l.tier,
                      l.branches != null ? `${l.branches} branches` : null,
                      l.city,
                      l.status,
                      l.fit_score != null ? `Fit ${l.fit_score}` : null,
                      l.last_contacted ? `Last call ${formatDate(l.last_contacted)}` : "Never called",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                  {(l.contact_name || l.contact_role) && (
                    <div className="meta">Ask for {[l.contact_name, l.contact_role].filter(Boolean).join(", ")}</div>
                  )}
                  {l.signals && <div className="signals">{l.signals}</div>}
                  {l.brief && <div className="brief">{l.brief}</div>}
                  {(l.next_step || l.next_date) && (
                    <div className="meta" style={{ marginTop: 10 }}>
                      Next: {l.next_step}
                      {l.next_date && (
                        <span className={isOverdue(l.next_date, today) ? "overdue" : ""}>
                          {l.next_step ? " · " : ""}
                          {formatDate(l.next_date)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="actions">
                  {phone ? (
                    <a className="phone" href={`tel:${phone.replace(/[^0-9+]/g, "")}`}>
                      {phone}
                    </a>
                  ) : (
                    <span className="meta">No phone yet</span>
                  )}
                  <LogCallButton leadId={l.id} company={l.company} />
                  {site && (
                    <a className="btn small" href={site} target="_blank" rel="noreferrer">
                      Website
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
