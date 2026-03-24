/**
 * routes/formulary.js — POST /api/query/formulary
 */
import { Router } from "express";
import { getStore } from "../data/csvLoader.js";
import { queryRows, distribution } from "../data/queryEngine.js";
const router = Router();
router.post("/", (req, res, next) => {
  try {
    const rows = getStore("formulary");
    if (!rows.length) return res.json({ warning: "formulary.csv not loaded", data: [] });
    const { drug_name, drug_class, contract_id, tier, restriction_type } = req.body;
    const filters = {};
    if (drug_name)       filters["drug_name"]       = drug_name;
    if (drug_class)      filters["drug_class"]       = drug_class;
    if (contract_id)     filters["contract_id"]      = contract_id;
    if (tier)            filters["tier_level"]        = String(tier);
    if (restriction_type && restriction_type !== "all") filters["restriction_type"] = restriction_type;
    const result = queryRows(rows, { filters, groupBy: "tier_level", sortBy: "count", limit: 10 });
    const tierDist = distribution(rows, "tier_level");
    res.json({ total_matched: result.total_matched, tier_distribution: tierDist, results: result.groups, source: "Formulary CSV" });
  } catch (err) { next(err); }
});
export default router;
