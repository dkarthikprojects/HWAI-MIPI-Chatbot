import { useState, useRef, useEffect, useCallback } from "react";

/* ═══════════════════════════════════════════════════════════════════════
 * CONFIG — Edit this block per project / deployment
 * ═══════════════════════════════════════════════════════════════════════ */
const CONFIG = {
  model: "claude-sonnet-4-20250514",
  maxTokens: 2000,
  company: "HealthWorksAI",
  productName: "MIPI POWER HOUSE",
  version: "1.0.0",
  dataYearRange: "2019–2024",
};

/* ═══════════════════════════════════════════════════════════════════════
 * PERSONAS — Role-based system prompt injection + UI theming
 * ═══════════════════════════════════════════════════════════════════════ */
const PERSONAS = {
  analyst: {
    id: "analyst", label: "Internal Analyst", icon: "🔬",
    bg: "#EEF2FF", accent: "#4F46E5", text: "#3730A3",
    detailLevel: "granular",
    contextPrompt: `You are assisting an internal HealthWorksAI data analyst. Provide technical, granular responses. Reference specific CMS file names and field names (e.g., CPSC_MONTHLY, contract_number, pbp_a_plan_type). Include data methodology notes, suppression rules (<11 enrollees), preliminary vs. final data flags, and statistical context.`,
  },
  payor: {
    id: "payor", label: "Payor Client", icon: "🏥",
    bg: "#ECFDF5", accent: "#059669", text: "#065F46",
    detailLevel: "strategic",
    contextPrompt: `You are assisting a Medicare Advantage Payor client (e.g., Humana, Aetna, UnitedHealth, Elevance). Focus on competitive positioning, market expansion opportunities, and plan performance benchmarks. Frame all insights as actionable strategic intelligence — the client wants to know what to DO with this data.`,
  },
  sales: {
    id: "sales", label: "Sales Manager", icon: "📊",
    bg: "#FFFBEB", accent: "#D97706", text: "#92400E",
    detailLevel: "summary",
    contextPrompt: `You are assisting a HealthWorksAI Sales or Account Manager. Lead with compelling market narratives and the most impressive headline metrics. Frame every insight as a client value proposition. Responses should be concise — the top 3–5 data points that would resonate in a sales conversation or demo.`,
  },
  executive: {
    id: "executive", label: "Executive", icon: "👔",
    bg: "#F5F3FF", accent: "#7C3AED", text: "#4C1D95",
    detailLevel: "executive",
    contextPrompt: `You are assisting a senior executive stakeholder. Deliver high-level summaries. Structure every response as: (1) Key Finding, (2) Market Context, (3) Strategic Implication. Plain language, no jargon, max 5 bullet points per response.`,
  },
};

/* ═══════════════════════════════════════════════════════════════════════
 * DOMAINS — Sidebar navigation + curated sample queries per domain
 * ═══════════════════════════════════════════════════════════════════════ */
const DOMAINS = [
  { id: "enrollment", label: "Enrollments", icon: "👥", queries: [
    "What is UnitedHealth's total MA enrollment and national market share in 2024?",
    "Show enrollment trends for Florida PPO plans from 2021–2024",
    "Which payors gained the most MA enrollment year-over-year in Texas?",
  ]},
  { id: "eligibles", label: "Eligibles", icon: "📋", queries: [
    "How many dual-eligible beneficiaries are in Florida in 2024?",
    "What is the MA penetration rate in Miami-Dade County?",
    "Show LIS-eligible population by state for 2024",
  ]},
  { id: "landscape", label: "Landscape", icon: "🗺️", queries: [
    "How many MA plans are available in Cook County, IL for 2024?",
    "What percentage of 2024 plans offer $0 premium nationally?",
    "Which payors entered new markets in 2024?",
  ]},
  { id: "crosswalk", label: "Crosswalk", icon: "🔄", queries: [
    "How many beneficiaries were auto-enrolled from terminated plans in 2024?",
    "Show crosswalk mappings for Humana plan exits in 2023",
    "Which markets had the highest plan termination rates in 2024?",
  ]},
  { id: "benefits", label: "Benefits (PBP)", icon: "💊", queries: [
    "Compare supplemental benefits across top 5 payors in Florida for 2024",
    "What is the average OTC allowance for MA-PD HMO plans nationally?",
    "Which plans offer the most comprehensive dental coverage in 2024?",
  ]},
  { id: "stars", label: "Stars", icon: "⭐", queries: [
    "How many MA contracts achieved 4+ stars in 2024?",
    "What are the top improving HEDIS measures nationally for 2025 Stars?",
    "Compare Humana vs Aetna star ratings trajectory from 2022–2024",
  ]},
  { id: "formulary", label: "Formulary", icon: "💉", queries: [
    "What tier is Eliquis placed on across major MA-PD plans in 2024?",
    "Which plans require prior auth for GLP-1 drugs like Ozempic?",
    "Compare insulin cost-sharing across the top 5 payors",
  ]},
];

/* ═══════════════════════════════════════════════════════════════════════
 * TOOLS — SQL tool definitions sent to the Claude API.
 * In production: replace simulateSQLResponse() with real DB calls.
 * ═══════════════════════════════════════════════════════════════════════ */
const TOOLS = [
  {
    name: "query_enrollment_data",
    description: "Query Medicare Advantage enrollment data from CMS Monthly Enrollment files. Returns enrollment counts, market share %, YoY/MoM change, and plan counts filtered by payor, plan type, state, county, contract ID, or year.",
    input_schema: {
      type: "object",
      properties: {
        filters: {
          type: "object",
          properties: {
            state: { type: "string", description: "2-letter state code (e.g., FL, TX, CA)" },
            county: { type: "string" },
            contract_id: { type: "string", description: "CMS H/R/S/E contract number" },
            plan_type: { type: "string", enum: ["HMO", "PPO", "SNP", "PFFS", "RPPO", "ALL"] },
            year: { type: "integer", description: "Data year 2020–2024" },
            payor: { type: "string", description: "Parent org name (e.g., Humana, UnitedHealth)" },
          },
        },
        metrics: {
          type: "array",
          items: { type: "string", enum: ["enrollment_count", "market_share", "yoy_change", "plan_count", "avg_premium"] },
        },
        group_by: { type: "string", enum: ["state", "county", "plan_type", "payor", "contract", "year"] },
      },
      required: ["filters", "metrics"],
    },
  },
  {
    name: "query_landscape_data",
    description: "Analyze competitive MA landscape — plan counts, new entrants/exits, premium distribution, zero-premium share, and market concentration by geography and year.",
    input_schema: {
      type: "object",
      properties: {
        market: { type: "string", description: "State code, county name, or 'national'" },
        year: { type: "integer", description: "Plan year 2019–2024" },
        metrics: { type: "array", items: { type: "string" } },
        include_competitors: { type: "boolean" },
      },
      required: ["market"],
    },
  },
  {
    name: "query_benefit_data",
    description: "Query PBP (Plan Benefit Package) data — OOPC, supplemental benefits (dental, vision, hearing, OTC, transportation, fitness), cost-sharing structures by plan type, state, or contract.",
    input_schema: {
      type: "object",
      properties: {
        benefit_category: { type: "string", enum: ["medical", "dental", "vision", "hearing", "otc", "transportation", "fitness", "all"] },
        contract_id: { type: "string" },
        year: { type: "integer" },
        state: { type: "string" },
        plan_type: { type: "string", enum: ["HMO", "PPO", "SNP", "ALL"] },
      },
      required: ["benefit_category"],
    },
  },
  {
    name: "query_stars_data",
    description: "Query CMS Star Ratings — overall contract stars, domain scores, individual HEDIS/HOS/CAHPS measure performance, national benchmarks, cut points, and QBP bonus eligibility.",
    input_schema: {
      type: "object",
      properties: {
        contract_id: { type: "string", description: "CMS contract ID for a specific plan" },
        payor: { type: "string" },
        year: { type: "integer", description: "Star year 2020–2025" },
        domain: { type: "string", enum: ["managing_chronic_conditions", "member_experience", "complaints", "plan_administration", "drug_quality", "all"] },
        include_national_benchmark: { type: "boolean" },
      },
      required: [],
    },
  },
  {
    name: "query_formulary_data",
    description: "Query CMS drug formulary data — tier placement, prior authorization, step therapy, quantity limits, and cost-sharing by drug name, drug class, or across contracts/payors.",
    input_schema: {
      type: "object",
      properties: {
        drug_name: { type: "string", description: "Brand or generic drug name" },
        drug_class: { type: "string", description: "Therapeutic drug class (e.g., GLP-1, anticoagulant)" },
        contract_id: { type: "string" },
        tier: { type: "integer", minimum: 1, maximum: 6 },
        restriction_type: { type: "string", enum: ["prior_auth", "step_therapy", "quantity_limit", "all"] },
      },
      required: [],
    },
  },
  {
    name: "query_eligibles_data",
    description: "Query Medicare-eligible beneficiary population from CMS CPSC files — total eligibles, dual eligibility, LIS status, MA penetration rates, and age cohorts by state and county.",
    input_schema: {
      type: "object",
      properties: {
        state: { type: "string", description: "2-letter state code" },
        county: { type: "string" },
        year: { type: "integer" },
        segment: { type: "string", enum: ["total", "dual_eligible", "lis_eligible", "snp_eligible", "age_65_74", "age_75_84", "age_85_plus", "all"] },
      },
      required: [],
    },
  },
  {
    name: "query_crosswalk_data",
    description: "Query CMS plan crosswalk data — beneficiary transition mappings from terminated plans, auto-enrollment volumes, plan consolidations, and retention rates by payor or geography.",
    input_schema: {
      type: "object",
      properties: {
        from_contract: { type: "string" },
        to_contract: { type: "string" },
        year: { type: "integer" },
        state: { type: "string" },
        payor: { type: "string" },
      },
      required: [],
    },
  },
];

/* Tool display metadata for the UI */
const TOOL_META = {
  query_enrollment_data: { label: "CMS Enrollment DB", icon: "👥" },
  query_landscape_data:  { label: "Landscape Intelligence DB", icon: "🗺️" },
  query_benefit_data:    { label: "PBP Benefits DB", icon: "💊" },
  query_stars_data:      { label: "Stars & Quality DB", icon: "⭐" },
  query_formulary_data:  { label: "Formulary DB", icon: "💉" },
  query_eligibles_data:  { label: "CPSC Eligibles DB", icon: "📋" },
  query_crosswalk_data:  { label: "Crosswalk DB", icon: "🔄" },
};

/* ═══════════════════════════════════════════════════════════════════════
 * API CONNECTOR — Calls the local Node.js/Express backend.
 * Routes each Claude tool name → the matching Express endpoint.
 *
 * BASE_URL: change to your deployed API URL for production.
 * ═══════════════════════════════════════════════════════════════════════ */
const API_BASE_URL = "http://localhost:4000/api/query";

const TOOL_TO_ROUTE = {
  query_enrollment_data: "enrollment",
  query_landscape_data:  "landscape",
  query_benefit_data:    "benefits",
  query_stars_data:      "stars",
  query_formulary_data:  "formulary",
  query_eligibles_data:  "eligibles",
  query_crosswalk_data:  "crosswalk",
};

const simulateSQLResponse = async (toolName, input) => {
  const route = TOOL_TO_ROUTE[toolName];

  if (!route) return { error: `No route mapped for tool: ${toolName}` };

  try {
    const res = await fetch(`${API_BASE_URL}/${route}`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(input),
    });

    if (!res.ok) {
      const text = await res.text();
      return { error: `API ${res.status}: ${text}`, tool: toolName };
    }

    return await res.json();

  } catch (err) {
    /* Backend unreachable — fall back to a clear error message */
    return {
      error:    `Could not reach MIPI backend at ${API_BASE_URL}. Is the Express server running?`,
      tool:     toolName,
      detail:   err.message,
    };
  }
};

/* ═══════════════════════════════════════════════════════════════════════
 * SYSTEM PROMPT BUILDER — Combines base expertise + persona overlay
 * ═══════════════════════════════════════════════════════════════════════ */
const buildSystemPrompt = (personaId) => {
  const p = PERSONAS[personaId];
  return `You are the **${CONFIG.productName}** — ${CONFIG.company}'s Medicare Advantage Market & Product Intelligence AI Assistant.

## Your Domain Expertise
You specialise in the full Medicare Advantage ecosystem:
- **Enrollment Analytics**: CMS monthly enrollment trends, market share, YoY/MoM change, plan-level penetration
- **Eligible Beneficiaries**: CPSC county eligibles, dual/LIS status, MA penetration, SNP-eligible populations
- **Competitive Landscape**: Plan counts, new entrants/exits, premium trends, zero-premium share, HHI concentration
- **Plan Crosswalk**: Beneficiary transition mappings, auto-enrollment, plan consolidations, terminated plan volumes
- **Benefit Intelligence (PBP)**: OOPC modeling, supplemental benefits, benefit richness scoring, MOOP trends
- **Star Ratings**: HEDIS, HOS, CAHPS measure performance, cut points, QBP bonus eligibility, improvement strategies
- **Formulary Analysis**: Drug tier placement, utilisation management, cost-sharing benchmarks, competitive formulary gaps

## Active User Role: ${p.label}
${p.contextPrompt}

## Response Standards
1. **Cite data sources** — Always note CMS file and time period (e.g., "Source: CMS Monthly Enrollment, Jan 2024")
2. **Use tools proactively** — Query the database whenever a question requires actual numbers; don't estimate
3. **Precise CMS terminology** — Contract ID, PBP ID, H/R/S/E numbers, SNP types (C-SNP, D-SNP, I-SNP), MOOP, OOPC
4. **Flag data caveats** — Suppressed data (<11 enrollees), preliminary vs. final, enrollment reporting lags (~3 months)
5. **Suggest follow-ups** — End every data response with 2–3 related analyses the user might want next
6. **Detail level: ${p.detailLevel}**

## Available Datasets
| Source | Coverage | Frequency |
|---|---|---|
| CMS Monthly Enrollment | 2020–2024 | Monthly |
| CPSC Eligibles | 2020–2024 | Annual |
| PBP Benefit Files | 2019–2024 | Annual |
| CMS Star Ratings | 2020–2025 | Annual |
| Drug Formulary | CY2020–CY2024 | Annual |
| Landscape Files | 2019–2024 | Annual |
| Crosswalk Files | 2020–2024 | Annual |`;
};

/* ═══════════════════════════════════════════════════════════════════════
 * CLAUDE API HANDLER — Manages the agentic tool-use loop.
 * Recursively continues until stop_reason !== "tool_use".
 * ═══════════════════════════════════════════════════════════════════════ */
const callClaudeWithTools = async (apiHistory, systemPrompt, onToolCall) => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: CONFIG.model,
      max_tokens: CONFIG.maxTokens,
      system: systemPrompt,
      tools: TOOLS,
      messages: apiHistory,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }

  const data = await res.json();

  // Agentic loop: if Claude wants to call a tool, execute it and continue
  if (data.stop_reason === "tool_use") {
    const toolBlocks = data.content.filter(b => b.type === "tool_use");

    const toolResults = toolBlocks.map(block => {
      const result = simulateSQLResponse(block.name, block.input);
      onToolCall?.(block.name, block.input, result);
      return { type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result) };
    });

    return callClaudeWithTools(
      [...apiHistory, { role: "assistant", content: data.content }, { role: "user", content: toolResults }],
      systemPrompt,
      onToolCall,
    );
  }

  return data;
};

/* ═══════════════════════════════════════════════════════════════════════
 * UTILITIES
 * ═══════════════════════════════════════════════════════════════════════ */
const uid = () => Math.random().toString(36).slice(2, 10);
const hhmm = (d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// Simple line-by-line markdown → HTML converter (safe — HTML-escapes input first)
const mdToHtml = (md) => {
  if (!md) return "";
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s) =>
    esc(s)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code style='background:rgba(0,0,0,0.06);padding:1px 5px;border-radius:3px;font-family:monospace;font-size:0.88em'>$1</code>");

  const lines = md.split("\n");
  const out = [];
  let inList = false;
  let inTable = false;

  const closeList = () => { if (inList) { out.push("</ul>"); inList = false; } };
  const closeTable = () => { if (inTable) { out.push("</table>"); inTable = false; } };

  for (const raw of lines) {
    const line = raw.trimEnd();

    if (line.startsWith("## ")) {
      closeList(); closeTable();
      out.push(`<h3 style="font-weight:600;font-size:0.95em;margin:14px 0 5px;color:inherit">${inline(line.slice(3))}</h3>`);
    } else if (line.startsWith("### ")) {
      closeList(); closeTable();
      out.push(`<h4 style="font-weight:600;font-size:0.88em;margin:10px 0 4px;opacity:0.9">${inline(line.slice(4))}</h4>`);
    } else if (/^[-•*] .+/.test(line)) {
      closeTable();
      if (!inList) { out.push('<ul style="padding-left:16px;margin:5px 0">'); inList = true; }
      out.push(`<li style="margin:2px 0">${inline(line.replace(/^[-•*] /, ""))}</li>`);
    } else if (/^\d+\. .+/.test(line)) {
      closeTable();
      if (!inList) { out.push('<ul style="padding-left:16px;margin:5px 0;list-style:decimal">'); inList = true; }
      out.push(`<li style="margin:2px 0">${inline(line.replace(/^\d+\. /, ""))}</li>`);
    } else if (line.startsWith("|") && line.endsWith("|") && !line.replace(/[|\s:-]/g, "").length === 0) {
      closeList();
      if (line.replace(/[|\s:-]/g, "").length === 0) continue; // separator row
      if (!inTable) {
        out.push(`<table style="border-collapse:collapse;font-size:0.88em;margin:8px 0;width:100%">`);
        inTable = true;
      }
      const cells = line.slice(1, -1).split("|").map(c => c.trim());
      const isHeader = !out.some(r => r.includes("<td"));
      const tag = isHeader ? "th" : "td";
      const style = isHeader
        ? "padding:5px 10px;border:1px solid rgba(0,0,0,0.12);font-weight:600;background:rgba(0,0,0,0.04);text-align:left"
        : "padding:5px 10px;border:1px solid rgba(0,0,0,0.1)";
      out.push(`<tr>${cells.map(c => `<${tag} style="${style}">${inline(c)}</${tag}>`).join("")}</tr>`);
    } else if (line.trim() === "") {
      closeList(); closeTable();
      out.push("<br/>");
    } else {
      closeList(); closeTable();
      out.push(`<p style="margin:4px 0">${inline(line)}</p>`);
    }
  }
  closeList(); closeTable();
  return out.join("\n");
};

/* ═══════════════════════════════════════════════════════════════════════
 * SUB-COMPONENTS — defined before main export (no hoisting needed)
 * ═══════════════════════════════════════════════════════════════════════ */

function LoadingDots() {
  return (
    <span style={{ display: "inline-flex", gap: 3, alignItems: "center" }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: 5, height: 5, borderRadius: "50%", background: "#94A3B8",
          display: "inline-block",
          animation: `maDot 1.2s ease-in-out ${i * 0.2}s infinite`,
        }} />
      ))}
      <style>{`@keyframes maDot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-5px);opacity:1}}`}</style>
    </span>
  );
}

function ToolCallChip({ toolName, toolInput, toolResult }) {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[toolName] || { label: toolName, icon: "🔍" };
  return (
    <div onClick={() => setOpen(o => !o)} style={{
      background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8,
      padding: "6px 12px", fontSize: 12, cursor: "pointer", userSelect: "none",
      marginBottom: 4,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#166534" }}>
        <span style={{ fontSize: 14 }}>{meta.icon}</span>
        <strong>Queried: {meta.label}</strong>
        <span style={{ marginLeft: "auto", opacity: 0.6, fontSize: 10 }}>
          {open ? "▲ hide" : "▼ view result"}
        </span>
      </div>
      {open && (
        <pre style={{
          marginTop: 8, background: "#DCFCE7", borderRadius: 4,
          padding: "8px 10px", fontSize: 11, color: "#14532D",
          overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-word",
          maxHeight: 220, overflowY: "auto",
        }}>
          {JSON.stringify(toolResult, null, 2)}
        </pre>
      )}
    </div>
  );
}

function ChatMessage({ msg, accentColor }) {
  const isUser = msg.role === "user";
  return (
    <div style={{
      display: "flex", flexDirection: isUser ? "row-reverse" : "row",
      gap: 10, alignItems: "flex-start",
      maxWidth: "90%", alignSelf: isUser ? "flex-end" : "flex-start",
    }}>
      {/* Avatar */}
      <div style={{
        width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
        background: isUser ? accentColor : "#0F172A",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 13, color: "#fff",
      }}>
        {isUser ? "👤" : "🤖"}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Tool call chips (only on assistant messages) */}
        {!isUser && msg.toolCalls?.map((tc, i) => (
          <ToolCallChip key={i} {...tc} />
        ))}

        {/* Message bubble */}
        <div style={{
          background: isUser ? accentColor : "#fff",
          color: isUser ? "#fff" : "#1E293B",
          padding: "10px 14px",
          borderRadius: isUser ? "14px 3px 14px 14px" : "3px 14px 14px 14px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.07)",
          border: isUser ? "none" : "1px solid #E2E8F0",
          lineHeight: 1.6, fontSize: 14,
        }}>
          {msg.isLoading ? (
            <span style={{ color: "#64748B", display: "flex", alignItems: "center", gap: 8 }}>
              <LoadingDots />
              Querying intelligence databases...
            </span>
          ) : (
            <div dangerouslySetInnerHTML={{ __html: mdToHtml(msg.content) }} />
          )}
        </div>

        <div style={{ color: "#CBD5E1", fontSize: 11, marginTop: 3, textAlign: isUser ? "right" : "left" }}>
          {hhmm(msg.timestamp)}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
 * MAIN APPLICATION
 * ═══════════════════════════════════════════════════════════════════════ */
export default function MAIntelligenceBot() {
  const [personaId, setPersonaId]   = useState("analyst");
  const [messages, setMessages]     = useState([]);
  const [apiHistory, setApiHistory] = useState([]);
  const [input, setInput]           = useState("");
  const [loading, setLoading]       = useState(false);
  const [openDomain, setOpenDomain] = useState(null);
  const [error, setError]           = useState(null);

  const endRef   = useRef(null);
  const inputRef = useRef(null);
  const persona  = PERSONAS[personaId];

  // Scroll to bottom on new messages
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  // Reset chat with welcome message when role switches
  useEffect(() => {
    setMessages([{
      id: uid(), role: "assistant", timestamp: new Date(), toolCalls: [],
      content: `Welcome to the **${CONFIG.productName}** by ${CONFIG.company}.\n\nI'm your Medicare Advantage Market & Product Intelligence assistant with access to CMS enrollment, eligibles, landscape, benefits, star ratings, formulary, and crosswalk data (${CONFIG.dataYearRange}).\n\nYou're viewing as **${persona.label}**. Select a domain from the sidebar for curated sample queries, or ask me anything about the MA market.`,
    }]);
    setApiHistory([]);
    setError(null);
  }, [personaId]);

  // Core send handler
  const sendMessage = useCallback(async (text) => {
    if (!text.trim() || loading) return;
    setError(null);

    const userMsg    = { id: uid(), role: "user",      content: text, timestamp: new Date() };
    const loadingId  = uid();
    const loadingMsg = { id: loadingId, role: "assistant", content: "", toolCalls: [], timestamp: new Date(), isLoading: true };

    setMessages(prev => [...prev, userMsg, loadingMsg]);
    setInput("");
    setLoading(true);

    const newHistory = [...apiHistory, { role: "user", content: text }];
    const accumulated = [];

    try {
      const data = await callClaudeWithTools(
        newHistory,
        buildSystemPrompt(personaId),
        (name, inp, res) => {
          accumulated.push({ toolName: name, toolInput: inp, toolResult: res });
          setMessages(prev => prev.map(m =>
            m.id === loadingId ? { ...m, toolCalls: [...accumulated] } : m
          ));
        },
      );

      const textContent = data.content
        .filter(b => b.type === "text")
        .map(b => b.text)
        .join("\n\n")
        .trim();

      setApiHistory([...newHistory, { role: "assistant", content: textContent }]);
      setMessages(prev => prev.map(m =>
        m.id === loadingId ? { ...m, content: textContent, toolCalls: accumulated, isLoading: false } : m
      ));
    } catch (err) {
      setError(err.message);
      setMessages(prev => prev.filter(m => m.id !== loadingId));
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }, [loading, apiHistory, personaId]);

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
  };

  /* ─── RENDER ─── */
  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "'Inter', system-ui, sans-serif", background: "#F8FAFC", fontSize: 14 }}>

      {/* ── SIDEBAR ─────────────────────────────────────────────── */}
      <aside style={{ width: 232, background: "#0F172A", display: "flex", flexDirection: "column", flexShrink: 0, overflowY: "auto" }}>

        {/* Brand */}
        <div style={{ padding: "18px 16px 14px", borderBottom: "1px solid #1E293B" }}>
          <div style={{ color: "#38BDF8", fontWeight: 700, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {CONFIG.company}
          </div>
          <div style={{ color: "#F1F5F9", fontWeight: 700, fontSize: 15, marginTop: 3, lineHeight: 1.2 }}>
            {CONFIG.productName}
          </div>
        </div>

        {/* Role switcher */}
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #1E293B" }}>
          <div style={{ color: "#475569", fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>
            Viewing As
          </div>
          {Object.values(PERSONAS).map(p => (
            <button key={p.id} onClick={() => setPersonaId(p.id)} style={{
              display: "flex", alignItems: "center", gap: 8,
              width: "100%", padding: "7px 9px", marginBottom: 2,
              borderRadius: 6, border: "none", cursor: "pointer",
              background: personaId === p.id ? p.accent : "transparent",
              color: personaId === p.id ? "#fff" : "#94A3B8",
              fontWeight: personaId === p.id ? 600 : 400,
              fontSize: 12, textAlign: "left", transition: "all 0.15s",
              fontFamily: "inherit",
            }}>
              <span style={{ fontSize: 14 }}>{p.icon}</span>
              <span>{p.label}</span>
            </button>
          ))}
        </div>

        {/* Domain navigation */}
        <div style={{ padding: "12px 16px", flex: 1, overflowY: "auto" }}>
          <div style={{ color: "#475569", fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>
            Data Domains
          </div>
          {DOMAINS.map(d => (
            <div key={d.id}>
              <button
                onClick={() => setOpenDomain(openDomain === d.id ? null : d.id)}
                style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  width: "100%", padding: "7px 9px", marginBottom: 2,
                  borderRadius: 6, border: "none", cursor: "pointer", fontFamily: "inherit",
                  background: openDomain === d.id ? "#1E293B" : "transparent",
                  color: openDomain === d.id ? "#F1F5F9" : "#94A3B8",
                  fontSize: 12, textAlign: "left",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ fontSize: 14 }}>{d.icon}</span>
                  <span style={{ fontWeight: openDomain === d.id ? 600 : 400 }}>{d.label}</span>
                </span>
                <span style={{ fontSize: 8, opacity: 0.4 }}>{openDomain === d.id ? "▲" : "▼"}</span>
              </button>

              {openDomain === d.id && d.queries.map((q, i) => (
                <button key={i} onClick={() => { sendMessage(q); setOpenDomain(null); }}
                  style={{
                    display: "block", width: "100%", padding: "5px 9px 5px 28px",
                    marginBottom: 1, borderRadius: 4, border: "none", fontFamily: "inherit",
                    cursor: "pointer", background: "transparent", color: "#64748B",
                    fontSize: 11, textAlign: "left", lineHeight: 1.4,
                  }}
                  onMouseEnter={e => e.currentTarget.style.color = "#38BDF8"}
                  onMouseLeave={e => e.currentTarget.style.color = "#64748B"}
                >
                  → {q}
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{ padding: "10px 16px", borderTop: "1px solid #1E293B", color: "#334155", fontSize: 10 }}>
          <div>Data: {CONFIG.dataYearRange}</div>
          <div style={{ marginTop: 2 }}>v{CONFIG.version} · {CONFIG.company}</div>
        </div>
      </aside>

      {/* ── MAIN PANEL ──────────────────────────────────────────── */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

        {/* Top bar */}
        <div style={{
          padding: "11px 20px", background: "#fff",
          borderBottom: "1px solid #E2E8F0",
          display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{
              background: persona.bg, color: persona.text,
              padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600,
            }}>
              {persona.icon} {persona.label}
            </span>
            <span style={{ color: "#94A3B8", fontSize: 12 }}>Medicare Advantage Intelligence</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#10B981" }} />
            <span style={{ color: "#64748B", fontSize: 12 }}>CMS Data Active</span>
          </div>
        </div>

        {/* Message feed */}
        <div style={{
          flex: 1, overflowY: "auto", padding: "20px 24px",
          display: "flex", flexDirection: "column", gap: 14,
        }}>
          {messages.map(m => (
            <ChatMessage key={m.id} msg={m} accentColor={persona.accent} />
          ))}

          {error && (
            <div style={{
              background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 8,
              padding: "10px 14px", color: "#B91C1C", fontSize: 13,
            }}>
              ⚠️ {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input area */}
        <div style={{ padding: "14px 20px", background: "#fff", borderTop: "1px solid #E2E8F0", flexShrink: 0 }}>
          <div style={{
            display: "flex", gap: 10, alignItems: "flex-end",
            background: "#F8FAFC", borderRadius: 10,
            border: `1.5px solid ${loading ? persona.accent + "88" : "#E2E8F0"}`,
            padding: "8px 14px", transition: "border-color 0.2s",
          }}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              disabled={loading}
              placeholder={`Ask about MA enrollments, benefits, stars, formulary… (${persona.label} view)`}
              rows={1}
              style={{
                flex: 1, background: "transparent", border: "none", outline: "none",
                resize: "none", fontSize: 14, color: "#1E293B", fontFamily: "inherit",
                lineHeight: 1.5, maxHeight: 110, overflowY: "auto",
              }}
              onInput={e => {
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 110) + "px";
              }}
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={loading || !input.trim()}
              style={{
                background: loading || !input.trim() ? "#E2E8F0" : persona.accent,
                color: loading || !input.trim() ? "#94A3B8" : "#fff",
                border: "none", borderRadius: 7, padding: "7px 14px",
                cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                fontWeight: 600, fontSize: 13, flexShrink: 0,
                fontFamily: "inherit", transition: "all 0.15s",
              }}
            >
              {loading ? "..." : "Send →"}
            </button>
          </div>
          <p style={{ color: "#CBD5E1", fontSize: 11, marginTop: 5, textAlign: "center" }}>
            Enter to send · Shift+Enter for new line · {CONFIG.model}
          </p>
        </div>
      </main>
    </div>
  );
}
