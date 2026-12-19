// Check Opire API directly to see pagination and item count
const res = await fetch("https://api.opire.dev/rewards", {
  headers: { "User-Agent": "TLS-Income-Agent/1.0", Accept: "application/json" },
  signal: AbortSignal.timeout(10000),
});
if (!res.ok) {
  console.log("API error:", res.status, res.statusText);
  process.exit(1);
}
const data = await res.json();
const items = Array.isArray(data) ? data : (data.items ?? data.rewards ?? data.data ?? []);
console.log("API response type:", Array.isArray(data) ? "array" : typeof data);
if (!Array.isArray(data)) console.log("Top-level keys:", Object.keys(data));
console.log("Total items:", items.length);
for (const r of items.slice(0, 10)) {
  const cents = r.pendingPrice?.value ?? r.price?.value ?? r.amount ?? 0;
  console.log("id=" + r.id + " cents=" + cents + " labels=" + JSON.stringify(r.labels ?? []) + " url=" + r.url?.slice(0, 80));
}
