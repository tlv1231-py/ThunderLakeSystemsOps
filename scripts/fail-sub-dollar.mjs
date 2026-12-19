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

// Mark all pending WQ items with expected_usd < 1 as failed
const { data: items } = await db.from("income_work_queue")
  .select("id,title,expected_usd,opportunity_id")
  .eq("user_id", TYLER)
  .eq("status", "pending")
  .lt("expected_usd", 1);

for (const item of items ?? []) {
  console.log("Failing sub-$1 item:", item.title?.slice(0, 70), "— $" + item.expected_usd);
  await db.from("income_work_queue").update({
    status: "failed",
    progress_note: "Sub-$1 reward not worth pursuing ($" + item.expected_usd + "). Minimum reward threshold is $5."
  }).eq("id", item.id);
  if (item.opportunity_id) {
    await db.from("income_opportunities").update({ status: "dismissed" }).eq("id", item.opportunity_id).eq("user_id", TYLER);
  }
}

console.log("Done:", (items ?? []).length, "items failed");
