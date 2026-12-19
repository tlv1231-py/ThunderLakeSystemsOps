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

// Find Opire items with null reward_usd but "$N" in tags
const { data: opps } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,tags,reward_raw,external_id")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .is("reward_usd", null);

console.log("=== OPIRE ITEMS WITH NULL reward_usd ===");
let fixed = 0;
for (const o of opps ?? []) {
  console.log("score=" + o.score + " status=" + o.status, o.title?.slice(0, 60));
  console.log("  tags:", JSON.stringify(o.tags));
  console.log("  reward_raw:", o.reward_raw);

  // Try to parse reward from tags like "$10" or "10$" or "5K reward"
  const tags = o.tags ?? [];
  let parsed = null;
  for (const tag of tags) {
    const m = tag.match(/^\$(\d+)$/) || tag.match(/^(\d+)\$$/) || tag.match(/^(\d+)K\s*reward$/i);
    if (m) {
      parsed = m[1].endsWith("K") ? parseInt(m[1]) * 1000 : parseInt(m[1]);
      break;
    }
  }

  if (parsed && parsed > 0) {
    console.log("  → Fix: setting reward_usd =", parsed);
    await db.from("income_opportunities").update({ reward_usd: parsed }).eq("id", o.id).eq("user_id", TYLER);
    fixed++;
  }
}
console.log("\nFixed:", fixed, "items");
