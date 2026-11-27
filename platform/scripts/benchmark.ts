import { performance } from "node:perf_hooks";
import { mkdir, writeFile } from "node:fs/promises";
const origin = process.env.APP_ORIGIN || "http://127.0.0.1:4310";
const demo = await fetch(origin + "/api/auth/demo", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: '{"role":"owner"}',
});
if (!demo.ok)
  throw new Error("Start the local development server before benchmarking.");
const cookie = demo.headers.get("set-cookie")!.split(";")[0],
  times: number[] = [];
for (let n = 0; n < 20; n++) {
  const t = performance.now(),
    r = await fetch(origin + "/api/overview", { headers: { Cookie: cookie } });
  if (!r.ok) throw new Error("Benchmark request failed.");
  await r.json();
  times.push(performance.now() - t);
}
times.sort((a, b) => a - b);
const report = {
  recorded_at: new Date().toISOString(),
  environment:
    "Local Windows development server; embedded PostgreSQL; synthetic 12-customer tenant",
  requests: 20,
  concurrency: 1,
  mean_ms: Number((times.reduce((n, t) => n + t, 0) / times.length).toFixed(2)),
  p50_ms: Number(times[9].toFixed(2)),
  p95_ms: Number(times[18].toFixed(2)),
  limitations:
    "Small synthetic sample, single tenant, warm runtime. Not a throughput, production PostgreSQL or customer SLA benchmark.",
};
await mkdir("test-results", { recursive: true });
await writeFile("test-results/benchmark.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
