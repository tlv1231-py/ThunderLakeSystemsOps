/**
 * Restore opportunities that were dismissed by the pipeline due to MIN_REWARD_USD check,
 * and restore their WQ entries to pending so the pipeline can re-process.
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

// Find WQ items that were failed for "Below minimum reward" reason
const { data: failed } = await db.from("income_work_queue")
  .select("id,title,opportunity_id,expected_usd,progress_note")
  .eq("user_id", TYLER)
  .eq("status", "failed")
  .like("progress_note", "Below minimum reward%");

console.log(`Failed WQ items (below min reward): ${failed?.length ?? 0}`);

for (const item of failed ?? []) {
  console.log(`  Restoring $${item.expected_usd}: ${item.title.slice(0, 55)}`);

  // Restore WQ to pending
  await db.from("income_work_queue")
    .update({ status: "pending", progress_note: "Restored — min reward lowered to $10" })
    .eq("id", item.id);

  // Restore opportunity to queued
  if (item.opportunity_id) {
    await db.from("income_opportunities")
      .update({ status: "queued" })
      .eq("id", item.opportunity_id);
  }
}

// Also restore anything dismissed by the cleanup sweep (source=opire, title starts 🎯)
// that happened since our DB fix
const { data: reDissmissed } = await db.from("income_opportunities")
  .select("id,title,score,reward_usd,source,tags")
  .eq("user_id", TYLER)
  .eq("status", "dismissed")
  .eq("source", "opire");

console.log(`\nOpire items dismissed: ${reDissmissed?.length ?? 0}`);
for (const item of reDissmissed ?? []) {
  if ((item.score ?? 0) >= 35) {
    console.log(`  Re-restoring score=${item.score} $${item.reward_usd}: ${item.title.slice(0, 50)}`);
    await db.from("income_opportunities")
      .update({ status: "queued" })
      .eq("id", item.id);
  }
}

console.log("\nDone. Run: node scripts/income-agent.mjs");
