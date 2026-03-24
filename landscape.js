/**
 * routes/landscape.js — POST /api/query/landscape
 * Built from: Landscape_2026_Jan_Feb_Updated.csv
 * Rows: 15,955  |  States: CA, FL, TX  |  Year: 2026
 */
import { Router } from "express";
import { getStore }                              from "../data/csvLoader.js";
import { filterRows, distribution, uniqueValues } from "../data/queryEngine.js";

const router = Router();

const toNum = (v) => {
  if (v === null || v === undefined || v === "") return NaN;
  return Number(String(v).replace(/[,$%]/g, "").trim());
};
const avg = (arr) => {
  const valid = arr.filter((n) => !isNaN(n));
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
};
const pct = (part, total) => total > 0 ? ((part / total) * 100).toFixed(1) + "%" : "N/A";
const numericStar = (row) => { const v = toNum(row.star_rating); return isNaN(v) ? null : v; };

const groupCount = (rows, col, limit = 20) => {
  const freq = {};
  for (const r of rows) { const k = r[col] ?? "Unknown"; freq[k] = (freq[k] || 0) + 1; }
  return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([value, count]) => ({ value, count, pct: pct(count, rows.length) }));
};

const groupAgg = (rows, groupCol, numCol, limit = 20) => {
  const buckets = {};
  for (const r of rows) {
    const k = r[groupCol] ?? "Unknown";
    if (!buckets[k]) buckets[k] = { count: 0, sum: 0, vals: [] };
    buckets[k].count++;
    const n = toNum(r[numCol]);
    if (!isNaN(n)) { buckets[k].sum += n; buckets[k].vals.push(n); }
  }
  return Object.entries(buckets).sort((a, b) => b[1].count - a[1].count).slice(0, limit)
    .map(([key, b]) => ({
      parent_organization: key,
      plan_count: b.count,
      avg_premium: b.vals.length ? parseFloat((b.sum / b.vals.length).toFixed(2)) : null,
    }));
};

router.post("/", (req, res, next) => {
  try {
    const rows = getStore("landscape");
    if (!rows.length) {
      return res.json({ warning: "Landscape CSV not loaded. Place file in /csv/landscape.csv and restart.", data: [] });
    }

    const { market, year, plan_type, snp, contract_category } = req.body;

    // ── Build filters using real column names ──────────────────────────
    // Column map (Claude tool param → CSV column header):
    //   state 2-letter  → statecode
    //   state full name → State
    //   county          → County
    //   year            → Year
    //   plan_type       → plan_type        (HMO / Local PPO / HMO-POS / Regional PPO / PFFS)
    //   payor           → parent_organization
    //   contract_id     → Contract_ID
    //   premium C+D     → Monthly_Consolidated_Premium_C_D
    //   premium C only  → Premium_C_new
    //   premium D only  → Premium_D_new
    //   moop            → In_network_MOOP_Amount
    //   star_rating num → star_rating
    //   star_rating str → Overall_Star_Rating
    //   snp flag        → SNP              (Yes / No)
    //   snp type        → Special_Needs_Plan_Type
    //   contract cat    → Contract Category Type  (MAPD / SNP / MA)
    //   drug benefit    → Drug_Benefit_Type (Enhanced / Basic / Not Applicable)
    //   drug deductible → Annual_Drug_Deductible
    //   part_d flag     → PartD            (Yes / No)
    //   org name        → Organization_Name
    //   plan_name       → Plan_Name
    //   key_segment     → key_segment1
    //   cpid            → CPID
    //   part_c_summary  → 2026 Part C Summary
    //   part_d_summary  → 2026 Part D Summary

    const filters = {};
    if (year) filters["Year"] = String(year);

    if (market && market.toLowerCase() !== "national") {
      const m = market.trim();
      if (m.length === 2) {
        filters["statecode"] = m.toUpperCase();
      } else if (["california", "florida", "texas"].includes(m.toLowerCase())) {
        filters["State"] = m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
      } else {
        filters["County"] = m;
      }
    }

    if (plan_type && plan_type !== "ALL") filters["plan_type"] = plan_type;
    if (snp === "yes")  filters["SNP"] = "Yes";
    if (snp === "no")   filters["SNP"] = "No";
    if (contract_category) filters["Contract Category Type"] = contract_category;

    const filtered = filterRows(rows, filters);
    const total = filtered.length;

    // ── Compute metrics ────────────────────────────────────────────────
    const zeroPremium = filtered.filter((r) => toNum(r["Monthly_Consolidated_Premium_C_D"]) === 0);
    const snpPlans    = filtered.filter((r) => r["SNP"] === "Yes");
    const mapdPlans   = filtered.filter((r) => r["Contract Category Type"] === "MAPD");
    const maOnly      = filtered.filter((r) => r["Contract Category Type"] === "MA");
    const partD       = filtered.filter((r) => r["PartD"] === "Yes");

    const premiums = filtered.map((r) => toNum(r["Monthly_Consolidated_Premium_C_D"])).filter((n) => !isNaN(n));
    const sorted   = [...premiums].sort((a, b) => a - b);
    const median   = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
    const moops    = filtered.map((r) => toNum(r["In_network_MOOP_Amount"])).filter((n) => !isNaN(n));

    const starRows  = filtered.filter((r) => numericStar(r) !== null);
    const starVals  = starRows.map(numericStar);
    const avgStar   = avg(starVals);
    const fourPlus  = starRows.filter((r) => numericStar(r) >= 4);

    res.json({
      market:          market || "National (CA + FL + TX)",
      year:            year   || 2026,
      filters_applied: filters,

      summary: {
        total_plans:                 total,
        unique_parent_orgs:          uniqueValues(filtered, "parent_organization").length,
        unique_contracts:            uniqueValues(filtered, "Contract_ID").length,
        zero_premium_plans:          zeroPremium.length,
        zero_premium_pct:            pct(zeroPremium.length, total),
        snp_plans:                   snpPlans.length,
        snp_pct:                     pct(snpPlans.length, total),
        mapd_plans:                  mapdPlans.length,
        ma_only_plans:               maOnly.length,
        part_d_plans:                partD.length,
      },

      premium_stats: {
        avg_premium:    premiums.length ? parseFloat((premiums.reduce((a,b)=>a+b,0)/premiums.length).toFixed(2)) : null,
        median_premium: median,
        min_premium:    premiums.length ? Math.min(...premiums) : null,
        max_premium:    premiums.length ? Math.max(...premiums) : null,
        zero_dollar_pct: pct(zeroPremium.length, total),
      },

      moop_stats: {
        avg_moop: moops.length ? parseFloat((moops.reduce((a,b)=>a+b,0)/moops.length).toFixed(0)) : null,
        min_moop: moops.length ? Math.min(...moops) : null,
        max_moop: moops.length ? Math.max(...moops) : null,
      },

      star_stats: {
        avg_star_rating:      avgStar ? parseFloat(avgStar.toFixed(2)) : null,
        four_plus_star_plans: fourPlus.length,
        four_plus_star_pct:   pct(fourPlus.length, starRows.length),
        star_distribution:    groupCount(filtered.filter(r => numericStar(r) !== null), "Overall_Star_Rating"),
      },

      by_parent_organization: groupAgg(filtered, "parent_organization", "Monthly_Consolidated_Premium_C_D"),
      plan_type_distribution: groupCount(filtered, "plan_type"),
      snp_type_distribution:  groupCount(filtered, "Special_Needs_Plan_Type"),
      drug_benefit_distribution: groupCount(filtered, "Drug_Benefit_Type"),
      contract_category_dist: groupCount(filtered, "Contract Category Type"),
      by_county:              groupCount(filtered, "County", 20),
      by_state:               groupCount(filtered, "State"),

      available_filters: {
        states:     uniqueValues(rows, "statecode"),
        plan_types: uniqueValues(rows, "plan_type"),
        parent_orgs: uniqueValues(rows, "parent_organization").slice(0, 25),
        snp_types:  uniqueValues(rows, "Special_Needs_Plan_Type"),
        years:      uniqueValues(rows, "Year"),
      },

      source: "CMS Medicare Advantage Landscape File — PY2026 (Jan/Feb update)",
      note:   "This dataset covers California, Florida, and Texas only.",
    });

  } catch (err) { next(err); }
});

export default router;
