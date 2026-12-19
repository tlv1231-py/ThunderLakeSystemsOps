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

// All in-flight items (all pages)
const { data: wq } = await db.from("income_work_queue")
  .select("id,title,status,expected_usd,pr_url,progress_note,opportunity_id,created_at")
  .eq("user_id", TYLER)
  .in("status", ["pending", "submitted", "review"])
  .order("created_at", { ascending: false })
  .limit(100);

console.log("=== ALL IN-FLIGHT / PENDING ===");
for (const w of wq ?? []) {
  console.log("[" + w.status + "] $" + (w.expected_usd ?? "null") + " " + (w.title ?? "").slice(0, 65));
  if (w.progress_note) console.log("  note: " + w.progress_note.slice(0, 80));
}
console.log("\nTotal:", wq?.length);
