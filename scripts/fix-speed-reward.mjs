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

// Fix "Fix speed" item — reward should be $10 (from "10$" tag), not $5 (from "5K reward" tag misparse)
const { data: items } = await db.from("income_opportunities")
  .select("id,title,reward_usd,tags")
  .eq("user_id", TYLER)
  .ilike("title", "%Fix speed%")
  .eq("source", "opire");

for (const item of items ?? []) {
  console.log("Fixing:", item.title, "— current reward:", item.reward_usd, "tags:", JSON.stringify(item.tags));
  // "10$" tag → $10
  await db.from("income_opportunities").update({ reward_usd: 10 }).eq("id", item.id).eq("user_id", TYLER);
  console.log("Set reward_usd = 10");
}
