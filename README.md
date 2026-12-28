# Sales Tracker

A private sales tracker for one owner who sells for several companies. Built with Next.js and Postgres (Neon), deployed on Vercel.

## What's inside

- **Pipeline**: deals as cards across the stages Qualified, Free audit, Paid discovery, Build proposal, Negotiation, Won, and Lost. Drag a card to move it, or use the dropdown on the card (handy on phones).
- **Deals**: a searchable, sortable table with stage and tier filters, and a deal type (Paid discovery, Custom build, Retainer, Expansion).
- **Leads**: companies before they become deals, with phone, website, branches, fit score, buying signals, and a short brief. **Convert to deal** starts a deal at the Free audit stage.
- **Calls**: a cold-call queue, best fit first, with click-to-call numbers and a **Log call** form that records the outcome, updates the lead's status, and sets the next step.
- **Contacts**: people, with role, company, preferred channel, and their linked deals and leads.
- **Scripts**: editable cold call, gatekeeper, voicemail, objection, email, LinkedIn, follow-up, audit, discovery, and retainer scripts, with a copy button.
- **Playbook**: the five-stage sales playbook, with live counts from the tracker.
- **Notes**: a dated notes log on every deal, lead, and contact.
- **Companies**: one workspace for each company you sell for. Each has its own leads, deals, contacts, scripts, ICPs and API keys. Switch company in the sidebar.
- **ICPs**: ideal customer profiles for each company (industries, locations, size, branches, people to reach, buying signals, disqualifiers, search terms). Leads can link to an ICP, and the Leads page filters by ICP.
- **Profile**: your name, your password, and API keys for AI agents.

New records are added in pop-up forms. Tables and starter scripts are created automatically on first use, and older data is migrated to the new stage names.

A lead marked **Do not contact** never appears in the call queue, and the API will not add it again.

## Sign in

Only the emails in `ALLOWED_EMAILS` can sign in (the owner's two emails when it is not set). The first time, an allowed email signs in with `APP_PASSWORD`, and the app then asks for a personal password. After that, `APP_PASSWORD` no longer works for that email. A password change signs out other browsers.

## MCP server (for AI agents)

`POST /api/mcp` is a remote MCP server (Streamable HTTP, stateless). Make an API key on the Profile page. The key works only in the company you choose for it.

```bash
claude mcp add --transport http sales-tracker https://YOUR-APP.vercel.app/api/mcp \
  --header "Authorization: Bearer st_..."
```

Tools:

- Research: `get_workspace` (company, ICPs, pipeline, Google requests left today), `list_icps`, `icp_insights`, `search_places`, `place_details`, `count_branches`, `research_company`, `find_people`, `find_emails`, `fetch_website`, `check_duplicates`.
- ICPs: `create_icp` (starts paused until a person turns it on), `update_icp`.
- Leads and contacts: `list_leads`, `get_lead`, `contact_gaps` (open leads with no contact, email or phone), `add_leads` (with nested contacts), `update_lead`, `save_contacts`, `list_contacts`, `add_note`.
- Pipeline: `list_deals`, `get_deal`, `add_deal`, `update_deal`, `convert_lead`, `get_due_today`.

Prompts: `find_leads` gives an agent a full workflow for one ICP. `improve_icp` updates an ICP from what converted and what was not a fit.

`search_places`, `place_details` and each page of `count_branches` use one Google request from the daily limit (`PLACES_DAILY_LIMIT`, default 30).

`find_people` finds people at a company in the ICP's roles from public LinkedIn profile results. It searches through [SearXNG](https://github.com/searxng/searxng), the open-source metasearch engine, which you host yourself (see `searxng/`). It never opens LinkedIn. Set `SEARXNG_URL` (and `SEARXNG_AUTH` when the instance has a login). Each call uses one search from `WEB_SEARCH_DAILY_LIMIT` (default 50).

`find_emails` is free and needs no key. It reads the company's site, learns the email pattern (for example first.last) from the addresses there, builds an address for each person, and checks the domain's MX record. It cannot prove a mailbox exists (that needs SMTP on port 25, which Vercel blocks), so each email gets a status: `found` (on the site), `pattern` (built from the site's pattern) or `guess`. Contacts keep this as `email_status`, and the app shows "Likely" or "Guess" next to those emails.

Keys are "Read and write" or "Read only". A read-only key does not see the tools that change data, and `POST`/`PATCH /api/leads` refuse it with 403. Every change an agent makes is logged with its key name and shows under "Agent activity" on the Profile page.

`fetch_website` reads public pages only. It refuses private, internal and reserved addresses (also after DNS lookup and after each redirect), ports other than 80 and 443, and non-HTML files.

## Leads API (for research agents)

Send a Profile page API key as a bearer token. The old `LEADS_API_TOKEN` still works and maps to the first company.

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

**Google Places search**: set `GOOGLE_PLACES_API_KEY` in Vercel (a Places API (New) key with a spending cap), then call `GET /api/places/search?q=Uy Dental Clinic` with the same bearer token. It returns up to 20 places per page (name, address, published phone, website, Google Maps link) and a `nextPageToken` for more. Searching a brand name lists its branches. The Google key never leaves the server. The app sends at most `PLACES_DAILY_LIMIT` searches a day (default 30) for all companies together, so use stays inside Google's free amount. Follow Google's terms on storing Places data: keep the essentials and the Maps link.

Only collect published business contact details, and keep the source URL for every lead.

## Deploy on Vercel

1. Import the GitHub repository into Vercel and keep the detected Next.js settings.
2. Connect a Neon Postgres database. This sets `DATABASE_URL`.
3. Add `APP_PASSWORD` (first-time password), `SESSION_SECRET` (32+ random characters), and optionally `ALLOWED_EMAILS`, `GOOGLE_PLACES_API_KEY` and `SEARXNG_URL`.
4. Redeploy, sign in with an allowed email and `APP_PASSWORD`, then set your own password.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

## Notes

- Keep the repository private.
- Do not store patient or staff medical records here. This tracker is for sales information only.

### People search with SearXNG

`searxng/` runs [SearXNG](https://github.com/searxng/searxng) in Docker behind a small Caddy gate. The gate passes only JSON searches that carry `Authorization: Bearer <SEARXNG_TOKEN>`.

1. Copy `searxng/.env.example` to `searxng/.env` and fill both values with `openssl rand -hex 32`.
2. Run `docker compose up -d` in `searxng/`. The gate listens on `127.0.0.1:8890`.
3. Point a Cloudflare named tunnel at `http://localhost:8890`.
4. In Vercel, set `SEARXNG_URL` to the tunnel URL and `SEARXNG_AUTH` to `Bearer <SEARXNG_TOKEN>`.
