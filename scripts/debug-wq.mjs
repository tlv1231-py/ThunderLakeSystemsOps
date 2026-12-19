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

// All WQ items for Tyler
const { data: wq, error } = await db.from("income_work_queue")
  .select("id,status,expected_usd,title,user_id,opportunity_id,progress_note")
  .eq("user_id", TYLER)
  .order("status");

if (error) console.log("Error:", error.message);

const byStatus = {};
for (const i of wq ?? []) byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
console.log("WQ by status:", byStatus);
console.log("Total:", wq?.length ?? 0);

console.log("\nPending items:");
(wq ?? []).filter(i => i.status === "pending").forEach(i =>
  console.log(`  $${i.expected_usd} ${i.title?.slice(0, 55)}`)
);

// Check if we might be filtering by wrong user_id
const { data: allWq } = await db.from("income_work_queue")
  .select("user_id,status,title")
  .eq("status", "pending")
  .limit(10);
console.log("\nAll pending WQ (no user filter):", allWq?.length ?? 0);
allWq?.forEach(i => console.log(`  user=${i.user_id?.slice(0,8)} ${i.title?.slice(0,50)}`));

// Check sample columns
const { data: sample } = await db.from("income_work_queue").select("*").limit(1).single();
if (sample) console.log("\nWQ columns:", Object.keys(sample).join(", "));
