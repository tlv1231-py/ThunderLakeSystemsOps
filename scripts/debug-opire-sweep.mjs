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

// Check open_prs for all Opire items
const { data: opps } = await db.from("income_opportunities")
  .select("id,title,score,status,source,reward_usd,tags,open_prs")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .in("status", ["discovered", "queued"]);

console.log("=== OPIRE ITEMS WITH open_prs ===");
for (const o of opps ?? []) {
  const { data: wq } = await db.from("income_work_queue")
    .select("id,status,progress_note")
    .eq("opportunity_id", o.id)
    .eq("user_id", TYLER);

  const reward = o.reward_usd ?? 0;
  const openPrs = o.open_prs ?? null;
  const sweepReady = o.score >= 30 && (openPrs ?? 0) < 5 && reward > 0;
  console.log("OPP score=" + o.score + " $" + o.reward_usd + " open_prs=" + o.open_prs + " status=" + o.status, o.title?.slice(0, 55));
  console.log("  sweepReady=" + sweepReady + " (score>=30:" + (o.score >= 30) + " open_prs<5:" + ((openPrs ?? 0) < 5) + " reward>0:" + (reward > 0) + ")");
  console.log("  WQ:", (wq ?? []).length === 0 ? "none" : (wq ?? []).map(w => w.status + "(" + w.progress_note?.slice(0, 40) + ")").join(", "));
}

// Now try to directly queue the eligible ones
console.log("\n=== ATTEMPTING DIRECT QUEUE OF ELIGIBLE MISSED ITEMS ===");
for (const o of opps ?? []) {
  const reward = o.reward_usd ?? 0;
  const openPrs = o.open_prs ?? 0;
  if (o.status !== "discovered") continue;
  if (o.score < 30 || openPrs >= 5 || reward <= 0) {
    console.log("SKIP:", o.title?.slice(0, 55), "(reward=" + reward + " open_prs=" + openPrs + ")");
    continue;
  }

  // Check for existing pending/in_progress WQ entry
  const { data: existing } = await db.from("income_work_queue")
    .select("id,status")
    .eq("opportunity_id", o.id)
    .eq("user_id", TYLER)
    .in("status", ["pending", "in_progress"]);

  if ((existing ?? []).length > 0) {
    console.log("SKIP (existing WQ):", o.title?.slice(0, 55));
    continue;
  }

  // Insert WQ entry
  const { data: inserted, error } = await db.from("income_work_queue").insert({
    engine:            "bounty",
    title:             o.title,
    description:       o.description,
    status:            "pending",
    priority:          3,
    expected_usd:      o.reward_usd,
    estimated_hours:   o.estimated_hours,
    opportunity_id:    o.id,
    repo_url:          o.repo_url,
    requires_approval: false,
    progress_note:     "Re-queued manually (score " + o.score + ", $" + (o.reward_usd ?? 0) + ")",
    progress_pct:      0,
    user_id:           TYLER,
  }).select("id");

  if (error) {
    console.log("ERROR inserting WQ for:", o.title?.slice(0, 55), error.message);
  } else {
    // Update opportunity status to queued
    await db.from("income_opportunities").update({ status: "queued" }).eq("id", o.id).eq("user_id", TYLER);
    console.log("QUEUED:", o.title?.slice(0, 55), "→ WQ id:", inserted?.[0]?.id);
  }
}
