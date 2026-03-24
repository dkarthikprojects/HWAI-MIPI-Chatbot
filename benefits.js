/**
 * routes/benefits.js — POST /api/query/benefits
 */
import { Router } from "express";
import { getStore } from "../data/csvLoader.js";
import { queryRows, distribution } from "../data/queryEngine.js";
const router = Router();
router.post("/", (req, res, next) => {
  try {
    const rows = getStore("benefits");
    if (!rows.length) return res.json({ warning: "benefits.csv not loaded", data: [] });
    const { benefit_category, state, year, plan_type, contract_id } = req.body;
    const filters = {};
    if (state)       filters["state"]       = state;
    if (year)        filters["year"]        = String(year);
    if (plan_type)   filters["plan_type"]   = plan_type;
    if (contract_id) filters["contract_id"] = contract_id;
    const result = queryRows(rows, { filters, groupBy: "benefit_category", limit: 50 });
    res.json({ total_matched: result.total_matched, results: result.groups, source: "Benefits/PBP CSV" });
  } catch (err) { next(err); }
});
export default router;
