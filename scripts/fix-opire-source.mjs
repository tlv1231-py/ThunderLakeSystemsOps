/**
 * Update source="opire" for all discovered items that have the "opire" label tag.
 * These were found via GitHub search but ARE Opire bounties — fix the source.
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

// Update ALL discovered/dismissed items with opire tag to source="opire"
// (they were found via GitHub search but are Opire-funded bounties)
const { data: all, error } = await db.from("income_opportunities")
  .select("id,title,source,score,reward_usd,status,tags")
  .eq("source", "github")
  .in("status", ["discovered", "queued"]);

const items = (all ?? []).filter(i => Array.isArray(i.tags) && i.tags.some(t => String(t).toLowerCase() === "opire"));

if (error) { console.error(error.message); process.exit(1); }
console.log(`Found ${items?.length ?? 0} github-sourced items with opire tag\n`);

if (items?.length) {
  const ids = items.map(i => i.id);
  const { error: upErr } = await db.from("income_opportunities")
    .update({ source: "opire" })
    .in("id", ids);

  if (upErr) {
    console.error("Update error:", upErr.message);
  } else {
    console.log(`Updated ${ids.length} items to source="opire"`);
    items.forEach(i => console.log(`  score=${i.score} $${i.reward_usd ?? "?"} [${i.status}] ${i.title.slice(0, 55)}`));
  }
}

console.log("\nNext pg_cron scan will queue those with score>=35.");
