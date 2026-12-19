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

const { data } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,reward_raw,url,open_prs,tags,description")
  .eq("user_id", TYLER)
  .eq("status", "discovered")
  .gt("reward_usd", 0)
  .order("reward_usd", { ascending: false });

for (const o of data ?? []) {
  console.log("score=" + o.score + " $" + o.reward_usd + " open_prs=" + (o.open_prs ?? "?"));
  console.log("  title:", o.title?.slice(0, 80));
  console.log("  url:", o.url);
  console.log("  tags:", JSON.stringify(o.tags));
  console.log("  raw:", o.reward_raw);
  console.log("  desc(200):", o.description?.slice(0, 200)?.replace(/\n/g, " "));
  console.log();
}
