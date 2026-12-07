# Sales Tracker

A small, password-protected sales tracker: a drag-and-drop pipeline board, a deals table, a leads table, contacts, and notes on every record. Built with Next.js and Postgres (Neon), made to deploy on Vercel.

## What's inside

- **Pipeline**: deals as cards across the stages Qualified, Free review, Recap & scope, Proposal, Negotiation, Won, and Lost. Drag a card to move it, or use the dropdown on the card (handy on phones). Shows open pipeline value, win rate, and overdue next steps.
- **Deals**: a searchable, sortable table with stage and tier filters.
- **Leads**: early-stage companies before they become deals. Use **Convert to deal** when a lead qualifies.
- **Contacts**: people, with their role, company, and preferred channel, plus their linked deals and leads.
- **Notes**: a dated notes log on every deal, lead, and contact.

Tables are created automatically on first use, so there is no migration step.

## Deploy on Vercel

1. **Put the code on GitHub.** Create a new, private repository and push this folder to it.
2. **Import it in Vercel.** In Vercel, choose to add a new project, import the repository, and keep the detected Next.js settings. The first deploy may show the login page with a setup message, which is expected until the next steps are done.
3. **Add a database.** In the project's Storage section, create a Neon Postgres database and connect it to the project. This adds `DATABASE_URL` to the project's environment variables.
4. **Add two environment variables** in the project settings:
   - `APP_PASSWORD`: the password you and your team will use to sign in.
   - `SESSION_SECRET`: a long random string, 32 characters or more. One way to make one: run `openssl rand -hex 32` in a terminal.
5. **Redeploy** so the new variables take effect, then open the site and sign in.

Changing `APP_PASSWORD` later signs everyone out.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # then fill in the three values
npm run dev
```

Open http://localhost:3000.

## Notes

- Keep the repository private. The data lives in the database, not in the code, but the app is yours.
- Do not store patient or staff medical records here. This tracker is for sales information only.
