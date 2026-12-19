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

// Top discovered GitHub items (all statuses) with score >= 50
const { data: items } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,reward_raw,source,tags,open_prs,url")
  .eq("user_id", TYLER)
  .eq("source", "github")
  .gte("score", 50)
  .order("score", { ascending: false })
  .limit(30);

console.log("=== TOP GITHUB ITEMS (score>=50) ===");
for (const o of items ?? []) {
  const { data: wq } = await db.from("income_work_queue").select("status,progress_note")
    .eq("opportunity_id", o.id).eq("user_id", TYLER).limit(1);
  const wqNote = wq?.[0] ? wq[0].status + "(" + (wq[0].progress_note ?? "").slice(0, 30) + ")" : "none";
  console.log("score=" + o.score + " $" + (o.reward_usd ?? "null") + " status=" + o.status + " open_prs=" + (o.open_prs ?? "?") + " wq=" + wqNote);
  console.log("  " + o.title?.slice(0, 80));
  if (o.reward_raw) console.log("  raw:", o.reward_raw);
}
