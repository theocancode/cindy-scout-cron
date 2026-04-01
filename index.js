const express  = require("express");
const cron     = require("node-cron");
const Anthropic = require("@anthropic-ai/sdk");
const { createClient } = require("@supabase/supabase-js");
const { Resend } = require("resend");
const { buildEmail } = require("./email-template");

// ── Config ────────────────────────────────────────────────────────────────────
const ANTHROPIC_KEY  = process.env.ANTHROPIC_API_KEY;
const SUPA_URL       = process.env.SUPABASE_URL;
const SUPA_KEY       = process.env.SUPABASE_SERVICE_KEY; // use service role key for backend
const RESEND_KEY     = process.env.RESEND_API_KEY;
const NOTIFY_EMAIL   = process.env.NOTIFY_EMAIL;         // Cindy's email
const FROM_EMAIL     = process.env.FROM_EMAIL || "Theodore <theodore@scout.cdmine.me>";
const PORT           = process.env.PORT || 3000;

// ── Clients ───────────────────────────────────────────────────────────────────
const anthropic = new Anthropic({ apiKey: ANTHROPIC_KEY });
const sb        = createClient(SUPA_URL, SUPA_KEY);
const resend    = new Resend(RESEND_KEY);
const app       = express();
app.use(express.json());

// ── Search targets ────────────────────────────────────────────────────────────
const SEARCH_TASKS = [
  // City / Role pairs — keep to 6 so the cron doesn't run too long
  { city: "Vancouver", role: "Chemical Engineering EIT water environmental clean tech" },
  { city: "Calgary",   role: "Chemical Engineering EIT process water clean technology" },
  { city: "Edmonton",  role: "Chemical Engineering EIT water wastewater process" },
  { city: "Vancouver", role: "clean technology water treatment engineer junior EIT" },
  { city: "Calgary",   role: "environmental engineer EIT junior water treatment" },
  { city: "Kelowna",   role: "process engineer EIT junior water environmental" },
];

const FIRM_SITES = [
  "stantec.jobs", "wsp.com/en-ca/careers", "aecom.com/careers",
  "epcor.com/careers", "evoqua.com/careers", "trojanuv.com/careers",
  "saltworks.us/careers", "nutrien.com/careers", "corix.com/careers",
  "albertainnovates.ca/careers", "eralberta.ca/careers"
];

// ── Job search ────────────────────────────────────────────────────────────────
const buildPrompt = (city, roleQuery) => {
  const sites = FIRM_SITES.slice(0, 4).map(s => `site:${s}`).join(" OR ");
  return `Search the web for real, currently open engineering jobs in ${city}, Canada.

Run these searches:
1. "${roleQuery} ${city} Canada 2025"
2. "${roleQuery} ${city} site:ca.indeed.com OR site:linkedin.com/jobs"  
3. "Stantec OR WSP OR EPCOR OR Evoqua OR Trojan OR Nutrien OR Corix engineer EIT junior ${city}"
4. ${sites} engineer "${city}"
5. "junior engineer OR EIT OR new graduate ${city} water clean technology environmental process"

Include: EIT, Engineer in Training, Junior Engineer, Process Engineer, Environmental Engineer, Water/Wastewater Engineer, Clean Technology Engineer — entry-level only.
URL RULE: Copy the EXACT url from search results. Write URL: none if not found.

Output each job between --- markers:
---
Title: [exact job title]
Company: [company name]
Location: [city, province]
URL: [exact url or none]
Board: [LinkedIn / Indeed / Company Website / etc]
Description: [1-2 sentence summary]
Posted: [X days ago or unknown]
---`;
};

const parseJobs = (text, city) => {
  const jobs = [];
  const blocks = text.split("---").filter(b => b.trim().length > 15);
  for (const block of blocks) {
    const job = { title:"", company:"", location:"", url:"", board:"", description:"", postedDays:null };
    let found = false;
    for (const raw of block.split("\n")) {
      const line = raw.trim().replace(/\*\*/g, "");
      const low  = line.toLowerCase();
      if      (low.startsWith("title:"))       { job.title       = line.slice(6).trim();  found = true; }
      else if (low.startsWith("company:"))     { job.company     = line.slice(8).trim();  found = true; }
      else if (low.startsWith("location:"))    { job.location    = line.slice(9).trim(); }
      else if (low.startsWith("url:"))         { const m = line.slice(4).trim().match(/https?:\/\/\S+/); if(m) job.url = m[0].replace(/[,">)]+$/, ""); }
      else if (low.startsWith("board:"))       { job.board       = line.slice(6).trim(); }
      else if (low.startsWith("description:")) { job.description = line.slice(12).trim(); }
      else if (low.startsWith("posted:"))      { const m = line.match(/\d+/); job.postedDays = m ? parseInt(m[0]) : null; }
    }
    if (found && (job.title || job.company)) {
      if (!job.location) job.location = city;
      jobs.push(job);
    }
  }
  return jobs;
};

const jobKey = j => `${(j.title||"").toLowerCase().trim()}__${(j.company||"").toLowerCase().trim()}`;

const searchTask = async ({ city, role }) => {
  console.log(`  Searching: ${city} / ${role.slice(0, 40)}...`);
  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4000,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: buildPrompt(city, role) }]
    });
    const text = response.content
      .filter(b => b.type === "text")
      .map(b => b.text)
      .join("\n");
    const jobs = parseJobs(text, city);
    console.log(`    Found ${jobs.length} jobs`);
    return jobs;
  } catch (err) {
    console.error(`    Error searching ${city}: ${err.message}`);
    return [];
  }
};

// ── Dedup against Supabase seen_jobs ─────────────────────────────────────────
const filterNewJobs = async (allJobs) => {
  // Deduplicate within the batch first
  const seen = new Set();
  const unique = allJobs.filter(j => {
    const k = jobKey(j);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  if (unique.length === 0) return [];

  // Check against Supabase seen_jobs table
  const keys = unique.map(j => jobKey(j));
  const { data: existing } = await sb
    .from("seen_jobs")
    .select("job_key")
    .in("job_key", keys);

  const seenKeys = new Set((existing || []).map(r => r.job_key));
  return unique.filter(j => !seenKeys.has(jobKey(j)));
};

const markJobsAsSeen = async (jobs) => {
  if (jobs.length === 0) return;
  const rows = jobs.map(j => ({
    job_key:      jobKey(j),
    title:        j.title,
    company:      j.company,
    location:     j.location,
    url:          j.url,
    found_at:     new Date().toISOString(),
    notified_at:  new Date().toISOString()
  }));
  const { error } = await sb.from("seen_jobs").upsert(rows, { onConflict: "job_key" });
  if (error) console.error("Error marking jobs as seen:", error.message);
};

// ── Main scout run ────────────────────────────────────────────────────────────
const runScout = async () => {
  console.log(`\n=== Theodore is scouting jobs at ${new Date().toISOString()} ===`);

  // Run searches in batches of 2 to avoid rate limits
  const allJobs = [];
  const BATCH = 2;
  for (let i = 0; i < SEARCH_TASKS.length; i += BATCH) {
    const batch = SEARCH_TASKS.slice(i, i + BATCH);
    const results = await Promise.all(batch.map(searchTask));
    results.forEach(r => allJobs.push(...r));
    if (i + BATCH < SEARCH_TASKS.length) {
      console.log("  Pausing 3s between batches...");
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  console.log(`\nTotal jobs found: ${allJobs.length}`);

  // Filter to only new jobs
  const newJobs = await filterNewJobs(allJobs);
  console.log(`New jobs (not seen before): ${newJobs.length}`);

  if (newJobs.length === 0) {
    console.log("No new jobs found - no email sent.");
    return { status: "no_new_jobs", count: 0 };
  }

  // Mark as seen before sending (so we don't double-send on error)
  await markJobsAsSeen(newJobs);

  // Send email
  const html = buildEmail(newJobs);
  const { data, error } = await resend.emails.send({
    from:    FROM_EMAIL,
    to:      NOTIFY_EMAIL,
    subject: `Theodore found ${newJobs.length} new role${newJobs.length !== 1 ? "s" : ""} for you! 🐾`,
    html,
  });

  if (error) {
    console.error("Failed to send email:", error);
    return { status: "email_error", error };
  }

  console.log(`Email sent! ID: ${data.id}`);
  return { status: "sent", count: newJobs.length, emailId: data.id };
};

// ── Express routes ────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    service: "Cindy Scout Cron",
    status:  "running",
    schedule: "Every 3 days at 9am",
    next_run: "Automatic"
  });
});

// Manual trigger for testing
app.post("/trigger", async (req, res) => {
  console.log("Manual trigger received");
  try {
    const result = await runScout();
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("Trigger error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Health check
app.get("/health", (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ── Start server + cron ───────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Theodore's cron service running on port ${PORT}`);

  // Run every 3 days at 9:00 AM
  // Cron format: minute hour day-of-month month day-of-week
  cron.schedule("0 9 */3 * *", async () => {
    try {
      await runScout();
    } catch (err) {
      console.error("Cron job error:", err);
    }
  });

  console.log("Cron job scheduled: every 3 days at 9:00 AM");
  console.log("Manual trigger: POST /trigger");
});
