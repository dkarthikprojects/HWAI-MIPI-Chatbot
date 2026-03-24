/**
 * routes/enrollment.js — POST /api/query/enrollment
 * ─────────────────────────────────────────────────────────────────────────
 * Stub — wire COLUMN_MAP once enrollment.csv is added to /csv/
 */
import { Router } from "express";
import { getStore }                              from "../data/csvLoader.js";
import { queryRows, distribution, uniqueValues } from "../data/queryEngine.js";

const router = Router();

const COLUMN_MAP = {
  state:       "state",
  county:      "county",
  year:        "year",
  plan_type:   "plan_type",
  payor:       "organization_name",
  contract_id: "contract_number",
  enrollment:  "enrollment",       // numeric
  premium:     "premium",
};

router.post("/", (req, res, next) => {
  try {
    const { filters = {}, metrics = [], group_by } = req.body;
    const rows = getStore("enrollment");

    if (!rows.length) return res.json({ warning: "enrollment.csv not loaded", data: [] });

    const csvFilters = {};
    if (filters.state)       csvFilters[COLUMN_MAP.state]       = filters.state;
    if (filters.county)      csvFilters[COLUMN_MAP.county]      = filters.county;
    if (filters.year)        csvFilters[COLUMN_MAP.year]        = String(filters.year);
    if (filters.plan_type)   csvFilters[COLUMN_MAP.plan_type]   = filters.plan_type;
    if (filters.payor)       csvFilters[COLUMN_MAP.payor]       = filters.payor;
    if (filters.contract_id) csvFilters[COLUMN_MAP.contract_id] = filters.contract_id;

    const groupByCol = group_by ? COLUMN_MAP[group_by] || group_by : COLUMN_MAP.payor;

    const result = queryRows(rows, {
      filters:  csvFilters,
      groupBy:  groupByCol,
      metrics:  [COLUMN_MAP.enrollment],
      averages: [COLUMN_MAP.premium],
      sortBy:   `${COLUMN_MAP.enrollment}_total`,
      limit:    25,
    });

    res.json({
      filters_applied:    filters,
      total_rows_matched: result.total_matched,
      results:            result.groups.map((g) => ({
        [group_by || "payor"]: g[groupByCol],
        enrollment_total:      g[`${COLUMN_MAP.enrollment}_total`],
        plan_count:            g.count,
      })),
      source: "Enrollment CSV — MIPI POWER HOUSE",
    });
  } catch (err) { next(err); }
});

export default router;
