/**
 * The suite's timings, from vitest's JSON reports (CI writes one per shard: test-report.json).
 *
 *   npm run test:timings -- summary test-report.json             # the slow tests, as Markdown (CI appends it to the job's summary)
 *   npm run test:timings -- update report-1.json report-2.json   # write each file's seconds into test-timings.json (the shards' plan)
 *
 * To refresh test-timings.json: download the `test-report-*` artifacts of a green CI run and run `update` on them all.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

interface Report {
  testResults: Array<{ name: string; startTime: number; endTime: number; assertionResults: Array<{ fullName: string; duration?: number | null; status: string }> }>;
}

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const SLOW = 20_000;
const [command, ...files] = process.argv.slice(2);
const reports = files.map((f) => JSON.parse(readFileSync(f, "utf8")) as Report);
const rel = (p: string) => relative(root, p).split("\\").join("/");

if (command === "summary") {
  const slow = reports
    .flatMap((r) => r.testResults.flatMap((f) => f.assertionResults.filter((t) => (t.duration ?? 0) >= SLOW).map((t) => ({ file: rel(f.name), name: t.fullName, ms: t.duration! }))))
    .sort((a, b) => b.ms - a.ms);
  const files = reports.flatMap((r) => r.testResults.map((f) => ({ file: rel(f.name), ms: f.endTime - f.startTime }))).sort((a, b) => b.ms - a.ms);
  const s = (ms: number) => `${Math.round(ms / 1000)} s`;
  const out = [`### Tests over ${SLOW / 1000} s (${slow.length})`, "", ...(slow.length ? ["| Time | File | Test |", "|---:|---|---|", ...slow.map((t) => `| ${s(t.ms)} | ${t.file} | ${t.name.replaceAll("|", "\\|")} |`)] : ["None."]), "", "### Slowest files", "", "| Time | File |", "|---:|---|", ...files.slice(0, 10).map((f) => `| ${s(f.ms)} | ${f.file} |`), ""];
  console.log(out.join("\n"));
} else if (command === "update") {
  const path = resolve(root, "test-timings.json");
  const timings = JSON.parse(readFileSync(path, "utf8")) as Record<string, number>;
  for (const r of reports) for (const f of r.testResults) timings[rel(f.name)] = Math.max(0.1, Math.round((f.endTime - f.startTime) / 100) / 10);
  writeFileSync(path, JSON.stringify(Object.fromEntries(Object.entries(timings).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  console.log(`Updated ${path} from ${reports.length} report(s).`);
} else {
  console.error("Usage: test-timings.ts summary <report.json>... | update <report.json>...");
  process.exit(1);
}
