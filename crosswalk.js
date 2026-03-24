/**
 * routes/crosswalk.js — POST /api/query/crosswalk
 */
import { Router } from "express";
import { getStore } from "../data/csvLoader.js";
import { queryRows } from "../data/queryEngine.js";
const router = Router();
router.post("/", (req, res, next) => {
  try {
    const rows = getStore("crosswalk");
    if (!rows.length) return res.json({ warning: "crosswalk.csv not loaded", data: [] });
    const { from_contract, to_contract, year, state, payor } = req.body;
    const filters = {};
    if (from_contract) filters["from_contract"] = from_contract;
    if (to_contract)   filters["to_contract"]   = to_contract;
    if (year)          filters["year"]           = String(year);
    if (state)         filters["state"]          = state;
    if (payor)         filters["organization_name"] = payor;
    const result = queryRows(rows, { filters, groupBy: "state", metrics: ["beneficiary_count"], sortBy: "beneficiary_count_total", limit: 55 });
    res.json({ total_matched: result.total_matched, results: result.groups, source: "Crosswalk CSV" });
  } catch (err) { next(err); }
});
export default router;
