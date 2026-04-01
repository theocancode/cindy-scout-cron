# Theodore's Job Scout Cron Service

Automatically searches for new EIT engineering roles every 3 days and emails Cindy a digest of anything new.

## How it works

1. Every 3 days at 9am, the service runs 6 parallel job searches across Vancouver, Calgary, Edmonton and Kelowna
2. Compares results against the `seen_jobs` table in Supabase — only truly new roles get through
3. Sends a beautiful HTML email via Resend with all new roles, direct apply links, and LinkedIn/Google search links
4. Marks those jobs as seen so they're never emailed twice

---

## Setup (one time)

### Step 1 — Supabase table

In your Supabase dashboard → SQL Editor, run:

```sql
create table if not exists seen_jobs (
  job_key      text primary key,
  title        text,
  company      text,
  location     text,
  url          text,
  found_at     timestamp default now(),
  notified_at  timestamp
);

alter table seen_jobs disable row level security;
```

### Step 2 — Resend account

1. Go to resend.com and sign up free
2. Go to API Keys → Create API Key
3. Copy the key (starts with `re_`)
4. Optional but recommended: add and verify your domain `cdmine.me` in Resend → Domains so emails come from `theodore@scout.cdmine.me` instead of Resend's default domain

### Step 3 — Supabase Service Role Key

You need the **service role** key (not the publishable key) for the backend.
- Supabase → Settings → API → Secret keys → copy the `service_role` key
- Keep this secret — never put it in frontend code

### Step 4 — Deploy to Railway

1. Create a new Railway project
2. Connect this folder as a GitHub repo OR use Railway CLI:
   ```bash
   npm install -g @railway/cli
   railway login
   railway init
   railway up
   ```
3. In Railway → Variables, add all variables from `.env.example`:
   - `ANTHROPIC_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`
   - `RESEND_API_KEY`
   - `NOTIFY_EMAIL`
   - `FROM_EMAIL`

### Step 5 — Test it

Once deployed, trigger a manual run to confirm everything works:

```bash
curl -X POST https://your-railway-url.railway.app/trigger
```

You should get a response like:
```json
{ "success": true, "status": "sent", "count": 8, "emailId": "..." }
```

And Cindy gets an email within seconds!

---

## Schedule

The cron runs `0 9 */3 * *` — 9:00 AM every 3 days.

To change frequency, edit this line in `index.js`:
```js
cron.schedule("0 9 */3 * *", ...)
```

Common options:
- Every day at 9am: `0 9 * * *`
- Every week Monday 9am: `0 9 * * 1`
- Every 2 days: `0 9 */2 * *`

---

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Service info |
| GET | `/health` | Health check |
| POST | `/trigger` | Manual run (for testing) |

---

## Updating search targets

Edit the `SEARCH_TASKS` array in `index.js` to add more cities or role types:

```js
const SEARCH_TASKS = [
  { city: "Vancouver", role: "Chemical Engineering EIT water clean tech" },
  { city: "Calgary",   role: "process engineer EIT junior" },
  // add more here...
];
```

Keep it under 8 tasks total to avoid rate limiting and long run times.
