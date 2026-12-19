/**
 * Fix dismissed items whose title starts with 🎯 — they may be source="github".
 * These were incorrectly blocked by /^🎯\s/ pattern.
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

// Find ALL dismissed items (any source) whose title starts with 🎯
// that also have opire in tags
const { data: dismissed, error } = await db.from("income_opportunities")
  .select("id,title,reward_usd,tags,score,source,url")
  .eq("user_id", TYLER)
  .eq("status", "dismissed")
  .like("title", "🎯%");

if (error) { console.error("Query error:", error.message); process.exit(1); }
console.log(`Found ${dismissed?.length ?? 0} dismissed items starting with 🎯\n`);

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
  const tags = item.tags ?? [];
  const hasOpireTag = tags.some(t => t.toLowerCase() === "opire");
  const reward = item.reward_usd ?? extractRewardFromTags(tags);

  console.log(`[${item.source}] score=${item.score} $${reward ?? "?"} opire=${hasOpireTag} ${item.title.slice(0, 50)}`);
  console.log(`  tags: ${tags.slice(0, 6).join(",")}`);

  if (!hasOpireTag) {
    skipped++;
    continue;
  }

  if (item.score < 30) {
    console.log(`  SKIP low-score`);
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
    console.log(`  RESTORED $${reward ?? "?"}`);
    restored++;
  }
}

console.log(`\nDone: restored=${restored} skipped=${skipped}`);
