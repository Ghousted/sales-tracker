import Link from "next/link";
import { LogCallButton, NewLeadButton } from "@/components/Forms";
import { callQueue, listContacts } from "@/lib/data";
import { formatDate, isOverdue, todayManila } from "@/lib/format";
import { siteUrl } from "@/lib/links";

export const dynamic = "force-dynamic";
export const metadata = { title: "Call queue" };

export default async function CallsPage() {
  const [leads, contacts] = await Promise.all([callQueue(), listContacts()]);
  const today = todayManila();
  const due = leads.filter((l) => l.next_date && l.next_date <= today).length;
  const fresh = leads.filter((l) => !l.last_contacted).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Call queue</h1>
          <div className="muted" style={{ marginTop: 6 }}>
            Leads marked New, Contacted, or Qualifying. Best fit first. Companies marked &quot;Do not contact&quot; never appear here.
          </div>
        </div>
        <div className="actions">
          <Link href="/scripts#cold-call" className="btn">Call scripts</Link>
          <NewLeadButton contacts={contacts} />
        </div>
      </div>
      <section className="stats" aria-label="Summary">
        <div className="stat accent">
          <div className="label">In queue</div>
          <div className="value">{leads.length}</div>
          <div className="hint">Best fit first</div>
        </div>
        <div className="stat">
          <div className="label">Never called</div>
          <div className="value">{fresh}</div>
        </div>
        <div className={`stat${due ? " alert" : ""}`}>
          <div className="label">Due today or overdue</div>
          <div className="value">{due}</div>
        </div>
      </section>
      {leads.length === 0 && (
        <div className="panel empty"><span className="serif">Nothing to call</span><span>Add leads, or send them in through the leads API.</span></div>
      )}
      <div className="call-list">
        {leads.map((l) => {
          const site = siteUrl(l.website);
          return (
            <article key={l.id} className="call-card">
              <div>
                <Link href={`/leads/${l.id}`} className="company">{l.company}</Link>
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
                  <div className="meta">
                    Ask for: {[l.contact_name, l.contact_role].filter(Boolean).join(", ")}
                    {l.contact_phone && l.contact_phone !== l.phone && <> · <a href={`tel:${l.contact_phone.replace(/[^0-9+]/g, "")}`}>{l.contact_phone}</a></>}
                  </div>
                )}
                {l.signals && <div className="brief"><strong>Why a fit:</strong> {l.signals}</div>}
                {l.brief && <div className="brief">{l.brief}</div>}
                {(l.next_step || l.next_date) && (
                  <div className="meta" style={{ marginTop: 8 }}>
                    Next: {l.next_step}
                    {l.next_date && (
                      <span className={isOverdue(l.next_date, today) ? "overdue" : ""}>
                        {l.next_step ? " · " : ""}{formatDate(l.next_date)}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="actions">
                {l.phone ? (
                  <a className="phone" href={`tel:${l.phone.replace(/[^0-9+]/g, "")}`} aria-label={`Call ${l.company} at ${l.phone}`}>{l.phone}</a>
                ) : (
                  <span className="meta">No phone yet</span>
                )}
                <LogCallButton lead={l} />
                {site && (
                  <a className="btn small" href={site} target="_blank" rel="noreferrer">Website</a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
