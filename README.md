# Schedule Maker

A mobile-friendly weekly staff scheduling app built with Next.js and Supabase.

## Working features
- Email/password manager accounts and authenticated routes.
- Company/store workspace setup with multiple store support.
- Employee creation, bulk add, role, availability and weekly hour limits.
- Configurable shift templates and total staffing requirements.
- Role-specific staffing minimums per shift, using the store's configured positions.
- Weekly roster generation with consecutive days off, availability checks, one shift per day, weekly hour limits, at least 10 hours between shifts and forward-only shift rotation.
- Staffing gaps are displayed rather than silently filled.
- Draft schedules are saved atomically. A failed save does not delete the previous draft.
- Manager approval status and print / Save as PDF.

## Scheduling notes
The roster generator is deterministic; AI is not allowed to override availability, role requirements or hour limits. Role minimums are configured in the Schedule page and apply to all seven days. The current generator is a practical heuristic, not a mathematical optimizer. Managers must review every draft before approval.

Shift paid hours subtract a 30-minute break for shifts lasting at least six hours. Confirm local labour rules and the store's break policy before using real staff schedules.

## Setup
1. Create a Supabase project.
2. The connected Supabase project already has its base schema and migrations applied. The current `database/schema.sql` is an older starter file, not a complete fresh-project export; do not use it alone to recreate production.
3. Enable Email authentication and create a manager account.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.
5. Install Node.js 20.9+ and run `npm install`, then `npm run dev`.
6. Open `http://localhost:3000`, sign in and create a workspace.

## Deployment
Connect the GitHub repository to Vercel and configure the same Supabase environment variables in the project settings. Every push to `main` triggers the connected production deployment.

Keep `.env.local`, Supabase service-role keys and all provider API keys out of GitHub. Any future Grok integration must keep its API key server-side and must never be responsible for enforcing scheduling rules.

## Pilot safety
Use fictional employee records until the store has authorized a pilot and the processing of staff information. Confirm role names, shift times, staffing requirements, break rules and labour-law compliance with the store manager before publishing a real roster.
