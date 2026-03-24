/**
 * data/csvLoader.js
 * ─────────────────────────────────────────────────────────────────────────
 * Loads all domain CSV files into memory on server startup.
 * Each domain is an array of plain JS objects (one per row).
 *
 * TO ADD A NEW CSV:
 *   1. Add an entry to DATA_SOURCES below (key = domain name, path = CSV file)
 *   2. Access it anywhere via:  import { getStore } from "./csvLoader.js"
 *                                const rows = getStore("landscape")
 */

import fs   from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* ── Configuration — add your CSV file paths here ─────────────────────── */
const DATA_SOURCES = {
  landscape:  "Landscape_2026_Jan_Feb_Updated.csv",   // ← Your first file goes here
  enrollment: "enrollment.csv",
  eligibles:  "eligibles.csv",
  benefits:   "benefits.csv",
  stars:      "stars.csv",
  formulary:  "formulary.csv",
  crosswalk:  "crosswalk.csv",
};

/* In-memory store — populated at startup */
const store = {};

/**
 * Parse a single CSV file into an array of row objects.
 * All column names are normalised: lowercase + underscores.
 */
function loadCSV(filePath) {
  if (!fs.existsSync(filePath)) {
    console.warn(`  ⚠  CSV not found, skipping: ${filePath}`);
    return [];
  }

  const raw = fs.readFileSync(filePath, "utf8");

  const records = parse(raw, {
    columns: (headers) =>
      headers.map((h) =>
        h.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "")
      ),
    skip_empty_lines: true,
    trim: true,
  });

  console.log(`  ✓  Loaded ${records.length.toLocaleString()} rows — ${path.basename(filePath)}`);
  return records;
}

/**
 * Boot-time initialiser — call once from server.js.
 * Loads every CSV defined in DATA_SOURCES.
 */
export async function initAllDataSources() {
  const csvDir = path.resolve(__dirname, "../csv");

  for (const [domain, filename] of Object.entries(DATA_SOURCES)) {
    const filePath = path.join(csvDir, filename);
    store[domain]  = loadCSV(filePath);
  }

  const total = Object.values(store).reduce((s, rows) => s + rows.length, 0);
  console.log(`\n📦  ${total.toLocaleString()} total rows loaded across ${Object.keys(store).length} domains.\n`);
}

/**
 * Get the in-memory rows for a given domain.
 * Returns [] if the domain was never loaded (e.g., CSV missing).
 */
export function getStore(domain) {
  return store[domain] ?? [];
}
