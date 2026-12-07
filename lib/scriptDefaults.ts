// Starter scripts, inserted once on first run. Edit them in the app; they will not be re-added.
// Text in [brackets] is for you to fill in.

export const DEFAULT_SCRIPTS: { category: string; title: string; body: string }[] = [
  {
    category: "Cold call",
    title: "Opener (permission-based)",
    body: `Hi [Name], this is [Your name] from [Your company]. I know I'm calling out of the blue. Can I take 30 seconds to tell you why I called, and then you decide if it's worth talking?

[If yes]
We build systems for companies with several branches, like [type of business]. Groups your size often tell us that [stock counts don't match between branches / payroll takes days to reconcile / branch reports come in late]. Is that something you deal with at [Company], or is it under control?

[If they share a problem]
That's exactly what we look at in our free 30-minute Multi-Branch Workflow Audit. We map one process and point out 2-3 quick fixes, even if you never work with us. Would [day, time] or [day, time] work better?

[If not now]
No problem. Can I send you a short checklist on [topic] and check back with you next quarter?`,
  },
  {
    category: "Cold call",
    title: "Qualifying questions",
    body: `1. How many branches do you run now, and are you planning to open more?
2. Which process causes the most trouble across your branches right now?
3. How do you handle it today: spreadsheets, separate tools, or a system that doesn't quite fit?
4. Who would decide on fixing this, and who would own it day to day?
5. Is fixing this a priority for this year, or are you still exploring?

Good fit: 3+ branches, a named problem, someone who owns it, and access to the decision-maker.`,
  },
  {
    category: "Gatekeeper",
    title: "Reaching the decision-maker",
    body: `Hi, this is [Your name] from [Your company]. I'm hoping to reach the person who looks after operations across your branches. Who would that be?

[If asked what it's about]
We help groups with several branches keep stock, staff schedules, and reports consistent across sites. I'd like to ask [him/her] one quick question to see if it's even relevant.

[If they won't connect you]
I understand. What's the best way to reach [him/her]: a direct line, email, or a better time to call?

Always: get the person's name, thank them, and note it in the tracker.`,
  },
  {
    category: "Voicemail",
    title: "First voicemail",
    body: `Hi [Name], this is [Your name] from [Your company], [phone number].

We help companies with several branches keep stock, payroll, and reports in sync across every site. I'm calling because [one specific reason: you recently opened a new branch / you're hiring for inventory across branches].

I'll send you a short note by [email/Viber] as well. Again, it's [Your name], [phone number]. Thank you.`,
  },
  {
    category: "Objections",
    title: "Common objections",
    body: `"We're not interested."
Fair enough. Before I go, is that because branch operations are running smoothly, or because the timing is wrong?

"We already have a system."
That makes sense. Most groups we talk to do. Where does it fall short when you look across all branches at once?

"Just send me an email."
Happy to. So I send something useful, which is bigger for you right now: stock, staff and payroll, or reporting?

"We're too busy right now."
Understood. When does it usually calm down? I'll call back then. [Book the date in the tracker.]

"How much does it cost?"
It depends on the number of branches and what needs fixing. That's why we start with a free audit, then a fixed-price discovery phase that gives you an exact quote before any build.

"We're too small for custom software."
That's a fair question. If off-the-shelf tools fit you, I'll say so in the audit. We only recommend a custom build when standard tools can't handle how your branches work.`,
  },
  {
    category: "Email",
    title: "First email (account-based)",
    body: `Subject: [Company]'s [number] branches

Hi [Name],

I noticed [specific observation: you opened a branch in [city] / you're hiring inventory staff across branches].

When groups reach [number] branches, we often see [specific pain: stock counts drifting between sites / payroll taking days to reconcile / branch reports arriving late to HQ].

We build systems that fix exactly this for multi-branch businesses. If it's useful, I can run a free 30-minute workflow audit on one process and share 2-3 quick fixes, whether or not we work together.

Would [day] or [day] suit you?

[Your name]
[Your company] | [phone]`,
  },
  {
    category: "LinkedIn",
    title: "Connection note",
    body: `Hi [Name], I work with companies that run several branches on keeping stock, staff, and reporting in sync. I saw [Company] is [growing / opening in city]. Would be glad to connect.`,
  },
  {
    category: "Follow-up",
    title: "After a call (Viber or email)",
    body: `Hi [Name], thanks for the call today. As promised, here's [the checklist / a short summary].

You mentioned [their problem in their words]. The free audit would map that process and give you 2-3 quick fixes. Here are two times that work for me: [option 1], [option 2].

[Your name]`,
  },
  {
    category: "Follow-up",
    title: "No reply, 1 week later",
    body: `Hi [Name], following up on my note about [their problem]. One quick idea you could try now: [one useful, specific tip].

If a 30-minute audit would help, I'm happy to set it up. If now isn't the right time, just let me know and I'll check back later.`,
  },
  {
    category: "Free audit",
    title: "Audit call agenda (20-30 minutes)",
    body: `0-5 min: Thank them, explain the plan, confirm the process to review.
5-20 min: Ask them to walk through the process step by step. Note where it's slow, manual, or error-prone, and what each problem costs (hours, money, errors).
20-27 min: Share 2-3 quick wins they can use even without you.
27-30 min: Offer a written recap. If it fits: "Would it help if I outlined what fixing this properly would look like?"

Rules: no patient or staff records, no pitching during the audit, finish on time.`,
  },
  {
    category: "Free audit",
    title: "Recap email (send within a day)",
    body: `Hi [Name], thanks for your time. Here's what we covered:

- The process: [one-line description]
- Where it breaks: [2-3 problems]
- What it costs: [hours, money, or errors, in their words]
- Quick wins you can try now: [2-3 items]

The next step, if you want to fix this properly, is a short paid discovery phase. In [1-2] weeks we deliver wireframes, a technical roadmap, and an exact build quote for a fixed fee. Happy to walk you through it.`,
  },
  {
    category: "Paid discovery",
    title: "Offering the discovery phase",
    body: `Based on what we mapped, I'd suggest starting with a fixed-price Discovery & Architecture phase rather than a big build proposal.

In [1-2] weeks you get:
- Wireframes of the key screens
- A technical roadmap, branch by branch
- An exact quote and timeline for the build

The fee is [amount], fixed. [Optional: if you go ahead with the build, we credit it toward the build.]

You keep the blueprint either way, so there's no risk of paying for a build that doesn't fit. Does that sound like the right next step?`,
  },
  {
    category: "Retainer",
    title: "Support plan at go-live",
    body: `Now that [system] is live across your branches, most clients keep a monthly support plan so it keeps working as you grow.

It covers: fixes and updates, small changes, [response time] support, and a quarterly review of what to improve next. It's [amount] per month [or per branch per month].

Would you like that to start from go-live, so there's no gap in support?`,
  },
];
