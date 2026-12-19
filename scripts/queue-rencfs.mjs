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

// Find rencfs
const { data: opp, error } = await db.from("income_opportunities")
  .select("*")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .eq("status", "discovered")
  .maybeSingle();

if (error) { console.error("Query error:", error.message); process.exit(1); }
if (!opp) { console.log("No opire discovered items for Tyler — checking queued...");
  const { data: q } = await db.from("income_opportunities")
    .select("id, title, status, score, reward_usd")
    .eq("user_id", TYLER)
    .eq("source", "opire");
  console.log("All Tyler opire items:", JSON.stringify(q));
  process.exit(0);
}

console.log(`Found: ${opp.title} (score=${opp.score}, $${opp.reward_usd})`);

// Check if already in WQ
const { data: existing } = await db.from("income_work_queue")
  .select("id, status")
  .eq("opportunity_id", opp.id)
  .eq("user_id", TYLER)
  .maybeSingle();

if (existing) {
  console.log(`Already in WQ: [${existing.status}] ${existing.id}`);
  process.exit(0);
}

// Queue it
await db.from("income_opportunities").update({ status: "queued" }).eq("id", opp.id);
const { data: wq, error: wqErr } = await db.from("income_work_queue").insert({
  engine: "bounty",
  title: opp.title,
  description: opp.description,
  status: "pending",
  priority: 3,
  expected_usd: opp.reward_usd,
  estimated_hours: opp.estimated_hours,
  opportunity_id: opp.id,
  repo_url: opp.repo_url,
  requires_approval: false,
  progress_note: `Manually queued (score ${opp.score}, $${opp.reward_usd ?? 0}) — Opire threshold lowered`,
  progress_pct: 0,
  user_id: TYLER,
}).select("id").single();

if (wqErr) { console.error("WQ insert error:", wqErr.message); process.exit(1); }
console.log(`✅ Queued! WQ id=${wq.id}`);
console.log(`URL: ${opp.url}`);
