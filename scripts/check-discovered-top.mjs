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

// Check specific items of interest
const titles = [
  "feat(validator): support custom step_size",
  "CLI: --report with an unwritable path",
  "Connect the web app to the core API",
];

for (const t of titles) {
  const { data: items } = await db.from("income_opportunities")
    .select("id,title,score,status,reward_usd,reward_raw,tags,open_prs,url,description")
    .eq("user_id", TYLER)
    .ilike("title", "%" + t + "%");

  for (const o of items ?? []) {
    const { data: wq } = await db.from("income_work_queue").select("status,progress_note")
      .eq("opportunity_id", o.id).eq("user_id", TYLER);
    console.log("score=" + o.score + " $" + (o.reward_usd ?? "null") + " status=" + o.status);
    console.log("  " + o.title?.slice(0, 80));
    console.log("  url:", o.url);
    console.log("  tags:", JSON.stringify(o.tags));
    console.log("  desc (200):", (o.description ?? "").slice(0, 200).replace(/\n/g, " "));
    for (const w of wq ?? []) console.log("  WQ:", w.status, w.progress_note?.slice(0, 60));
    console.log();
  }
}
