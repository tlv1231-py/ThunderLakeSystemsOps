/**
 * Quick check: for each pending WQ item, check how many open PRs reference the issue URL.
 * Helps predict which items the pipeline will skip for competition.
 */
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
const GITHUB_TOKEN = env.GITHUB_TOKEN;
const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "TLS-Scout/1.0",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(GITHUB_TOKEN ? { Authorization: `Bearer ${GITHUB_TOKEN}` } : {}),
};

// Get all pending WQ items
const { data: wq } = await db.from("income_work_queue")
  .select("id,title,expected_usd,opportunity_id")
  .eq("user_id", TYLER)
  .eq("status", "pending")
  .order("expected_usd", { ascending: false });

console.log(`Pending WQ items: ${wq?.length ?? 0}\n`);

for (const item of (wq ?? []).slice(0, 20)) {
  // Get the opportunity URL
  const { data: opp } = await db.from("income_opportunities")
    .select("url,open_prs")
    .eq("id", item.opportunity_id)
    .maybeSingle();

  const openPRs = opp?.open_prs ?? "?";
  const viable = typeof openPRs === "number" ? openPRs < 5 : "?";

  const mark = viable === true ? "✓" : viable === false ? "✗" : "?";
  console.log(`${mark} $${item.expected_usd} [PRs=${openPRs}] ${item.title.slice(0, 60)}`);
  await new Promise(r => setTimeout(r, 50));
}
