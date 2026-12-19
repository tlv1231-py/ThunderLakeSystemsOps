/**
 * Check why the $10 Opire items were dismissed and attempt to re-queue.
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

const URLS = [
  "https://github.com/Tylerx3udv/cli/issues/1",
  "https://github.com/Tylerx3udv/go-github/issues/1",
  "https://github.com/BernhardPierno25/kafka-go/issues/1",
  "https://github.com/LiliannaBruflat83/chi/issues/1",
  "https://github.com/rachelealicek/grpc-go/issues/1",
];

for (const url of URLS) {
  const { data } = await db.from("income_opportunities")
    .select("id,title,score,reward_usd,status,tags,description")
    .eq("user_id", TYLER)
    .eq("url", url)
    .maybeSingle();
  if (data) {
    console.log(`[${data.status}] score=${data.score} $${data.reward_usd} ${data.title?.slice(0, 55)}`);
    console.log(`  tags: ${(data.tags ?? []).join(",")}`);
    console.log(`  desc: ${(data.description ?? "").slice(0, 150)}`);
    console.log();
  } else {
    console.log(`NOT FOUND: ${url}`);
  }
}

// Also check schema for income_opportunities columns
const { data: sample } = await db.from("income_opportunities")
  .select("*")
  .eq("user_id", TYLER)
  .limit(1)
  .single();
if (sample) {
  console.log("Sample columns:", Object.keys(sample).join(", "));
}
