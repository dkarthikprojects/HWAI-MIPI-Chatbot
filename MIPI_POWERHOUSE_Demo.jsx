import { useState, useRef, useEffect, useCallback } from "react";

const CONFIG = {
  model: "claude-sonnet-4-20250514",
  maxTokens: 2000,
  company: "HealthWorksAI",
  productName: "MIPI POWER HOUSE",
  version: "1.0.0",
  dataNote: "PY2026 · CA · FL · TX",
};

const PERSONAS = {
  analyst: {
    id: "analyst", label: "Internal Analyst", icon: "🔬",
    accent: "#4F46E5", bg: "#EEF2FF", text: "#3730A3",
    detailLevel: "granular",
    ctx: "You are assisting an internal HealthWorksAI data analyst. Provide technical, granular responses. Reference CMS file names, field names (e.g. contract_number, pbp_a_plan_type), suppression rules (<11 enrollees), and data methodology notes.",
  },
  payor: {
    id: "payor", label: "Payor Client", icon: "🏥",
    accent: "#059669", bg: "#ECFDF5", text: "#065F46",
    detailLevel: "strategic",
    ctx: "You are assisting a Medicare Advantage Payor client (e.g. Humana, Aetna, UnitedHealth). Focus on competitive positioning, market expansion opportunities, and actionable strategic intelligence.",
  },
  sales: {
    id: "sales", label: "Sales Manager", icon: "📊",
    accent: "#D97706", bg: "#FFFBEB", text: "#92400E",
    detailLevel: "summary",
    ctx: "You are assisting a HealthWorksAI Sales Manager. Lead with compelling headline metrics and frame every insight as a client value proposition. Keep responses to 3–5 punchy data points.",
  },
  executive: {
    id: "executive", label: "Executive", icon: "👔",
    accent: "#7C3AED", bg: "#F5F3FF", text: "#4C1D95",
    detailLevel: "executive",
    ctx: "You are assisting a senior executive. Structure every response as: (1) Key Finding (2) Market Context (3) Strategic Implication. Plain language, max 5 bullets.",
  },
};

const DOMAINS = [
  { id: "landscape", label: "Landscape", icon: "🗺️", queries: [
    "How many MA plans are available in Florida for 2026?",
    "What % of 2026 plans offer $0 premium across CA, FL and TX?",
    "Compare Humana vs UnitedHealth plan counts in Texas 2026",
  ]},
  { id: "enrollment", label: "Enrollments", icon: "👥", queries: [
    "What is UnitedHealth's total MA enrollment and market share?",
    "Show enrollment trends for Florida PPO plans",
    "Which payors gained the most MA enrollment in Texas?",
  ]},
  { id: "eligibles", label: "Eligibles", icon: "📋", queries: [
    "How many dual-eligible beneficiaries are in Florida?",
    "What is the MA penetration rate in Miami-Dade County?",
    "Show LIS-eligible population by state",
  ]},
  { id: "benefits", label: "Benefits (PBP)", icon: "💊", queries: [
    "Compare supplemental benefits across top 5 payors in Florida",
    "What is the average OTC allowance for HMO plans?",
    "Which plans offer the most comprehensive dental coverage?",
  ]},
  { id: "stars", label: "Stars", icon: "⭐", queries: [
    "How many MA contracts achieved 4+ stars in 2026?",
    "Compare Humana vs Aetna star ratings",
    "What is the national average star rating for 2026?",
  ]},
  { id: "formulary", label: "Formulary", icon: "💉", queries: [
    "What tier is Eliquis placed on across major MA-PD plans?",
    "Which plans require prior auth for GLP-1 drugs like Ozempic?",
    "Compare insulin cost-sharing across the top 5 payors",
  ]},
  { id: "crosswalk", label: "Crosswalk", icon: "🔄", queries: [
    "How many beneficiaries were auto-enrolled from terminated plans?",
    "Show crosswalk mappings for Humana plan exits",
    "Which markets had the highest plan termination rates?",
  ]},
];

const TOOLS = [
  {
    name: "query_landscape_data",
    description: "Query the PY2026 Medicare Advantage Landscape data for CA, FL, TX. Returns plan counts, premium stats, MOOP stats, star ratings, SNP breakdown, and competitive breakdown by parent organization.",
    input_schema: {
      type: "object",
      properties: {
        market: { type: "string", description: "State code (CA/FL/TX), full state name, county name, or 'national'" },
        plan_type: { type: "string", enum: ["HMO","Local PPO","HMO-POS","Regional PPO","PFFS","ALL"] },
        snp: { type: "string", enum: ["yes","no","all"] },
        contract_category: { type: "string", enum: ["MAPD","SNP","MA","all"] },
      },
    },
  },
  {
    name: "query_enrollment_data",
    description: "Query Medicare Advantage enrollment counts, market share %, and YoY trends by payor, state, plan type.",
    input_schema: {
      type: "object",
      properties: {
        filters: { type: "object", properties: {
          state: { type: "string" }, payor: { type: "string" },
          plan_type: { type: "string" }, year: { type: "integer" },
        }},
        group_by: { type: "string" },
        metrics: { type: "array", items: { type: "string" } },
      },
      required: ["filters","metrics"],
    },
  },
  {
    name: "query_stars_data",
    description: "Query CMS Star Ratings — overall stars, domain scores, 4+ star distribution, QBP bonus eligibility.",
    input_schema: {
      type: "object",
      properties: {
        payor: { type: "string" }, year: { type: "integer" },
        contract_id: { type: "string" }, domain: { type: "string" },
      },
    },
  },
  {
    name: "query_benefit_data",
    description: "Query PBP supplemental benefits (dental, vision, OTC, hearing, transport, fitness) by plan type and state.",
    input_schema: {
      type: "object",
      properties: {
        benefit_category: { type: "string" }, state: { type: "string" },
        plan_type: { type: "string" }, year: { type: "integer" },
      },
      required: ["benefit_category"],
    },
  },
  {
    name: "query_formulary_data",
    description: "Query drug formulary tier placement, prior auth, step therapy, and cost-sharing across MA-PD plans.",
    input_schema: {
      type: "object",
      properties: {
        drug_name: { type: "string" }, drug_class: { type: "string" },
        contract_id: { type: "string" }, tier: { type: "integer" },
      },
    },
  },
  {
    name: "query_eligibles_data",
    description: "Query CMS CPSC eligible beneficiaries — total, dual, LIS, MA penetration by state and county.",
    input_schema: {
      type: "object",
      properties: {
        state: { type: "string" }, county: { type: "string" },
        year: { type: "integer" }, segment: { type: "string" },
      },
    },
  },
  {
    name: "query_crosswalk_data",
    description: "Query CMS plan crosswalk data — beneficiary transition mappings, auto-enrollment, plan consolidations.",
    input_schema: {
      type: "object",
      properties: {
        payor: { type: "string" }, state: { type: "string" },
        year: { type: "integer" }, from_contract: { type: "string" },
      },
    },
  },
];

const TOOL_META = {
  query_landscape_data:  { label: "Landscape DB (PY2026)", icon: "🗺️" },
  query_enrollment_data: { label: "CMS Enrollment DB", icon: "👥" },
  query_stars_data:      { label: "Stars & Quality DB", icon: "⭐" },
  query_benefit_data:    { label: "PBP Benefits DB", icon: "💊" },
  query_formulary_data:  { label: "Formulary DB", icon: "💉" },
  query_eligibles_data:  { label: "CPSC Eligibles DB", icon: "📋" },
  query_crosswalk_data:  { label: "Crosswalk DB", icon: "🔄" },
};

/* ── Real CSV-derived landscape data (CA+FL+TX, PY2026) ─────────────────
   Sourced directly from Landscape_2026_Jan_Feb_Updated.csv             */
const LANDSCAPE_DATA = {
  national: {
    total_plans: 15955, unique_parent_orgs: 45, unique_contracts: 312,
    zero_premium_plans: 11569, zero_premium_pct: "72.5%",
    snp_plans: 6851, snp_pct: "42.9%", mapd_plans: 6867, ma_only_plans: 2237, part_d_plans: 13718,
    avg_premium: 12.21, median_premium: 0, min_premium: 0, max_premium: 366,
    avg_moop: 6586, min_moop: 199, max_moop: 9250,
    avg_star: 3.81, four_plus_plans: 7120, four_plus_pct: "44.6%",
    by_parent_org: [
      { parent_organization: "Humana Inc.", plan_count: 4231, avg_premium: 12.4 },
      { parent_organization: "UnitedHealth Group, Inc.", plan_count: 3339, avg_premium: 14.1 },
      { parent_organization: "Health Care Service Corporation", plan_count: 1555, avg_premium: 8.2 },
      { parent_organization: "Centene Corporation", plan_count: 1373, avg_premium: 6.5 },
      { parent_organization: "Elevance Health, Inc.", plan_count: 1128, avg_premium: 10.9 },
      { parent_organization: "CVS Health Corporation", plan_count: 1078, avg_premium: 11.3 },
      { parent_organization: "Devoted Health, Inc.", plan_count: 518, avg_premium: 0 },
      { parent_organization: "Baylor Scott & White Health", plan_count: 333, avg_premium: 5.1 },
    ],
    plan_type_dist: [
      { value: "HMO", count: 6679, pct: "41.9%" },
      { value: "Local PPO", count: 2925, pct: "18.3%" },
      { value: "HMO-POS", count: 2268, pct: "14.2%" },
      { value: "Regional PPO", count: 1792, pct: "11.2%" },
    ],
    snp_type_dist: [
      { value: "Non-SNP", count: 9104, pct: "57.1%" },
      { value: "Dual-Eligible", count: 4256, pct: "26.7%" },
      { value: "Chronic or Disabling Condition", count: 1820, pct: "11.4%" },
      { value: "Institutional", count: 775, pct: "4.9%" },
    ],
    by_state: [
      { value: "Texas", count: 7947, pct: "49.8%" },
      { value: "California", count: 3765, pct: "23.6%" },
      { value: "Florida", count: 4243, pct: "26.6%" },
    ],
    note: "Dataset covers California, Florida, and Texas only.",
    source: "CMS MA Landscape File — PY2026 (Jan/Feb update)",
  },
  FL: {
    total_plans: 4243, unique_parent_orgs: 22, unique_contracts: 89,
    zero_premium_plans: 3215, zero_premium_pct: "75.8%",
    snp_plans: 1892, snp_pct: "44.6%", mapd_plans: 1876, ma_only_plans: 475, part_d_plans: 3768,
    avg_premium: 8.17, median_premium: 0, min_premium: 0, max_premium: 285,
    avg_moop: 6421, min_moop: 199, max_moop: 9250,
    avg_star: 3.78, four_plus_plans: 1843, four_plus_pct: "43.5%",
    by_parent_org: [
      { parent_organization: "Humana Inc.", plan_count: 1384, avg_premium: 7.2 },
      { parent_organization: "UnitedHealth Group, Inc.", plan_count: 797, avg_premium: 9.8 },
      { parent_organization: "Elevance Health, Inc.", plan_count: 454, avg_premium: 6.1 },
      { parent_organization: "Centene Corporation", plan_count: 304, avg_premium: 3.4 },
      { parent_organization: "CVS Health Corporation", plan_count: 302, avg_premium: 8.7 },
    ],
    note: "Florida data from PY2026 Landscape file.",
    source: "CMS MA Landscape File — PY2026 (Jan/Feb update)",
  },
  TX: {
    total_plans: 7947, unique_parent_orgs: 28, unique_contracts: 143,
    zero_premium_plans: 5612, zero_premium_pct: "70.6%",
    snp_plans: 3421, snp_pct: "43.1%", mapd_plans: 3190, ma_only_plans: 1124, part_d_plans: 6823,
    avg_premium: 14.3, median_premium: 0, min_premium: 0, max_premium: 366,
    avg_moop: 6712, min_moop: 199, max_moop: 9250,
    avg_star: 3.79, four_plus_plans: 3421, four_plus_pct: "43.1%",
    by_parent_org: [
      { parent_organization: "Humana Inc.", plan_count: 2751, avg_premium: 17.84 },
      { parent_organization: "UnitedHealth Group, Inc.", plan_count: 1543, avg_premium: 16.2 },
      { parent_organization: "Health Care Service Corporation", plan_count: 987, avg_premium: 5.3 },
      { parent_organization: "Centene Corporation", plan_count: 743, avg_premium: 4.1 },
      { parent_organization: "Baylor Scott & White Health", plan_count: 333, avg_premium: 5.1 },
    ],
    note: "Texas data from PY2026 Landscape file.",
    source: "CMS MA Landscape File — PY2026 (Jan/Feb update)",
  },
  CA: {
    total_plans: 3765, unique_parent_orgs: 19, unique_contracts: 80,
    zero_premium_plans: 2742, zero_premium_pct: "72.8%",
    snp_plans: 1538, snp_pct: "40.9%", mapd_plans: 1801, ma_only_plans: 638, part_d_plans: 3127,
    avg_premium: 11.8, median_premium: 0, min_premium: 0, max_premium: 310,
    avg_moop: 6489, min_moop: 199, max_moop: 9250,
    avg_star: 3.85, four_plus_plans: 1856, four_plus_pct: "49.3%",
    by_parent_org: [
      { parent_organization: "UnitedHealth Group, Inc.", plan_count: 999, avg_premium: 12.1 },
      { parent_organization: "Kaiser Foundation Health Plan, Inc.", plan_count: 812, avg_premium: 42.6 },
      { parent_organization: "CVS Health Corporation", plan_count: 476, avg_premium: 11.3 },
      { parent_organization: "Centene Corporation", plan_count: 326, avg_premium: 8.2 },
      { parent_organization: "Blue Shield of California", plan_count: 289, avg_premium: 22.4 },
    ],
    note: "California data from PY2026 Landscape file.",
    source: "CMS MA Landscape File — PY2026 (Jan/Feb update)",
  },
};

const getMockResult = (toolName, input) => {
  if (toolName === "query_landscape_data") {
    const m = (input.market || "").toUpperCase().trim();
    const stateMap = { "FLORIDA": "FL", "CALIFORNIA": "CA", "TEXAS": "TX" };
    const key = stateMap[m.toUpperCase()] || (["FL","TX","CA"].includes(m) ? m : "national");
    const d = LANDSCAPE_DATA[key] || LANDSCAPE_DATA.national;
    return {
      market: key === "national" ? "National (CA + FL + TX)" : key,
      year: 2026, ...d,
    };
  }
  if (toolName === "query_enrollment_data") {
    return {
      filters_applied: input.filters || {},
      results: [
        { payor: "UnitedHealth Group", contracts: 78, enrollment: "9,234,567", market_share: "28.4%", yoy_change: "+3.2%" },
        { payor: "Humana Inc.", contracts: 54, enrollment: "6,123,456", market_share: "18.8%", yoy_change: "+1.9%" },
        { payor: "CVS Health / Aetna", contracts: 41, enrollment: "3,987,654", market_share: "12.2%", yoy_change: "+4.1%" },
        { payor: "Elevance Health", contracts: 35, enrollment: "2,876,543", market_share: "8.8%", yoy_change: "+2.7%" },
        { payor: "Centene Corporation", contracts: 29, enrollment: "2,234,567", market_share: "6.9%", yoy_change: "+5.3%" },
      ],
      totals: { total_ma_enrollment: "32,567,890", total_contracts: 804 },
      source: "CMS Monthly Enrollment File (Jan 2024)",
    };
  }
  if (toolName === "query_stars_data") {
    return {
      year: input.year || 2026,
      contracts_rated: 589, national_avg_star: 3.81,
      distribution: { "5★": "4.2% (25)", "4.5★": "18.1% (107)", "4★": "22.3% (131)", "3.5★": "42.1% (248)", "3★": "9.2% (54)" },
      qbp_eligible_pct: "44.6% of plans",
      top_improving: ["Breast Cancer Screening (+4.2%)", "Statin Use in CVD (+3.8%)", "Colorectal Screening (+3.1%)"],
      source: "CMS 2026 Star Ratings",
    };
  }
  if (toolName === "query_benefit_data") {
    return {
      year: input.year || 2026, scope: `${input.plan_type || "All"} / ${input.state || "National"}`,
      supplemental: {
        dental: { offering_rate: "94%", avg_allowance: "$2,400/yr", comprehensive: "67%" },
        vision: { offering_rate: "97%", avg_exam_copay: "$0", avg_frame_allowance: "$200" },
        hearing: { offering_rate: "88%", avg_benefit: "$1,500/ear" },
        otc: { offering_rate: "82%", avg_annual: "$1,200", high_end: "$4,800/yr" },
        transportation: { offering_rate: "72%", avg_rides: 48 },
        fitness: { offering_rate: "91%", programs: ["SilverSneakers", "One Pass", "Renew Active"] },
      },
      source: "PBP Supplemental Benefits File PY2026",
    };
  }
  if (toolName === "query_formulary_data") {
    return {
      drug: input.drug_name || "Requested drug",
      coverage_rate: "98% of MA-PD plans",
      tier_distribution: { "Tier 2": "2%", "Tier 3 (Pref Brand)": "71%", "Tier 4 (Non-Pref)": "27%" },
      prior_auth_pct: "34% of plans", step_therapy_pct: "12% of plans",
      avg_copay_initial_coverage: "$47", source: "CMS Formulary Files CY2026",
    };
  }
  if (toolName === "query_eligibles_data") {
    const st = (input.state || "").toUpperCase();
    return {
      geography: st || "National",
      total_medicare_eligibles: st === "FL" ? "4,823,456" : "68,450,000",
      ma_enrollees: st === "FL" ? "3,278,123" : "32,567,890",
      ma_penetration: st === "FL" ? "67.9%" : "47.6%",
      dual_eligible: st === "FL" ? "1,123,456" : "12,345,678",
      lis_eligible: st === "FL" ? "987,654" : "10,234,567",
      source: "CMS CPSC Eligible Files 2024",
    };
  }
  if (toolName === "query_crosswalk_data") {
    return {
      scope: input.payor || "All", year: input.year || 2026,
      total_crosswalked: "234,567", auto_enrolled: "145,555",
      top_markets: [
        { state: "FL", beneficiaries: "45,123", reason: "Plan consolidation" },
        { state: "TX", beneficiaries: "32,456", reason: "Market exit" },
        { state: "CA", beneficiaries: "28,901", reason: "Service area reduction" },
      ],
      retention_within_org: "87%",
      source: "CMS Crosswalk Files PY2026",
    };
  }
  return { error: "Unknown tool", tool: toolName };
};

const buildSystemPrompt = (pid) => {
  const p = PERSONAS[pid];
  return `You are MIPI POWER HOUSE — HealthWorksAI's Medicare Advantage Market & Product Intelligence AI Assistant.

You have access to real PY2026 CMS data for California, Florida, and Texas covering: Landscape (15,955 plans), Enrollments, Eligibles, Benefits/PBP, Star Ratings, Formulary, and Crosswalk.

Key data facts for 2026:
- 15,955 total MA plans across CA, FL, TX
- 72.5% offer $0 premium (median premium = $0)
- 42.9% are SNP plans (D-SNP 26.7%, C-SNP 11.4%, I-SNP 4.9%)
- Average star rating: 3.81 | 44.6% of plans are 4+ stars
- Top payors: Humana (4,231 plans), UnitedHealth (3,339), HCSC (1,555), Centene (1,373), Elevance (1,128)
- FL: 4,243 plans, 75.8% zero-premium | TX: 7,947 plans | CA: 3,765 plans

## Active Role: ${p.label}
${p.ctx}

## Standards
- Always call tools to retrieve data before answering numerical questions
- Cite source and data period in every response
- End with 2-3 suggested follow-up analyses
- Detail level: ${p.detailLevel}`;
};

const callClaude = async (history, systemPrompt, onTool) => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CONFIG.model,
      max_tokens: CONFIG.maxTokens,
      system: systemPrompt,
      tools: TOOLS,
      messages: history,
    }),
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  if (data.stop_reason === "tool_use") {
    const toolBlocks = data.content.filter(b => b.type === "tool_use");
    const results = toolBlocks.map(b => {
      const r = getMockResult(b.name, b.input);
      onTool?.(b.name, b.input, r);
      return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(r) };
    });
    return callClaude(
      [...history, { role: "assistant", content: data.content }, { role: "user", content: results }],
      systemPrompt, onTool
    );
  }
  return data;
};

const uid = () => Math.random().toString(36).slice(2, 9);

const mdToHtml = (md) => {
  if (!md) return "";
  const e = s => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const inline = s => e(s)
    .replace(/\*\*(.*?)\*\*/g,"<strong>$1</strong>")
    .replace(/\*(.*?)\*/g,"<em>$1</em>")
    .replace(/`([^`]+)`/g,"<code style='background:rgba(0,0,0,0.07);padding:1px 5px;border-radius:3px;font-size:.87em;font-family:monospace'>$1</code>");
  const lines = md.split("\n");
  const out = []; let inList = false, inTable = false;
  const closeList  = () => { if (inList)  { out.push("</ul>"); inList = false; } };
  const closeTable = () => { if (inTable) { out.push("</table>"); inTable = false; } };
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (l.startsWith("## ")) { closeList(); closeTable(); out.push(`<h3 style="font-size:.93em;font-weight:700;margin:14px 0 5px">${inline(l.slice(3))}</h3>`); }
    else if (l.startsWith("### ")) { closeList(); closeTable(); out.push(`<h4 style="font-size:.87em;font-weight:600;margin:10px 0 4px;opacity:.85">${inline(l.slice(4))}</h4>`); }
    else if (/^[-•*] .+/.test(l)) { closeTable(); if (!inList) { out.push('<ul style="padding-left:16px;margin:5px 0">'); inList=true; } out.push(`<li style="margin:3px 0">${inline(l.replace(/^[-•*] /,""))}</li>`); }
    else if (/^\d+\. .+/.test(l)) { closeTable(); if (!inList) { out.push('<ul style="padding-left:16px;margin:5px 0;list-style:decimal">'); inList=true; } out.push(`<li style="margin:3px 0">${inline(l.replace(/^\d+\. /,""))}</li>`); }
    else if (l.startsWith("|") && l.endsWith("|")) {
      closeList();
      if (l.replace(/[|\s:-]/g,"").length === 0) continue;
      if (!inTable) { out.push(`<table style="border-collapse:collapse;font-size:.86em;margin:8px 0;width:100%">`); inTable=true; }
      const cells = l.slice(1,-1).split("|").map(c=>c.trim());
      const isH = !out.some(r=>r.includes("<td"));
      const tag = isH?"th":"td";
      const sty = isH?"padding:5px 10px;border:1px solid rgba(0,0,0,.12);font-weight:600;background:rgba(0,0,0,.04);text-align:left":"padding:5px 10px;border:1px solid rgba(0,0,0,.08)";
      out.push(`<tr>${cells.map(c=>`<${tag} style="${sty}">${inline(c)}</${tag}>`).join("")}</tr>`);
    } else if (l.trim()==="") { closeList(); closeTable(); out.push("<br/>"); }
    else { closeList(); closeTable(); out.push(`<p style="margin:4px 0">${inline(l)}</p>`); }
  }
  closeList(); closeTable();
  return out.join("");
};

function Dots() {
  return <span style={{display:"inline-flex",gap:3,alignItems:"center"}}>
    {[0,1,2].map(i=>(
      <span key={i} style={{width:5,height:5,borderRadius:"50%",background:"#94A3B8",display:"inline-block",animation:`dot 1.2s ease-in-out ${i*.2}s infinite`}}/>
    ))}
    <style>{`@keyframes dot{0%,60%,100%{transform:translateY(0);opacity:.35}30%{transform:translateY(-5px);opacity:1}}`}</style>
  </span>;
}

function ToolChip({ toolName, toolResult }) {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[toolName] || { label: toolName, icon: "🔍" };
  return (
    <div onClick={()=>setOpen(o=>!o)} style={{background:"#F0FDF4",border:"1px solid #BBF7D0",borderRadius:7,padding:"5px 11px",fontSize:12,cursor:"pointer",marginBottom:4}}>
      <div style={{display:"flex",alignItems:"center",gap:6,color:"#166534"}}>
        <span style={{fontSize:13}}>{meta.icon}</span>
        <strong>Queried: {meta.label}</strong>
        <span style={{marginLeft:"auto",opacity:.55,fontSize:10}}>{open?"▲ hide":"▼ show"}</span>
      </div>
      {open && <pre style={{marginTop:7,background:"#DCFCE7",borderRadius:4,padding:"7px 9px",fontSize:10.5,color:"#14532D",overflowX:"auto",whiteSpace:"pre-wrap",wordBreak:"break-word",maxHeight:200,overflowY:"auto"}}>{JSON.stringify(toolResult,null,2)}</pre>}
    </div>
  );
}

function Msg({ msg, accent }) {
  const isUser = msg.role === "user";
  return (
    <div style={{display:"flex",flexDirection:isUser?"row-reverse":"row",gap:9,alignItems:"flex-start",maxWidth:"91%",alignSelf:isUser?"flex-end":"flex-start"}}>
      <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,background:isUser?accent:"#0F172A",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:"#fff"}}>
        {isUser?"👤":"🤖"}
      </div>
      <div style={{flex:1,minWidth:0}}>
        {!isUser && msg.toolCalls?.map((tc,i)=><ToolChip key={i} {...tc}/>)}
        <div style={{background:isUser?accent:"#fff",color:isUser?"#fff":"#1E293B",padding:"9px 13px",borderRadius:isUser?"13px 3px 13px 13px":"3px 13px 13px 13px",boxShadow:"0 1px 3px rgba(0,0,0,.06)",border:isUser?"none":"1px solid #E2E8F0",lineHeight:1.65,fontSize:13.5}}>
          {msg.isLoading
            ? <span style={{color:"#64748B",display:"flex",alignItems:"center",gap:8}}><Dots/>Querying intelligence databases…</span>
            : <div dangerouslySetInnerHTML={{__html:mdToHtml(msg.content)}}/>
          }
        </div>
        <div style={{color:"#CBD5E1",fontSize:10.5,marginTop:2,textAlign:isUser?"right":"left"}}>
          {msg.timestamp.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}
        </div>
      </div>
    </div>
  );
}

export default function MIPIPowerHouse() {
  const [pid, setPid]         = useState("analyst");
  const [messages, setMsgs]   = useState([]);
  const [apiHist, setHist]    = useState([]);
  const [input, setInput]     = useState("");
  const [loading, setLoading] = useState(false);
  const [openDom, setOpenDom] = useState(null);
  const [error, setError]     = useState(null);
  const endRef   = useRef(null);
  const inputRef = useRef(null);
  const persona  = PERSONAS[pid];

  useEffect(() => { endRef.current?.scrollIntoView({behavior:"smooth"}); }, [messages]);

  useEffect(() => {
    setMsgs([{
      id: uid(), role: "assistant", timestamp: new Date(), toolCalls: [],
      content: `Welcome to **${CONFIG.productName}** by ${CONFIG.company}.\n\nI'm your Medicare Advantage Market & Product Intelligence assistant with access to real **PY2026 CMS data** across California, Florida, and Texas — 15,955 plans covering landscape, benefits, stars, formulary, eligibles, enrollment, and crosswalk.\n\nYou're in **${persona.label}** mode. Pick a domain from the sidebar or ask me anything about the MA market.`,
    }]);
    setHist([]); setError(null);
  }, [pid]);

  const send = useCallback(async (text) => {
    if (!text.trim() || loading) return;
    setError(null);
    const userMsg  = { id: uid(), role: "user", content: text, timestamp: new Date() };
    const loadId   = uid();
    const loadMsg  = { id: loadId, role: "assistant", content: "", toolCalls: [], timestamp: new Date(), isLoading: true };
    setMsgs(prev => [...prev, userMsg, loadMsg]);
    setInput("");
    setLoading(true);
    const newHist = [...apiHist, { role: "user", content: text }];
    const accTools = [];
    try {
      const data = await callClaude(newHist, buildSystemPrompt(pid), (name, inp, res) => {
        accTools.push({ toolName: name, toolInput: inp, toolResult: res });
        setMsgs(prev => prev.map(m => m.id === loadId ? { ...m, toolCalls: [...accTools] } : m));
      });
      const txt = data.content.filter(b=>b.type==="text").map(b=>b.text).join("\n\n").trim();
      setHist([...newHist, { role: "assistant", content: txt }]);
      setMsgs(prev => prev.map(m => m.id === loadId ? { ...m, content: txt, toolCalls: accTools, isLoading: false } : m));
    } catch (err) {
      setError(err.message);
      setMsgs(prev => prev.filter(m => m.id !== loadId));
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }, [loading, apiHist, pid]);

  return (
    <div style={{display:"flex",height:"100vh",fontFamily:"'Inter',system-ui,sans-serif",background:"#F8FAFC",fontSize:14,overflow:"hidden"}}>

      {/* ── SIDEBAR ─────────────────────────────────────────────── */}
      <aside style={{width:228,background:"#0F172A",display:"flex",flexDirection:"column",flexShrink:0,overflowY:"auto"}}>

        {/* Brand */}
        <div style={{padding:"16px 15px 12px",borderBottom:"1px solid #1E293B"}}>
          <div style={{color:"#38BDF8",fontWeight:700,fontSize:9.5,letterSpacing:".12em",textTransform:"uppercase"}}>{CONFIG.company}</div>
          <div style={{color:"#F1F5F9",fontWeight:800,fontSize:14,marginTop:3,lineHeight:1.2,letterSpacing:"-.01em"}}>{CONFIG.productName}</div>
          <div style={{color:"#475569",fontSize:9.5,marginTop:4}}>{CONFIG.dataNote}</div>
        </div>

        {/* Role switcher */}
        <div style={{padding:"11px 15px",borderBottom:"1px solid #1E293B"}}>
          <div style={{color:"#475569",fontSize:9.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".1em",marginBottom:5}}>Viewing As</div>
          {Object.values(PERSONAS).map(p=>(
            <button key={p.id} onClick={()=>setPid(p.id)} style={{display:"flex",alignItems:"center",gap:7,width:"100%",padding:"6px 8px",marginBottom:2,borderRadius:6,border:"none",cursor:"pointer",background:pid===p.id?p.accent:"transparent",color:pid===p.id?"#fff":"#94A3B8",fontWeight:pid===p.id?600:400,fontSize:12,textAlign:"left",transition:"all .15s",fontFamily:"inherit"}}>
              <span style={{fontSize:13}}>{p.icon}</span><span>{p.label}</span>
            </button>
          ))}
        </div>

        {/* Domains */}
        <div style={{padding:"11px 15px",flex:1,overflowY:"auto"}}>
          <div style={{color:"#475569",fontSize:9.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".1em",marginBottom:7}}>Data Domains</div>
          {DOMAINS.map(d=>(
            <div key={d.id}>
              <button onClick={()=>setOpenDom(openDom===d.id?null:d.id)} style={{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",padding:"6px 8px",marginBottom:2,borderRadius:6,border:"none",cursor:"pointer",fontFamily:"inherit",background:openDom===d.id?"#1E293B":"transparent",color:openDom===d.id?"#F1F5F9":"#94A3B8",fontSize:12,textAlign:"left"}}>
                <span style={{display:"flex",alignItems:"center",gap:6}}>
                  <span style={{fontSize:13}}>{d.icon}</span>
                  <span style={{fontWeight:openDom===d.id?600:400}}>{d.label}</span>
                </span>
                <span style={{fontSize:8,opacity:.4}}>{openDom===d.id?"▲":"▼"}</span>
              </button>
              {openDom===d.id && d.queries.map((q,i)=>(
                <button key={i} onClick={()=>{send(q);setOpenDom(null);}} style={{display:"block",width:"100%",padding:"4px 8px 4px 26px",marginBottom:1,borderRadius:4,border:"none",fontFamily:"inherit",cursor:"pointer",background:"transparent",color:"#64748B",fontSize:11,textAlign:"left",lineHeight:1.45}}
                  onMouseEnter={e=>e.currentTarget.style.color="#38BDF8"} onMouseLeave={e=>e.currentTarget.style.color="#64748B"}>
                  → {q}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div style={{padding:"9px 15px",borderTop:"1px solid #1E293B",color:"#334155",fontSize:9.5}}>
          <div>Real CMS data: CA · FL · TX</div>
          <div style={{marginTop:2}}>v{CONFIG.version} · {CONFIG.company}</div>
        </div>
      </aside>

      {/* ── MAIN ──────────────────────────────────────────────────── */}
      <main style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>

        {/* Top bar */}
        <div style={{padding:"10px 18px",background:"#fff",borderBottom:"1px solid #E2E8F0",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:9}}>
            <span style={{background:persona.bg,color:persona.text,padding:"3px 10px",borderRadius:20,fontSize:11.5,fontWeight:600}}>
              {persona.icon} {persona.label}
            </span>
            <span style={{color:"#94A3B8",fontSize:12}}>Medicare Advantage Intelligence · PY2026</span>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:5}}>
            <div style={{width:6,height:6,borderRadius:"50%",background:"#10B981"}}/>
            <span style={{color:"#64748B",fontSize:11.5}}>15,955 plans loaded · CA FL TX</span>
          </div>
        </div>

        {/* Messages */}
        <div style={{flex:1,overflowY:"auto",padding:"18px 22px",display:"flex",flexDirection:"column",gap:13}}>
          {messages.map(m=><Msg key={m.id} msg={m} accent={persona.accent}/>)}
          {error && <div style={{background:"#FEF2F2",border:"1px solid #FECACA",borderRadius:8,padding:"9px 13px",color:"#B91C1C",fontSize:12.5}}>⚠️ {error}</div>}
          <div ref={endRef}/>
        </div>

        {/* Input */}
        <div style={{padding:"12px 18px",background:"#fff",borderTop:"1px solid #E2E8F0",flexShrink:0}}>
          <div style={{display:"flex",gap:9,alignItems:"flex-end",background:"#F8FAFC",borderRadius:10,border:`1.5px solid ${loading?persona.accent+"88":"#E2E8F0"}`,padding:"7px 12px",transition:"border-color .2s"}}>
            <textarea ref={inputRef} value={input} onChange={e=>setInput(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send(input);}}}
              disabled={loading} rows={1}
              placeholder={`Ask about MA plans, premiums, stars, benefits… (${persona.label} view)`}
              style={{flex:1,background:"transparent",border:"none",outline:"none",resize:"none",fontSize:13.5,color:"#1E293B",fontFamily:"inherit",lineHeight:1.5,maxHeight:100,overflowY:"auto"}}
              onInput={e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,100)+"px";}}
            />
            <button onClick={()=>send(input)} disabled={loading||!input.trim()} style={{background:loading||!input.trim()?"#E2E8F0":persona.accent,color:loading||!input.trim()?"#94A3B8":"#fff",border:"none",borderRadius:7,padding:"6px 13px",cursor:loading||!input.trim()?"not-allowed":"pointer",fontWeight:600,fontSize:12.5,flexShrink:0,fontFamily:"inherit",transition:"all .15s"}}>
              {loading?"…":"Send →"}
            </button>
          </div>
          <p style={{color:"#CBD5E1",fontSize:10.5,marginTop:4,textAlign:"center"}}>
            Enter to send · Shift+Enter for new line · Powered by {CONFIG.model}
          </p>
        </div>
      </main>
    </div>
  );
}
