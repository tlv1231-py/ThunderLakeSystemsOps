/**
 * Directly insert best Opire items into the work queue for immediate pipeline processing.
 * These items are now source="opire" / status="discovered" but won't be auto-queued
 * until v58 deploys. By inserting to WQ directly we avoid the pg_cron re-dismiss race.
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

// Fetch discovered Opire items sorted by score desc for Tyler
const { data: opps } = await db.from("income_opportunities")
  .select("id,title,score,reward_usd,url,source,tags")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .eq("status", "discovered")
  .gte("score", 35)
  .order("score", { ascending: false })
  .limit(50);

console.log(`Found ${opps?.length ?? 0} discovered Opire items (score>=35)\n`);

let queued = 0;

for (const opp of opps ?? []) {
  // Check if already in WQ
  const { data: existing } = await db.from("income_work_queue")
    .select("id,status")
    .eq("user_id", TYLER)
    .eq("opportunity_id", opp.id)
    .maybeSingle();

  if (existing) {
    console.log(`  SKIP [${existing.status}] ${opp.title.slice(0, 55)}`);
    continue;
  }

  // Mark opp as queued
  await db.from("income_opportunities")
    .update({ status: "queued" })
    .eq("id", opp.id);

  // Insert WQ entry
  const { error } = await db.from("income_work_queue").insert({
    engine: "bounty",
    user_id: TYLER,
    opportunity_id: opp.id,
    title: opp.title,
    expected_usd: opp.reward_usd ?? 10,
    repo_url: opp.url.replace(/\/issues\/\d+$/, ""),
    description: `Opire $${opp.reward_usd ?? 10} bounty — score ${opp.score}`,
    status: "pending",
    priority: opp.score >= 50 ? 2 : 3,
    progress_pct: 0,
    requires_approval: false,
    progress_note: `Direct-queued (score ${opp.score}, $${opp.reward_usd ?? 10}) — Opire bounty`,
  });

  if (error) {
    console.log(`  ERR ${opp.title.slice(0,40)}: ${error.message}`);
  } else {
    console.log(`  QUEUED score=${opp.score} $${opp.reward_usd ?? 10} ${opp.title.slice(0, 55)}`);
    queued++;
  }
}

console.log(`\nQueued ${queued} items. Run: node scripts/income-agent.mjs`);
