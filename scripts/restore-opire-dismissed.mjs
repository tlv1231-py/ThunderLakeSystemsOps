// Un-dismiss Opire items that are in real repos (not fake/stub patterns)
// and haven't been tried yet (no WQ entry). Re-sets them to "discovered"
// so the re-queue sweep picks them up on next scan.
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

// Fake repo patterns to skip (from memory + discover route)
const FAKE_PATTERNS = [
  "awesome-agent-bounties", "bounty-scout", "bountyscout", "frantic-board",
  "bug-bounty", "/issues/1$", // single-issue fake repos
];

const { data: dismissed } = await db.from("income_opportunities")
  .select("id, title, score, reward_usd, url, repo_url, open_prs")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .eq("status", "dismissed")
  .gte("score", 35)
  .order("score", { ascending: false });

console.log(`Dismissed Opire items with score>=35: ${dismissed?.length ?? 0}`);

// Check which have no WQ entry (never been tried)
const toRestore = [];
for (const opp of dismissed ?? []) {
  const urlLow = (opp.url ?? "").toLowerCase();
  const isFake = FAKE_PATTERNS.some(p => urlLow.includes(p));
  if (isFake) { console.log(`  SKIP fake: ${opp.title?.slice(0,50)}`); continue; }

  // Check no WQ entry exists
  const { data: wq } = await db.from("income_work_queue")
    .select("id, status")
    .eq("opportunity_id", opp.id)
    .maybeSingle();

  if (wq) { console.log(`  SKIP has-WQ [${wq.status}]: ${opp.title?.slice(0,50)}`); continue; }

  toRestore.push(opp);
  console.log(`  RESTORE score=${opp.score} $${opp.reward_usd ?? "?"} prs=${opp.open_prs ?? "?"}: ${opp.title?.slice(0,55)}`);
}

console.log(`\nRestoring ${toRestore.length} items to "discovered"...`);
if (toRestore.length > 0) {
  const { error } = await db.from("income_opportunities")
    .update({ status: "discovered" })
    .in("id", toRestore.map(o => o.id));
  if (error) console.error("Error:", error.message);
  else console.log(`Done — ${toRestore.length} Opire items restored. Next scan will re-queue eligible ones.`);
}
