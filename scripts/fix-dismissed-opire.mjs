/**
 * Restore dismissed Opire items that were incorrectly blocked by /^🎯\s/.
 * Sets reward_usd from their "$N" label and resets status to "discovered"
 * so the next pg_cron scan will pick them up and auto-queue.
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

// Find ALL dismissed Opire items whose title starts with 🎯 (incorrectly blocked)
const { data: dismissed, error } = await db.from("income_opportunities")
  .select("id,title,reward_usd,tags,score,source,url")
  .eq("source", "opire")
  .eq("status", "dismissed")
  .like("title", "🎯%");

if (error) { console.error("Query error:", error.message); process.exit(1); }
console.log(`Found ${dismissed?.length ?? 0} dismissed Opire items starting with 🎯\n`);

function extractRewardFromTags(tags) {
  for (const tag of (tags ?? [])) {
    const m = tag.match(/^\$(\d+(?:\.\d+)?)$/);
    if (m) return parseFloat(m[1]);
  }
  return null;
}

let restored = 0;
let skipped = 0;

for (const item of dismissed ?? []) {
  const reward = item.reward_usd ?? extractRewardFromTags(item.tags);

  if (item.score < 30 && !reward) {
    console.log(`  SKIP low-score (${item.score}) no-reward: ${item.title.slice(0, 55)}`);
    skipped++;
    continue;
  }

  const { error: upErr } = await db.from("income_opportunities")
    .update({
      status: "discovered",
      reward_usd: reward,
      reward_raw: reward ? `$${reward}` : null,
    })
    .eq("id", item.id);

  if (upErr) {
    console.log(`  ERR: ${upErr.message}`);
  } else {
    console.log(`  RESTORED score=${item.score} $${reward ?? "?"} ${item.title.slice(0, 55)}`);
    restored++;
  }
}

console.log(`\nDone: restored=${restored} skipped=${skipped}`);
console.log(`Next pg_cron scan will auto-queue eligible items (source=opire, score>=35).`);
