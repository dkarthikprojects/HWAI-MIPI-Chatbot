/**
 * data/queryEngine.js
 * ─────────────────────────────────────────────────────────────────────────
 * Lightweight in-memory query engine for CSV-loaded data.
 * Supports filtering, grouping, and numeric aggregation.
 *
 * Usage:
 *   import { queryRows } from "./queryEngine.js";
 *
 *   const result = queryRows(rows, {
 *     filters:  { state: "FL", year: "2024", plan_type: "HMO" },
 *     groupBy:  "payor",
 *     metrics:  ["enrollment_count"],   // numeric columns to sum/avg
 *     limit:    20,
 *   });
 */

/* ── Core filter function ─────────────────────────────────────────────── */

/**
 * Filter rows by an object of { column: value } pairs.
 * Values are matched case-insensitively as strings.
 * Arrays of values are treated as OR matches.
 * null / undefined filter values are ignored.
 */
export function filterRows(rows, filters = {}) {
  if (!rows?.length) return [];

  return rows.filter((row) =>
    Object.entries(filters).every(([col, val]) => {
      if (val === null || val === undefined || val === "" || val === "ALL") return true;

      const cell = String(row[col] ?? "").toLowerCase().trim();

      if (Array.isArray(val)) {
        return val.some((v) => cell === String(v).toLowerCase().trim());
      }

      return cell === String(val).toLowerCase().trim();
    })
  );
}

/* ── Numeric helpers ──────────────────────────────────────────────────── */

function toNumber(val) {
  if (val === null || val === undefined || val === "") return NaN;
  return Number(String(val).replace(/[,%$]/g, "").trim());
}

function sum(rows, col) {
  return rows.reduce((acc, r) => {
    const n = toNumber(r[col]);
    return isNaN(n) ? acc : acc + n;
  }, 0);
}

function avg(rows, col) {
  const valid = rows.map((r) => toNumber(r[col])).filter((n) => !isNaN(n));
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}

function pct(part, total) {
  return total > 0 ? ((part / total) * 100).toFixed(1) + "%" : "N/A";
}

/* ── Grouping ─────────────────────────────────────────────────────────── */

/**
 * Group rows by a column, returning a map of { groupValue → row[] }.
 */
export function groupRows(rows, groupByCol) {
  if (!groupByCol) return { ALL: rows };

  return rows.reduce((acc, row) => {
    const key = row[groupByCol] ?? "Unknown";
    if (!acc[key]) acc[key] = [];
    acc[key].push(row);
    return acc;
  }, {});
}

/* ── Aggregation ──────────────────────────────────────────────────────── */

/**
 * Aggregate a group of rows.
 * - metrics: array of column names to sum (numeric)
 * - averages: array of column names to average
 */
export function aggregateGroup(rows, { metrics = [], averages = [] } = {}) {
  const result = { count: rows.length };

  for (const col of metrics) {
    result[`${col}_total`] = sum(rows, col);
  }

  for (const col of averages) {
    const a = avg(rows, col);
    result[`${col}_avg`] = a !== null ? parseFloat(a.toFixed(2)) : null;
  }

  return result;
}

/* ── Main query function ──────────────────────────────────────────────── */

/**
 * Query in-memory rows with filter + group + aggregate in one call.
 *
 * @param {object[]} rows       — raw CSV rows from getStore()
 * @param {object}   options
 *   filters   {object}   — { col: value } equality filters
 *   groupBy   {string}   — column to group results by
 *   metrics   {string[]} — numeric cols to SUM per group
 *   averages  {string[]} — numeric cols to AVERAGE per group
 *   sortBy    {string}   — key in result to sort descending
 *   limit     {number}   — max number of results to return
 *
 * @returns {object} { total_matched, groups: [...] }
 */
export function queryRows(rows, {
  filters  = {},
  groupBy  = null,
  metrics  = [],
  averages = [],
  sortBy   = null,
  limit    = 50,
} = {}) {
  const filtered = filterRows(rows, filters);
  const grouped  = groupRows(filtered, groupBy);

  let results = Object.entries(grouped).map(([groupValue, groupRows]) => ({
    [groupBy || "group"]: groupValue,
    ...aggregateGroup(groupRows, { metrics, averages }),
    sample_row: groupRows[0],         // first raw row for field access in routes
  }));

  if (sortBy) {
    results.sort((a, b) => (b[sortBy] ?? 0) - (a[sortBy] ?? 0));
  }

  if (limit) results = results.slice(0, limit);

  return {
    total_matched: filtered.length,
    groups:        results,
  };
}

/* ── Distribution helper (for premium, star ratings etc.) ─────────────── */

/**
 * Compute a frequency distribution of values in a column.
 * Returns array sorted by count desc: [{ value, count, pct }]
 */
export function distribution(rows, col, topN = 10) {
  const freq = {};
  for (const row of rows) {
    const v = row[col] ?? "Unknown";
    freq[v] = (freq[v] || 0) + 1;
  }

  return Object.entries(freq)
    .map(([value, count]) => ({ value, count, pct: pct(count, rows.length) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, topN);
}

/* ── Unique values helper ─────────────────────────────────────────────── */

export function uniqueValues(rows, col) {
  return [...new Set(rows.map((r) => r[col]).filter(Boolean))].sort();
}
