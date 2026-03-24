/**
 * routes/stars.js — POST /api/query/stars
 */
import { Router } from "express";
import { getStore } from "../data/csvLoader.js";
import { queryRows, distribution } from "../data/queryEngine.js";
const router = Router();
router.post("/", (req, res, next) => {
  try {
    const rows = getStore("stars");
    if (!rows.length) return res.json({ warning: "stars.csv not loaded", data: [] });
    const { contract_id, payor, year, domain } = req.body;
    const filters = {};
    if (contract_id) filters["contract_id"] = contract_id;
    if (payor)       filters["organization_name"] = payor;
    if (year)        filters["year"] = String(year);
    if (domain && domain !== "all") filters["domain"] = domain;
    const result = queryRows(rows, { filters, groupBy: "overall_star_rating", sortBy: "count", limit: 10 });
    const dist = distribution(rows.filter(r => !year || r.year === String(year)), "overall_star_rating");
    res.json({ total_matched: result.total_matched, star_distribution: dist, results: result.groups, source: "Stars CSV" });
  } catch (err) { next(err); }
});
export default router;
