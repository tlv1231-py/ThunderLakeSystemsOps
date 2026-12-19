/**
 * Create work queue entries for all income_opportunities with status="queued"
 * that have no existing pending/in_progress WQ entry.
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

// All queued opportunities for Tyler
const { data: opps } = await db.from("income_opportunities")
  .select("id,title,score,reward_usd,url,repo_url,source,description,estimated_hours")
  .eq("user_id", TYLER)
  .eq("status", "queued")
  .order("score", { ascending: false });

console.log(`Queued opportunities: ${opps?.length ?? 0}\n`);

let created = 0;
let skipped = 0;

for (const opp of opps ?? []) {
  // Check if already in WQ
  const { data: existing } = await db.from("income_work_queue")
    .select("id,status")
    .eq("user_id", TYLER)
    .eq("opportunity_id", opp.id)
    .maybeSingle();

  if (existing) {
    skipped++;
    continue;
  }

  const reward = opp.reward_usd ?? 10;
  const { error } = await db.from("income_work_queue").insert({
    engine: "bounty",
    user_id: TYLER,
    opportunity_id: opp.id,
    title: opp.title,
    description: (opp.description ?? "").slice(0, 2000),
    expected_usd: reward,
    estimated_hours: opp.estimated_hours,
    repo_url: opp.repo_url ?? opp.url?.replace(/\/issues\/\d+$/, ""),
    status: "pending",
    priority: opp.score >= 55 ? 1 : opp.score >= 45 ? 2 : 3,
    progress_pct: 0,
    requires_approval: false,
    progress_note: `Auto-queued Opire $${reward} bounty (score ${opp.score})`,
  });

  if (error) {
    console.log(`  ERR ${opp.title.slice(0, 50)}: ${error.message}`);
  } else {
    console.log(`  WQ+ score=${opp.score} $${reward} ${opp.title.slice(0, 55)}`);
    created++;
  }
}

console.log(`\nCreated ${created} WQ entries, skipped ${skipped} (already had WQ).`);
console.log(`\nRun the pipeline: node scripts/income-agent.mjs`);
