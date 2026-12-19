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

// Get all submitted items with their opportunity details
const { data: wq } = await db.from("income_work_queue")
  .select("id,title,status,expected_usd,pr_url,progress_note,opportunity_id")
  .eq("user_id", TYLER)
  .eq("status", "submitted")
  .order("created_at", { ascending: false });

for (const w of wq ?? []) {
  let oppInfo = "";
  if (w.opportunity_id) {
    const { data: opp } = await db.from("income_opportunities")
      .select("source,score,reward_usd,tags,external_id")
      .eq("id", w.opportunity_id).single();
    if (opp) {
      oppInfo = " | src=" + opp.source + " score=" + opp.score + " tags=" + JSON.stringify(opp.tags ?? []);
    }
  }
  console.log("[" + w.status + "] $" + (w.expected_usd ?? "null") + " | " + w.title?.slice(0, 60));
  console.log("  PR: " + (w.pr_url ?? "none"));
  if (oppInfo) console.log(" " + oppInfo);
  console.log();
}
console.log("Total submitted:", (wq ?? []).length);
