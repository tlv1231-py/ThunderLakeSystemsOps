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

// Check MRG items
const { data: mrg } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,reward_raw,url,open_prs,tags,description")
  .eq("user_id", TYLER)
  .ilike("title", "% MRG]%")
  .order("score", { ascending: false });

console.log("=== MRG-TITLED ITEMS ===");
for (const o of mrg ?? []) {
  console.log("score=" + o.score + " $" + (o.reward_usd ?? "null") + " " + o.status);
  console.log("  title:", o.title?.slice(0, 80));
  console.log("  url:", o.url);
  console.log("  raw:", o.reward_raw);
  console.log("  tags:", JSON.stringify(o.tags));
  console.log("  desc(100):", o.description?.slice(0, 100)?.replace(/\n/g, " "));
  console.log();
}

// Also check "Full sovereignty and network exit test" item
const { data: fsov } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,reward_raw,url,description,tags")
  .eq("user_id", TYLER)
  .ilike("title", "%Full sovereignty%");

for (const o of fsov ?? []) {
  console.log("FSOV: score=" + o.score + " $" + (o.reward_usd ?? "null") + " " + o.status);
  console.log("  url:", o.url);
  console.log("  raw:", o.reward_raw);
  console.log("  desc(200):", o.description?.slice(0, 200)?.replace(/\n/g, " "));
  console.log("  tags:", JSON.stringify(o.tags));
  console.log();
}
