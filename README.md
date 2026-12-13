# Sales Tracker

A small, password-protected sales tracker for a multi-branch software business. Built with Next.js and Postgres (Neon), deployed on Vercel.

## What's inside

- **Pipeline**: deals as cards across the stages Qualified, Free audit, Paid discovery, Build proposal, Negotiation, Won, and Lost. Drag a card to move it, or use the dropdown on the card (handy on phones).
- **Deals**: a searchable, sortable table with stage and tier filters, and a deal type (Paid discovery, Custom build, Retainer, Expansion).
- **Leads**: companies before they become deals, with phone, website, branches, fit score, buying signals, and a short brief. **Convert to deal** starts a deal at the Free audit stage.
- **Calls**: a cold-call queue, best fit first, with click-to-call numbers and a **Log call** form that records the outcome, updates the lead's status, and sets the next step.
- **Contacts**: people, with role, company, preferred channel, and their linked deals and leads.
- **Scripts**: editable cold call, gatekeeper, voicemail, objection, email, LinkedIn, follow-up, audit, discovery, and retainer scripts, with a copy button.
- **Playbook**: the five-stage sales playbook, with live counts from the tracker.
- **Notes**: a dated notes log on every deal, lead, and contact.

New records are added in pop-up forms. Tables and starter scripts are created automatically on first use, and older data is migrated to the new stage names.

A lead marked **Do not contact** never appears in the call queue, and the API will not add it again.

## Leads API (for research agents)

Set `LEADS_API_TOKEN` (20+ random characters) in Vercel. Send it as a bearer token.

**Add leads**: `POST /api/leads` with one lead, an array, or `{ "leads": [...] }` (up to 100 per request).

```bash
curl -X POST https://YOUR-APP.vercel.app/api/leads \
  -H "Authorization: Bearer $LEADS_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"leads":[{"company":"Example Clinics","website":"example.com","phone":"02 8123 4567",
       "branches":6,"city":"Taguig","tier":"Tier 1 - Healthcare","fit_score":80,
       "signals":"Opened a new branch","brief":"Clinic chain; likely stock issues",
       "source_url":"https://example.com/branches"}]}'
```

Fields: `company` (required), `website`, `phone`, `city`, `branches`, `tier`, `source`, `source_url`, `signals`, `brief`, `fit_score` (0-100), `next_step`, `next_date` (YYYY-MM-DD), `status`. Unknown tiers or sources are ignored. Leads with the same company name or website domain as an existing lead are skipped, and the response says why.

**List leads**: `GET /api/leads` (optionally `?status=Do%20not%20contact`) returns id, company, website, phone, status, and source, so an agent can avoid duplicates.

**Get or update one lead**: `GET /api/leads/:id` returns all fields. `PATCH /api/leads/:id` changes only the fields you send (for example `{"phone":"02 8123 4567","note":"Found on the official site"}`). Sending `null` or `""` clears a field; invalid values are ignored. `note` adds to the lead's notes. Leads marked Do not contact or Converted can't be changed through the API.

**Google Places search**: set `GOOGLE_PLACES_API_KEY` in Vercel (a Places API (New) key with a spending cap), then call `GET /api/places/search?q=Uy Dental Clinic` with the same bearer token. It returns up to 20 places per page (name, address, published phone, website, Google Maps link) and a `nextPageToken` for more. Searching a brand name lists its branches. The Google key never leaves the server. Follow Google's terms on storing Places data: keep the essentials and the Maps link.

Only collect published business contact details, and keep the source URL for every lead.

## Deploy on Vercel

1. Import the GitHub repository into Vercel and keep the detected Next.js settings.
2. Connect a Neon Postgres database. This sets `DATABASE_URL`.
3. Add `APP_PASSWORD`, `SESSION_SECRET` (32+ random characters), and optionally `LEADS_API_TOKEN`.
4. Redeploy and sign in. Changing `APP_PASSWORD` signs everyone out.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

## Notes

- Keep the repository private.
- Do not store patient or staff medical records here. This tracker is for sales information only.
