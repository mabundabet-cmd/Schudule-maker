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
- Manual draft editing with save-before-approval.
- Optional Grok assistant for scheduling questions; it receives aggregated staffing context only and cannot alter or approve a roster.
- Store-specific WhatsApp Business integration for employee time-off requests, with manager review.

## Scheduling notes
The roster generator is deterministic; AI is not allowed to override availability, role requirements or hour limits. Grok is an optional advisory assistant only. Its API key is stored server-side and calls may incur xAI API charges. Role minimums are configured in the Schedule page and apply to all seven days. The current generator is a practical heuristic, not a mathematical optimizer. Managers must review every draft before approval.

Shift paid hours subtract a 30-minute break for shifts lasting at least six hours. Confirm local labour rules and the store's break policy before using real staff schedules.

## Setup
1. Create a Supabase project.
2. For a fresh project, run `database/schema.sql` once, then apply these migrations in order: `20261215_schedule_drafts_and_approval.sql`, `20261215_enforce_schedule_approval_rules.sql`, `20261215_correct_schedule_approval_validation.sql`, `20261215_cleanup_duplicate_indexes.sql`, `20261215_enforce_store_roles_and_shift_integrity.sql`, `20261215_index_store_position_foreign_keys.sql`, `20261215_add_store_whatsapp_and_time_off_requests.sql`, `20261215_protect_store_whatsapp_access_tokens.sql`, `20261223_fix_workspace_rpc_permissions.sql`, and `20261223_index_time_off_request_foreign_keys.sql`. Existing production projects should not rerun the baseline; apply only migrations not already applied.
3. Enable Email authentication and create a manager account.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`. Add `XAI_API_KEY` only if you want the optional Grok assistant; the default model is `grok-4.7`.
5. Install Node.js 20.9+ and run `npm install`, then `npm run dev`.
6. Open `http://localhost:3000`, sign in and create a workspace.

## Deployment
Connect the GitHub repository to Vercel and configure the same Supabase environment variables in the project settings. Every push to `main` triggers the connected production deployment.

Keep `.env.local`, Supabase service-role keys and all provider API keys out of GitHub. Set `XAI_API_KEY` in Vercel Project Settings → Environment Variables for Production (and Preview if needed). Never use a `NEXT_PUBLIC_` prefix for the Grok key. Grok API calls are not free and are made only when a manager submits a question.

## Pilot safety
Use fictional employee records until the store has authorized a pilot and the processing of staff information. Confirm role names, shift times, staffing requirements, break rules and labour-law compliance with the store manager before publishing a real roster.
