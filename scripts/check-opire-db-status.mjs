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

// All Opire items in DB
const { data } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,url,open_prs")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .order("score", { ascending: false });

console.log("=== ALL OPIRE ITEMS IN DB (" + (data?.length ?? 0) + ") ===");
for (const o of data ?? []) {
  const { data: wq } = await db.from("income_work_queue").select("status").eq("opportunity_id", o.id).eq("user_id", TYLER).limit(1);
  console.log("score=" + o.score + " $" + (o.reward_usd ?? "null") + " status=" + o.status + " wq=" + (wq?.[0]?.status ?? "none"));
  console.log("  " + o.title?.slice(0, 70));
  console.log("  " + o.url);
}

// Specifically check the 3 Opire API items
const urls = [
  "https://github.com/rodrigompy/bugb/issues/1",
  "https://github.com/radumarias/rencfs/issues/3",
  "https://github.com/flowese/UdioWrapper/issues/7",
];
console.log("\n=== OPIRE API ITEMS - DB CHECK ===");
for (const url of urls) {
  const { data: items } = await db.from("income_opportunities").select("id,title,score,status,reward_usd").eq("user_id", TYLER).eq("url", url);
  if (items?.length) {
    console.log("FOUND:", url);
    for (const o of items) console.log("  score=" + o.score + " $" + o.reward_usd + " status=" + o.status + " " + o.title?.slice(0, 50));
  } else {
    console.log("MISSING:", url);
  }
}
