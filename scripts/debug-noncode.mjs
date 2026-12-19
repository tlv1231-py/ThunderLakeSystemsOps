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

const NON_CODE_SIGNALS = [
  "poem", "content creation", "write a ", "generate text", "blog post",
  "copywriting", "creative writing", "logo design", "artwork", "tweet",
  "tutorial", "availability inquiry", "payment inquiry", "open bounties right now",
  "bounty discovery", "research into ", "explain how to", "list of ", "list 20 ",
  "write documentation for", "create a guide for", "collect feedback",
];

// Check the specific dismissed Opire items
const titles = [
  "S3 API Inconsistent Behavior",
  "GORM v2.24.0 Panics",
  "Handle HTTP-date format",
  "Fix StringSliceFlag",
  "Ensure Database Transaction Rollback",
  "Prevent Connection Storms",
];

for (const t of titles) {
  const { data: items } = await db.from("income_opportunities")
    .select("id,title,description,tags,status")
    .eq("user_id", TYLER)
    .ilike("title", "%" + t + "%");

  for (const o of items ?? []) {
    const text = [o.title, o.description ?? "", ...(o.tags ?? [])].join(" ").toLowerCase();
    const matches = NON_CODE_SIGNALS.filter(s => text.includes(s));
    if (matches.length > 0) {
      console.log("\nFALSE POSITIVE:", o.title?.slice(0, 70));
      console.log("  status:", o.status);
      console.log("  matching signals:", JSON.stringify(matches));
      // Show context for each match
      for (const sig of matches) {
        const idx = text.indexOf(sig);
        console.log("  context for '" + sig + "':", text.slice(Math.max(0, idx - 30), idx + sig.length + 30).replace(/\n/g, " "));
      }
    } else {
      console.log("\nNO MATCH:", o.title?.slice(0, 70), "| status:", o.status);
      console.log("  Description length:", (o.description ?? "").length);
      const { data: wq } = await db.from("income_work_queue").select("status,progress_note")
        .eq("opportunity_id", o.id).eq("user_id", TYLER);
      for (const w of wq ?? []) console.log("  WQ:", w.status, w.progress_note?.slice(0, 60));
    }
  }
}
