/**
 * routes/eligibles.js — POST /api/query/eligibles
 */
import { Router } from "express";
import { getStore } from "../data/csvLoader.js";
import { queryRows } from "../data/queryEngine.js";
const router = Router();
const COL = { state: "state", county: "county", year: "year", segment: "segment", count: "eligible_count" };
router.post("/", (req, res, next) => {
  try {
    const rows = getStore("eligibles");
    if (!rows.length) return res.json({ warning: "eligibles.csv not loaded", data: [] });
    const { state, county, year, segment } = req.body;
    const filters = {};
    if (state)   filters[COL.state]   = state;
    if (county)  filters[COL.county]  = county;
    if (year)    filters[COL.year]    = String(year);
    if (segment && segment !== "all") filters[COL.segment] = segment;
    const result = queryRows(rows, { filters, groupBy: COL.state, metrics: [COL.count], sortBy: `${COL.count}_total`, limit: 60 });
    res.json({ total_matched: result.total_matched, results: result.groups, source: "Eligibles CSV" });
  } catch (err) { next(err); }
});
export default router;
