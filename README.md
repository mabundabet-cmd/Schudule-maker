# Schedule Maker — starter foundation

## Included now
- Next.js website foundation
- Supabase email/password manager login
- Authenticated dashboard
- Employee create/list/delete
- Employee position, weekly planned-hours limit and available days
- Supabase row-level security: each account can access only its own employee rows
- Reserved API route for the future Grok scheduling engine

## Not built yet
Automatic weekly roster generation, shift coverage validation, editing shifts, manager approval, PDF export, multi-store membership and scheduled next-week generation. This foundation does not yet create a valid roster.

## Setup
1. Create a Supabase project.
2. Run `database/schema.sql` in Supabase SQL Editor.
3. In Supabase Authentication, enable Email and create a manager user.
4. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and anon key.
5. Install Node.js 20.9+ then run `npm install` and `npm run dev`.
6. Open `http://localhost:3000`, sign in and add employees.

## Deploy
Upload the project files to your GitHub repository root, connect that repository to Vercel, and configure the same environment variables in Vercel.

Keep `.env.local` and all API keys out of GitHub. Add `XAI_API_KEY` only as a server-side environment variable when Grok integration is implemented.

Use fictional employee information until the store authorizes a pilot and the processing of real staff data.
