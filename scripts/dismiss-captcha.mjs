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

// Dismiss CAPTCHA-related items
const { data: captchaItems } = await db.from("income_opportunities")
  .select("id,title,source,status")
  .eq("user_id", TYLER)
  .ilike("title", "%hcapcha%");

console.log(`CAPTCHA items found: ${captchaItems?.length ?? 0}`);
for (const item of captchaItems ?? []) {
  console.log(`  Dismissing: [${item.status}] ${item.title.slice(0, 55)}`);
  await db.from("income_opportunities").update({ status: "dismissed" }).eq("id", item.id);
  await db.from("income_work_queue")
    .update({ status: "failed", progress_note: "Dismissed: CAPTCHA bypass is prohibited" })
    .eq("opportunity_id", item.id)
    .eq("user_id", TYLER);
}

// Also dismiss the $3 internal agent task
const { data: agentTask } = await db.from("income_opportunities")
  .select("id,title,status")
  .eq("user_id", TYLER)
  .ilike("title", "%Agent Task%Algora%");

console.log(`Agent task items: ${agentTask?.length ?? 0}`);
for (const item of agentTask ?? []) {
  console.log(`  Dismissing: ${item.title.slice(0, 55)}`);
  await db.from("income_opportunities").update({ status: "dismissed" }).eq("id", item.id);
  await db.from("income_work_queue")
    .update({ status: "failed", progress_note: "Dismissed: internal agent task, not a real bounty" })
    .eq("opportunity_id", item.id)
    .eq("user_id", TYLER);
}

// Also find and check the rencfs/c1work items
const { data: misc } = await db.from("income_opportunities")
  .select("id,title,score,reward_usd,source,status,url")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .eq("status", "queued")
  .in("title", ["docs: add Windows support implementation research", "c1work"]);

console.log(`\nMisc Opire items just re-queued: ${misc?.length ?? 0}`);
misc?.forEach(i => console.log(`  [${i.status}] score=${i.score} $${i.reward_usd} ${i.title.slice(0,55)}\n    ${i.url}`));
