/**
 * Manually queue the low-competition $10 Opire items (0-5 comments)
 * into income_opportunities for Tyler, then into income_work_queue.
 * These are legitimate Opire-funded bounties in personal Go forks.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, join, dirname } from "path";
import { fileURLToPath } from "url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(ROOT, ".env.local"), "utf8").split("\n")
    .filter(l => l.includes("=") && !l.startsWith("#"))
    .map(l => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; })
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const TYLER = "9133c4a3-2734-4390-b9b8-19ddd4eecb8e";

// 0-comment $10 Opire items — best candidates (less competition, concrete Go bugs)
const CANDIDATES = [
  {
    url: "https://github.com/Tylerx3udv/cli/issues/1",
    title: "Fix StringSliceFlag Precedence: CLI Arguments Should Override EnvVars",
    repo: "Tylerx3udv/cli",
    reward_usd: 10,
    score: 42,
  },
  {
    url: "https://github.com/Tylerx3udv/go-github/issues/1",
    title: "Handle HTTP-date format in Retry-After header for Secondary Rate Limiting",
    repo: "Tylerx3udv/go-github",
    reward_usd: 10,
    score: 42,
  },
  {
    url: "https://github.com/BernhardPierno25/kafka-go/issues/1",
    title: "Prevent WriteMessages from Returning Context Timeout After Messages Are Sent",
    repo: "BernhardPierno25/kafka-go",
    reward_usd: 10,
    score: 42,
  },
  {
    url: "https://github.com/LiliannaBruflat83/chi/issues/1",
    title: "Prevent Middleware Chain Execution After Writing Response / Calling Abort()",
    repo: "LiliannaBruflat83/chi",
    reward_usd: 10,
    score: 42,
  },
  {
    url: "https://github.com/rachelealicek/grpc-go/issues/1",
    title: "Prevent Indefinite Client Block During Concurrent Stream Cancellation",
    repo: "rachelealicek/grpc-go",
    reward_usd: 10,
    score: 42,
  },
  {
    url: "https://github.com/davontepowlowsk1i/Apache-Pulsar/issues/1",
    title: "Fix Consumer Stalling After Topic Ownership Transfer (Broker Unload)",
    repo: "davontepowlowsk1i/Apache-Pulsar",
    reward_usd: 10,
    score: 38,
  },
  {
    url: "https://github.com/thaohuynh14zc/spf13-cobra/issues/5",
    title: "Fix: Preserve original request path via X-Forwarded-Uri during session",
    repo: "thaohuynh14zc/spf13-cobra",
    reward_usd: 10,
    score: 38,
  },
];

console.log(`Queueing ${CANDIDATES.length} candidates for Tyler...\n`);

let queued = 0;
let skipped = 0;

for (const c of CANDIDATES) {
  // Check if already in DB
  const { data: existing } = await db.from("income_opportunities")
    .select("id,status")
    .eq("user_id", TYLER)
    .eq("url", c.url)
    .maybeSingle();

  if (existing) {
    console.log(`  SKIP [${existing.status}] ${c.title.slice(0, 55)}`);
    skipped++;
    continue;
  }

  // Insert into income_opportunities as queued
  const { data: opp, error: oppErr } = await db.from("income_opportunities").insert({
    user_id: TYLER,
    url: c.url,
    title: c.title,
    score: c.score,
    reward_usd: c.reward_usd,
    source: "opire",
    status: "queued",
    tags: ["opire", "bounty", "go"],
    description: `Opire $${c.reward_usd} bounty on ${c.repo}. 0 competing PRs.`,
    created_at: new Date().toISOString(),
  }).select("id").single();

  if (oppErr) {
    console.log(`  ERR upsert opp: ${oppErr.message}`);
    continue;
  }

  // Insert into work queue
  const { error: wqErr } = await db.from("income_work_queue").insert({
    user_id: TYLER,
    opportunity_id: opp.id,
    title: c.title,
    reward_usd: c.reward_usd,
    source_url: c.url,
    status: "pending",
    created_at: new Date().toISOString(),
  });

  if (wqErr) {
    console.log(`  ERR insert wq: ${wqErr.message}`);
    continue;
  }

  console.log(`  QUEUED $${c.reward_usd} ${c.title.slice(0, 55)}`);
  queued++;
}

console.log(`\nDone: queued=${queued} skipped=${skipped}`);
