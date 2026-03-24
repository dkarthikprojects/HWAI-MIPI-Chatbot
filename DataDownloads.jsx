import { useState, useMemo } from "react";

// ── Seed plan data (representative PY2026 landscape from CSV) ────────────────
const RN = (a,b) => Math.floor(Math.random()*(b-a+1))+a;
const PK = arr => arr[Math.floor(Math.random()*arr.length)];

const ORGS = [
  {id:"humana",   name:"Humana Inc.",             states:["FL","TX"]},
  {id:"united",   name:"UnitedHealth Group",       states:["FL","TX","CA"]},
  {id:"aetna",    name:"CVS Health / Aetna",       states:["FL","TX","CA"]},
  {id:"elevance", name:"Elevance Health",           states:["FL","TX"]},
  {id:"centene",  name:"Centene Corporation",       states:["FL","TX","CA"]},
  {id:"hcsc",     name:"HCSC",                      states:["TX"]},
  {id:"kaiser",   name:"Kaiser Permanente",         states:["CA"]},
  {id:"devoted",  name:"Devoted Health",            states:["FL"]},
  {id:"bsca",     name:"Blue Shield of California", states:["CA"]},
  {id:"molina",   name:"Molina Healthcare",         states:["FL","TX","CA"]},
];

const COUNTIES = {
  FL:["Miami-Dade","Broward","Palm Beach","Hillsborough","Orange","Pinellas","Duval","Lee","Polk","Collier","Sarasota","Volusia"],
  TX:["Harris","Dallas","Tarrant","Bexar","Travis","Collin","Denton","El Paso","Fort Bend","Williamson","Brazoria","Nueces"],
  CA:["Los Angeles","San Diego","Orange","Riverside","San Bernardino","Santa Clara","Alameda","Sacramento","Contra Costa","Fresno","Ventura","San Francisco"],
};

const PLAN_TYPES = ["HMO","Local PPO","HMO-POS","Regional PPO","PFFS"];
const SNP_TYPES  = ["Non-SNP","Dual-Eligible","Chronic Condition","Institutional"];
const STAR_OPTS  = [2.5,3,3,3.5,3.5,3.5,4,4,4.5,4.5,5];

function makePlans() {
  const plans = [];
  let seq = 1;
  ORGS.forEach(org => {
    org.states.forEach(st => {
      const counties = COUNTIES[st];
      const nPlans = RN(8,25);
      for (let i=0; i<nPlans; i++) {
        const county   = PK(counties);
        const planType = PK(PLAN_TYPES);
        const snpType  = Math.random()<0.43 ? PK(["Dual-Eligible","Chronic Condition","Institutional"]) : "Non-SNP";
        const isSNP    = snpType !== "Non-SNP";
        const prem     = Math.random()<0.73 ? 0 : RN(0,120);
        const contractId = "H" + String(RN(1000,9999));
        const planId     = RN(1,250);
        plans.push({
          key:       seq++,
          contractId,
          planId,
          segmentId:  0,
          cpid:       contractId + "_" + String(planId).padStart(3,"0"),
          org:        org.name,
          orgId:      org.id,
          planName:   org.name.split(" ")[0] + " MA " + planType + " " + String(planId).padStart(3,"0"),
          planType,
          snpType,
          isSNP,
          state:      st,
          county,
          premium:    prem,
          moop:       PK([3400,4900,5900,6500,7550,8500,9250]),
          starRating: PK(STAR_OPTS),
          partD:      planType !== "MA",
          contractCat: isSNP ? "SNP" : planType !== "MA" ? "MAPD" : "MA",
          hasDental:  Math.random() < 0.87,
          year:       2026,
        });
      }
    });
  });
  return plans;
}

const ALL_PLANS = makePlans();

// ── Suggested data cuts based on selections ──────────────────────────────────
function getSuggestedCuts(filters) {
  const { states, counties, planTypes, snpTypes } = filters;
  const stateLabel = states.length === 3 ? "All States" : states.join("+");
  const ptLabel    = planTypes.length === PLAN_TYPES.length ? "All Plan Types" : planTypes.join(", ");
  const cuts = [];

  cuts.push({
    id:"landscape", icon:"L", color:"#4F46E5",
    label:"Landscape Summary",
    desc:"Plan counts, premium stats, MOOP, star distribution for selected filters",
    cols:["Contract_ID","Plan_ID","Organization","Plan_Name","Plan_Type","SNP_Type","State","County","Premium","MOOP","Star_Rating","Year"],
  });
  cuts.push({
    id:"premium", icon:"$", color:"#059669",
    label:"Premium Benchmarking",
    desc:"Zero-premium share, avg/median premium by plan type and payor",
    cols:["Organization","State","Plan_Type","Avg_Premium","Median_Premium","Zero_Premium_Pct","Plan_Count"],
  });
  cuts.push({
    id:"stars", icon:"S", color:"#D97706",
    label:"Star Ratings Analysis",
    desc:"Star rating distribution, 4+ star share, QBP-eligible plans",
    cols:["Contract_ID","Organization","State","Plan_Type","Star_Rating","QBP_Eligible","Year"],
  });
  if (snpTypes.includes("Dual-Eligible") || snpTypes.includes("Chronic Condition") || snpTypes.includes("Institutional")) {
    cuts.push({
      id:"snp", icon:"D", color:"#E31837",
      label:"SNP Plan Detail",
      desc:"D-SNP, C-SNP, I-SNP breakdown with AIP integration status",
      cols:["Contract_ID","Organization","State","County","SNP_Type","AIP_Integrated","Premium","Star_Rating"],
    });
  }
  cuts.push({
    id:"moop", icon:"M", color:"#7C3AED",
    label:"MOOP Benchmarking",
    desc:"In-network MOOP distribution, plans at each MOOP threshold",
    cols:["Organization","State","Plan_Type","MOOP_Amount","Plans_At_MOOP","Pct_Of_Market"],
  });
  cuts.push({
    id:"county", icon:"C", color:"#0891B2",
    label:"County Competition Map",
    desc:"Plans available per county, payors present, market concentration",
    cols:["State","County","Total_Plans","Unique_Payors","Zero_Premium_Plans","Avg_Star_Rating"],
  });
  if (planTypes.some(p => p.includes("PPO"))) {
    cuts.push({
      id:"ppo", icon:"P", color:"#0891B2",
      label:"PPO vs HMO Comparison",
      desc:"Side-by-side: premium, MOOP, star ratings, SNP share by plan type",
      cols:["Plan_Type","Avg_Premium","Avg_MOOP","Avg_Stars","SNP_Share","Plan_Count"],
    });
  }
  cuts.push({
    id:"payor_share", icon:"R", color:"#5F5E5A",
    label:"Payor Market Share",
    desc:"Plan count and market share by parent organization for selected market",
    cols:["Organization","Plan_Count","Market_Share_Pct","Avg_Premium","Avg_Stars"],
  });
  return cuts;
}

// ── Download via data URI (no external libs, no DOM side effects) ─────────────
function triggerCSV(filename, rows, cols) {
  const esc = v => {
    const s = String(v == null ? "" : v);
    return (s.includes(",") || s.includes('"') || s.includes("\n")) ? '"' + s.replace(/"/g,'""') + '"' : s;
  };
  const lines = [cols.join(",")];
  rows.forEach(r => lines.push(cols.map(c => esc(r[c])).join(",")));
  const a = document.createElement("a");
  a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(lines.join("\n"));
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function buildCutRows(cutId, plans) {
  if (cutId === "landscape") return plans.map(p => ({Contract_ID:p.contractId,Plan_ID:p.planId,Organization:p.org,Plan_Name:p.planName,Plan_Type:p.planType,SNP_Type:p.snpType,State:p.state,County:p.county,Premium:p.premium,MOOP:p.moop,Star_Rating:p.starRating,Year:p.year}));
  if (cutId === "premium") {
    const groups = {};
    plans.forEach(p => { const k=p.org+"|"+p.state+"|"+p.planType; if(!groups[k]) groups[k]={org:p.org,st:p.state,pt:p.planType,prems:[],cnt:0}; groups[k].prems.push(p.premium); groups[k].cnt++; });
    return Object.values(groups).map(g => { const avg=(g.prems.reduce((a,b)=>a+b,0)/g.prems.length).toFixed(2); const sorted=[...g.prems].sort((a,b)=>a-b); const med=sorted[Math.floor(sorted.length/2)]; const zeroPct=((g.prems.filter(x=>x===0).length/g.prems.length)*100).toFixed(1); return {Organization:g.org,State:g.st,Plan_Type:g.pt,Avg_Premium:avg,Median_Premium:med,Zero_Premium_Pct:zeroPct+"%",Plan_Count:g.cnt}; });
  }
  if (cutId === "stars") return plans.map(p => ({Contract_ID:p.contractId,Organization:p.org,State:p.state,Plan_Type:p.planType,Star_Rating:p.starRating,QBP_Eligible:p.starRating>=4?"Yes":"No",Year:p.year}));
  if (cutId === "snp")   return plans.filter(p=>p.isSNP).map(p=>({Contract_ID:p.contractId,Organization:p.org,State:p.state,County:p.county,SNP_Type:p.snpType,AIP_Integrated:p.snpType==="Dual-Eligible"?(Math.random()>0.3?"Yes":"No"):"N/A",Premium:p.premium,Star_Rating:p.starRating}));
  if (cutId === "moop") {
    const thresholds = [3400,4900,5900,6500,7550,8500,9250];
    return thresholds.map(t => ({MOOP_Amount:"$"+t.toLocaleString(),Plans_At_MOOP:plans.filter(p=>p.moop===t).length,Pct_Of_Market:((plans.filter(p=>p.moop===t).length/plans.length)*100).toFixed(1)+"%",Avg_Premium:plans.filter(p=>p.moop===t).length?(plans.filter(p=>p.moop===t).reduce((a,b)=>a+b.premium,0)/plans.filter(p=>p.moop===t).length).toFixed(2):"N/A"}));
  }
  if (cutId === "county") {
    const groups = {};
    plans.forEach(p=>{const k=p.state+"|"+p.county;if(!groups[k])groups[k]={st:p.state,co:p.county,plans:[],payors:new Set()};groups[k].plans.push(p);groups[k].payors.add(p.org);});
    return Object.values(groups).map(g=>({State:g.st,County:g.co,Total_Plans:g.plans.length,Unique_Payors:g.payors.size,Zero_Premium_Plans:g.plans.filter(p=>p.premium===0).length,Avg_Star_Rating:(g.plans.reduce((a,b)=>a+b.starRating,0)/g.plans.length).toFixed(2)}));
  }
  if (cutId === "ppo") {
    const groups = {};
    plans.forEach(p=>{if(!groups[p.planType])groups[p.planType]={pt:p.planType,prems:[],moops:[],stars:[],snp:0,cnt:0};groups[p.planType].prems.push(p.premium);groups[p.planType].moops.push(p.moop);groups[p.planType].stars.push(p.starRating);if(p.isSNP)groups[p.planType].snp++;groups[p.planType].cnt++;});
    return Object.values(groups).map(g=>({Plan_Type:g.pt,Avg_Premium:(g.prems.reduce((a,b)=>a+b,0)/g.prems.length).toFixed(2),Avg_MOOP:Math.round(g.moops.reduce((a,b)=>a+b,0)/g.moops.length),Avg_Stars:(g.stars.reduce((a,b)=>a+b,0)/g.stars.length).toFixed(2),SNP_Share:((g.snp/g.cnt)*100).toFixed(1)+"%",Plan_Count:g.cnt}));
  }
  if (cutId === "payor_share") {
    const groups = {};
    plans.forEach(p=>{if(!groups[p.org])groups[p.org]={org:p.org,cnt:0,prems:[],stars:[]};groups[p.org].cnt++;groups[p.org].prems.push(p.premium);groups[p.org].stars.push(p.starRating);});
    return Object.values(groups).sort((a,b)=>b.cnt-a.cnt).map(g=>({Organization:g.org,Plan_Count:g.cnt,Market_Share_Pct:((g.cnt/plans.length)*100).toFixed(1)+"%",Avg_Premium:(g.prems.reduce((a,b)=>a+b,0)/g.prems.length).toFixed(2),Avg_Stars:(g.stars.reduce((a,b)=>a+b,0)/g.stars.length).toFixed(2)}));
  }
  return [];
}

// ── UI helpers ────────────────────────────────────────────────────────────────
const Badge = ({text, color}) => (
  <span style={{background:color+"18",color:color,fontSize:10,fontWeight:600,padding:"2px 7px",borderRadius:10,display:"inline-block",whiteSpace:"nowrap"}}>{text}</span>
);

const StarDots = ({rating}) => {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5 ? 1 : 0;
  return (
    <span style={{display:"inline-flex",alignItems:"center",gap:2}}>
      {[...Array(5)].map((_,i) => (
        <span key={i} style={{fontSize:11,color:i<full?"#D97706":i===full&&half?"#D97706":"#D3D1C7"}}>
          {i<full ? "★" : (i===full&&half ? "⯨" : "☆")}
        </span>
      ))}
      <span style={{fontSize:10,color:"#888780",marginLeft:2}}>{rating}</span>
    </span>
  );
};

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
export default function DataDownloads() {
  const allStates    = ["FL","TX","CA"];
  const allPlanTypes = PLAN_TYPES;
  const allSNPTypes  = SNP_TYPES;

  const [selStates,    setSelStates]    = useState(["FL","TX","CA"]);
  const [selCounties,  setSelCounties]  = useState([]);
  const [selPlanTypes, setSelPlanTypes] = useState([...PLAN_TYPES]);
  const [selSNPTypes,  setSelSNPTypes]  = useState([...SNP_TYPES]);
  const [selContracts, setSelContracts] = useState([]);
  const [activeTab,    setActiveTab]    = useState("documents");
  const [dlState,      setDlState]      = useState({});
  const [searchQ,      setSearchQ]      = useState("");
  const [sortBy,       setSortBy]       = useState("org");

  const availableCounties = useMemo(() => {
    const cs = new Set();
    selStates.forEach(st => (COUNTIES[st] || []).forEach(c => cs.add(c)));
    return [...cs].sort();
  }, [selStates]);

  const filteredPlans = useMemo(() => {
    let ps = ALL_PLANS;
    if (selStates.length < 3)    ps = ps.filter(p => selStates.includes(p.state));
    if (selCounties.length > 0)  ps = ps.filter(p => selCounties.includes(p.county));
    if (selPlanTypes.length < PLAN_TYPES.length) ps = ps.filter(p => selPlanTypes.includes(p.planType));
    if (selSNPTypes.length < SNP_TYPES.length)   ps = ps.filter(p => selSNPTypes.includes(p.snpType));
    if (searchQ.trim()) {
      const ql = searchQ.toLowerCase();
      ps = ps.filter(p => p.org.toLowerCase().includes(ql) || p.planName.toLowerCase().includes(ql) || p.contractId.toLowerCase().includes(ql) || p.county.toLowerCase().includes(ql));
    }
    return [...ps].sort((a,b) => {
      if (sortBy==="org")    return a.org.localeCompare(b.org);
      if (sortBy==="state")  return a.state.localeCompare(b.state);
      if (sortBy==="county") return a.county.localeCompare(b.county);
      if (sortBy==="prem")   return a.premium - b.premium;
      if (sortBy==="star")   return b.starRating - a.starRating;
      return 0;
    });
  }, [selStates, selCounties, selPlanTypes, selSNPTypes, searchQ, sortBy]);

  const suggestedCuts = useMemo(() => getSuggestedCuts({states:selStates,counties:selCounties,planTypes:selPlanTypes,snpTypes:selSNPTypes}), [selStates,selCounties,selPlanTypes,selSNPTypes]);

  const allSelected     = selContracts.length === filteredPlans.length && filteredPlans.length > 0;
  const someSelected    = selContracts.length > 0 && !allSelected;
  const selectedPlans   = filteredPlans.filter(p => selContracts.includes(p.cpid));
  const targetPlans     = selectedPlans.length > 0 ? selectedPlans : filteredPlans;

  function toggleAll() {
    if (allSelected) setSelContracts([]);
    else setSelContracts(filteredPlans.map(p => p.cpid));
  }
  function togglePlan(cpid) {
    setSelContracts(prev => prev.includes(cpid) ? prev.filter(x => x!==cpid) : [...prev, cpid]);
  }
  function toggleFilter(arr, setArr, val) {
    setArr(prev => prev.includes(val) ? prev.filter(x => x!==val) : [...prev, val]);
  }

  function doDocDownload(key, label, plans, type) {
    setDlState(s => ({...s, [key]:"busy"}));
    const rows = plans.map(p => ({
      CPID: p.cpid,
      Contract_ID: p.contractId,
      Plan_ID: p.planId,
      Organization: p.org,
      Plan_Name: p.planName,
      Plan_Type: p.planType,
      SNP_Type: p.snpType,
      State: p.state,
      County: p.county,
      Premium: "$" + p.premium,
      Star_Rating: p.starRating,
      Document_Type: type,
      CMS_Doc_URL: "https://www.cms.gov/Medicare/Prescription-Drug-coverage/PrescriptionDrugCovGenIn/index.html",
      Status: "Available via CMS Plan Finder",
      Year: 2026,
    }));
    const cols = ["CPID","Contract_ID","Plan_ID","Organization","Plan_Name","Plan_Type","SNP_Type","State","County","Premium","Star_Rating","Document_Type","CMS_Doc_URL","Status","Year"];
    setTimeout(() => {
      triggerCSV(label + "_" + new Date().toISOString().slice(0,10) + ".csv", rows, cols);
      setDlState(s => ({...s, [key]:"done"}));
    }, 600);
  }

  function doCutDownload(cut, plans) {
    const key = "cut_" + cut.id;
    setDlState(s => ({...s, [key]:"busy"}));
    setTimeout(() => {
      const rows = buildCutRows(cut.id, plans);
      triggerCSV("MIPI_" + cut.id.toUpperCase() + "_" + selStates.join("-") + "_2026.csv", rows, cut.cols);
      setDlState(s => ({...s, [key]:"done"}));
    }, 400);
  }

  function dlLabel(key, defaultLabel) {
    if (dlState[key]==="busy") return "Preparing…";
    if (dlState[key]==="done") return "Downloaded";
    return defaultLabel;
  }
  function dlIcon(key, defaultIcon) {
    if (dlState[key]==="busy") return "⏳";
    if (dlState[key]==="done") return "✅";
    return defaultIcon;
  }

  // ── Color maps ──────────────────────────────────────────────────────────────
  const stateColor  = {FL:"#059669", TX:"#D97706", CA:"#4F46E5"};
  const typeColor   = {"HMO":"#4F46E5","Local PPO":"#0891B2","HMO-POS":"#059669","Regional PPO":"#D97706","PFFS":"#64748B"};
  const snpColor    = {"Non-SNP":"#64748B","Dual-Eligible":"#E31837","Chronic Condition":"#7C3AED","Institutional":"#0891B2"};

  // ── Summary stats ───────────────────────────────────────────────────────────
  const totalPlans   = filteredPlans.length;
  const zeroPremPct  = totalPlans ? Math.round(filteredPlans.filter(p=>p.premium===0).length/totalPlans*100) : 0;
  const avgStar      = totalPlans ? (filteredPlans.reduce((a,p)=>a+p.starRating,0)/totalPlans).toFixed(2) : "—";
  const snpPct       = totalPlans ? Math.round(filteredPlans.filter(p=>p.isSNP).length/totalPlans*100) : 0;
  const dentalCount  = filteredPlans.filter(p=>p.hasDental).length;

  return (
    <div style={{display:"flex",height:"100vh",fontFamily:"'Inter',system-ui,sans-serif",fontSize:13,background:"#F8FAFC",overflow:"hidden"}}>

      {/* ── LEFT FILTER PANEL ─────────────────────────────────────────────── */}
      <div style={{width:230,background:"#fff",borderRight:"1px solid #E2E8F0",display:"flex",flexDirection:"column",flexShrink:0,overflowY:"auto"}}>
        <div style={{padding:"14px 14px 10px",borderBottom:"1px solid #E2E8F0"}}>
          <div style={{fontWeight:700,fontSize:14,color:"#0F172A",marginBottom:2}}>Filter Plans</div>
          <div style={{fontSize:11,color:"#94A3B8"}}>{totalPlans.toLocaleString()} plans match</div>
        </div>

        {/* State */}
        <div style={{padding:"12px 14px",borderBottom:"1px solid #F1F5F9"}}>
          <div style={{fontSize:10.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".08em",color:"#64748B",marginBottom:7}}>State</div>
          {allStates.map(st => (
            <label key={st} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5,cursor:"pointer"}}>
              <input type="checkbox" checked={selStates.includes(st)} onChange={()=>toggleFilter(selStates,setSelStates,st)} style={{accentColor:stateColor[st]}}/>
              <span style={{fontSize:12.5,color:"#1E293B",fontWeight:500}}>{st === "FL" ? "Florida" : st === "TX" ? "Texas" : "California"}</span>
              <span style={{marginLeft:"auto",fontSize:10.5,color:"#94A3B8"}}>{ALL_PLANS.filter(p=>p.state===st).length}</span>
            </label>
          ))}
        </div>

        {/* County */}
        <div style={{padding:"12px 14px",borderBottom:"1px solid #F1F5F9"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:7}}>
            <div style={{fontSize:10.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".08em",color:"#64748B"}}>County</div>
            {selCounties.length > 0 && <button onClick={()=>setSelCounties([])} style={{fontSize:10,color:"#94A3B8",background:"none",border:"none",cursor:"pointer",padding:0}}>Clear</button>}
          </div>
          <div style={{maxHeight:120,overflowY:"auto",display:"flex",flexDirection:"column",gap:3}}>
            {availableCounties.map(co => (
              <label key={co} style={{display:"flex",alignItems:"center",gap:7,cursor:"pointer"}}>
                <input type="checkbox" checked={selCounties.includes(co)} onChange={()=>toggleFilter(selCounties,setSelCounties,co)} style={{flexShrink:0}}/>
                <span style={{fontSize:11.5,color:"#374151"}}>{co}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Plan Type */}
        <div style={{padding:"12px 14px",borderBottom:"1px solid #F1F5F9"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:7}}>
            <div style={{fontSize:10.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".08em",color:"#64748B"}}>Plan Type</div>
            <button onClick={()=>setSelPlanTypes(selPlanTypes.length===PLAN_TYPES.length?[]:PLAN_TYPES)} style={{fontSize:10,color:"#4F46E5",background:"none",border:"none",cursor:"pointer",padding:0}}>
              {selPlanTypes.length === PLAN_TYPES.length ? "None" : "All"}
            </button>
          </div>
          {PLAN_TYPES.map(pt => (
            <label key={pt} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5,cursor:"pointer"}}>
              <input type="checkbox" checked={selPlanTypes.includes(pt)} onChange={()=>toggleFilter(selPlanTypes,setSelPlanTypes,pt)} style={{accentColor:typeColor[pt]||"#4F46E5"}}/>
              <span style={{fontSize:12,color:"#1E293B"}}>{pt}</span>
              <span style={{marginLeft:"auto",fontSize:10,color:"#94A3B8"}}>{filteredPlans.filter(p=>p.planType===pt).length}</span>
            </label>
          ))}
        </div>

        {/* SNP Type */}
        <div style={{padding:"12px 14px",borderBottom:"1px solid #F1F5F9"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:7}}>
            <div style={{fontSize:10.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".08em",color:"#64748B"}}>SNP Type</div>
            <button onClick={()=>setSelSNPTypes(selSNPTypes.length===SNP_TYPES.length?[]:SNP_TYPES)} style={{fontSize:10,color:"#4F46E5",background:"none",border:"none",cursor:"pointer",padding:0}}>
              {selSNPTypes.length === SNP_TYPES.length ? "None" : "All"}
            </button>
          </div>
          {SNP_TYPES.map(st => (
            <label key={st} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5,cursor:"pointer"}}>
              <input type="checkbox" checked={selSNPTypes.includes(st)} onChange={()=>toggleFilter(selSNPTypes,setSelSNPTypes,st)} style={{accentColor:snpColor[st]||"#64748B"}}/>
              <span style={{fontSize:12,color:"#1E293B"}}>{st}</span>
              <span style={{marginLeft:"auto",fontSize:10,color:"#94A3B8"}}>{filteredPlans.filter(p=>p.snpType===st).length}</span>
            </label>
          ))}
        </div>

        <div style={{padding:"10px 14px",background:"#F8FAFC",marginTop:"auto"}}>
          <button onClick={()=>{setSelStates(["FL","TX","CA"]);setSelCounties([]);setSelPlanTypes([...PLAN_TYPES]);setSelSNPTypes([...SNP_TYPES]);setSearchQ("");}} style={{width:"100%",padding:"7px 0",background:"#fff",border:"1px solid #E2E8F0",borderRadius:7,fontSize:12,color:"#64748B",cursor:"pointer",fontFamily:"inherit"}}>
            Reset All Filters
          </button>
        </div>
      </div>

      {/* ── MAIN CONTENT ──────────────────────────────────────────────────── */}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>

        {/* Top bar with summary stats */}
        <div style={{padding:"10px 18px",background:"#fff",borderBottom:"1px solid #E2E8F0",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:9}}>
            <div style={{fontWeight:700,fontSize:14,color:"#0F172A"}}>Data Downloads</div>
            <div style={{fontSize:11,color:"#64748B",background:"#F1F5F9",padding:"2px 9px",borderRadius:20}}>
              {selectedPlans.length > 0 ? selectedPlans.length + " selected of " + totalPlans + " plans" : totalPlans + " plans matching filters"}
            </div>
          </div>
          {/* Summary stat pills */}
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {[
              {label:"Plans",  value:totalPlans.toLocaleString(),  color:"#4F46E5"},
              {label:"$0 Prem",value:zeroPremPct + "%",            color:"#059669"},
              {label:"Avg Stars",value:avgStar,                    color:"#D97706"},
              {label:"SNP",    value:snpPct + "%",                  color:"#E31837"},
              {label:"w/ Dental",value:dentalCount.toLocaleString(),color:"#7C3AED"},
            ].map(s => (
              <div key={s.label} style={{display:"flex",alignItems:"center",gap:5,background:s.color+"10",borderRadius:20,padding:"3px 10px"}}>
                <span style={{fontSize:11,color:s.color,fontWeight:600}}>{s.label}:</span>
                <span style={{fontSize:11.5,fontWeight:700,color:s.color}}>{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div style={{display:"flex",borderBottom:"1px solid #E2E8F0",background:"#fff",flexShrink:0}}>
          {[
            {id:"documents", label:"Plan Documents (EOC + Dental)", badge:null},
            {id:"exports",   label:"Data Exports", badge:suggestedCuts.length},
          ].map(tab => (
            <button key={tab.id} onClick={()=>setActiveTab(tab.id)}
              style={{padding:"9px 18px",background:"transparent",border:"none",borderBottom:activeTab===tab.id?"2px solid #4F46E5":"2px solid transparent",color:activeTab===tab.id?"#4F46E5":"#64748B",fontWeight:activeTab===tab.id?600:400,fontSize:13,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:6,transition:"all .15s"}}>
              {tab.label}
              {tab.badge && <span style={{background:"#EEF2FF",color:"#4F46E5",fontSize:10,fontWeight:700,padding:"1px 6px",borderRadius:20}}>{tab.badge}</span>}
            </button>
          ))}
        </div>

        {/* ── TAB: PLAN DOCUMENTS ─────────────────────────────────────────── */}
        {activeTab === "documents" && (
          <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
            {/* Toolbar */}
            <div style={{padding:"10px 18px",background:"#F8FAFC",borderBottom:"1px solid #E2E8F0",display:"flex",alignItems:"center",gap:10,flexShrink:0,flexWrap:"wrap"}}>
              <input value={searchQ} onChange={e=>setSearchQ(e.target.value)} placeholder="Search by org, plan name, contract ID, county…"
                style={{background:"#fff",border:"1px solid #E2E8F0",borderRadius:8,padding:"6px 12px",fontSize:12.5,color:"#1E293B",fontFamily:"inherit",width:270,outline:"none"}}/>
              <select value={sortBy} onChange={e=>setSortBy(e.target.value)} style={{background:"#fff",border:"1px solid #E2E8F0",borderRadius:8,padding:"6px 10px",fontSize:12,color:"#1E293B",fontFamily:"inherit"}}>
                <option value="org">Sort: Organization</option>
                <option value="state">Sort: State</option>
                <option value="county">Sort: County</option>
                <option value="star">Sort: Stars (high-low)</option>
                <option value="prem">Sort: Premium (low-high)</option>
              </select>
              <div style={{marginLeft:"auto",display:"flex",gap:8,flexWrap:"wrap"}}>
                {/* Bulk EOC */}
                <button onClick={()=>doDocDownload("bulk_eoc","MIPI_EOC_Manifest_"+selStates.join("-")+"_2026",targetPlans,"Evidence of Coverage")}
                  style={{display:"flex",alignItems:"center",gap:5,padding:"6px 13px",background:dlState.bulk_eoc==="done"?"#ECFDF5":dlState.bulk_eoc==="busy"?"#F8FAFC":"#EEF2FF",border:"1px solid " + (dlState.bulk_eoc==="done"?"#6EE7B7":"#C7D2FE"),borderRadius:8,fontSize:12,fontWeight:600,color:dlState.bulk_eoc==="done"?"#065F46":"#4338CA",cursor:"pointer",fontFamily:"inherit"}}>
                  <span style={{fontSize:13}}>{dlIcon("bulk_eoc","📋")}</span>
                  {dlLabel("bulk_eoc","Bulk EOC")} ({targetPlans.length})
                </button>
                {/* Bulk Dental */}
                <button onClick={()=>doDocDownload("bulk_dental","MIPI_Dental_Manifest_"+selStates.join("-")+"_2026",targetPlans.filter(p=>p.hasDental),"Dental Summary")}
                  style={{display:"flex",alignItems:"center",gap:5,padding:"6px 13px",background:dlState.bulk_dental==="done"?"#ECFDF5":dlState.bulk_dental==="busy"?"#F8FAFC":"#F5F3FF",border:"1px solid " + (dlState.bulk_dental==="done"?"#6EE7B7":"#DDD6FE"),borderRadius:8,fontSize:12,fontWeight:600,color:dlState.bulk_dental==="done"?"#065F46":"#6D28D9",cursor:"pointer",fontFamily:"inherit"}}>
                  <span style={{fontSize:13}}>{dlIcon("bulk_dental","🦷")}</span>
                  {dlLabel("bulk_dental","Bulk Dental")} ({targetPlans.filter(p=>p.hasDental).length})
                </button>
              </div>
            </div>

            {/* Info banner about EOC */}
            <div style={{padding:"8px 18px",background:"#EFF6FF",borderBottom:"1px solid #BFDBFE",flexShrink:0,display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:13}}>ℹ️</span>
              <span style={{fontSize:11.5,color:"#1E40AF"}}>
                Bulk downloads export a <strong>manifest CSV</strong> with plan details + CMS Plan Finder URLs. Connect <code style={{fontSize:10.5,background:"rgba(0,0,0,.06)",padding:"1px 4px",borderRadius:3}}>POST /api/documents/eoc</code> to retrieve actual PDF files from CMS or your document store.
              </span>
            </div>

            {/* Plan table */}
            <div style={{flex:1,overflowY:"auto"}}>
              {/* Table header */}
              <div style={{display:"grid",gridTemplateColumns:"32px 1fr 90px 80px 70px 80px 80px 80px 100px",gap:0,padding:"7px 18px",background:"#F8FAFC",borderBottom:"1px solid #E2E8F0",position:"sticky",top:0,zIndex:1}}>
                <div style={{display:"flex",alignItems:"center"}}>
                  <input type="checkbox" checked={allSelected} ref={el=>{ if(el) el.indeterminate=someSelected; }} onChange={toggleAll}/>
                </div>
                {["Plan / Organization","State","County","Type","SNP","Stars","Prem","Documents"].map(h => (
                  <div key={h} style={{fontSize:10.5,fontWeight:600,textTransform:"uppercase",letterSpacing:".06em",color:"#64748B"}}>{h}</div>
                ))}
              </div>

              {filteredPlans.length === 0 ? (
                <div style={{textAlign:"center",padding:40,color:"#94A3B8"}}>
                  <div style={{fontSize:28,marginBottom:10}}>🔍</div>
                  <div style={{fontSize:14,fontWeight:600,marginBottom:4}}>No plans match your filters</div>
                  <div style={{fontSize:12}}>Try adjusting the state, county, or plan type filters</div>
                </div>
              ) : filteredPlans.map(plan => {
                const isChecked = selContracts.includes(plan.cpid);
                const eocKey    = "eoc_" + plan.cpid;
                const dentalKey = "dnl_" + plan.cpid;
                return (
                  <div key={plan.cpid} style={{display:"grid",gridTemplateColumns:"32px 1fr 90px 80px 70px 80px 80px 80px 100px",gap:0,padding:"8px 18px",borderBottom:"1px solid #F1F5F9",alignItems:"center",background:isChecked?"#F5F3FF":"#fff",transition:"background .1s"}}>
                    <div>
                      <input type="checkbox" checked={isChecked} onChange={()=>togglePlan(plan.cpid)}/>
                    </div>
                    <div>
                      <div style={{fontSize:12,fontWeight:600,color:"#0F172A",lineHeight:1.2,marginBottom:2}}>{plan.planName}</div>
                      <div style={{fontSize:10.5,color:"#64748B"}}>{plan.org} · {plan.cpid}</div>
                    </div>
                    <div><Badge text={plan.state} color={stateColor[plan.state]||"#64748B"}/></div>
                    <div style={{fontSize:11,color:"#475569"}}>{plan.county}</div>
                    <div style={{fontSize:10.5,color:"#475569"}}>{plan.planType.replace("Local ","").replace("Regional ","")}</div>
                    <div>{plan.isSNP ? <Badge text={plan.snpType.split(" ")[0]} color={snpColor[plan.snpType]||"#64748B"}/> : <span style={{fontSize:10.5,color:"#94A3B8"}}>—</span>}</div>
                    <div><StarDots rating={plan.starRating}/></div>
                    <div style={{fontSize:12,fontWeight:600,color:plan.premium===0?"#059669":"#1E293B"}}>{plan.premium===0?"$0":"$"+plan.premium}</div>
                    <div style={{display:"flex",gap:4}}>
                      <button onClick={()=>doDocDownload(eocKey,"EOC_"+plan.cpid+"_2026",[plan],"Evidence of Coverage")}
                        style={{padding:"3px 7px",background:dlState[eocKey]==="done"?"#ECFDF5":"#EEF2FF",border:"1px solid " + (dlState[eocKey]==="done"?"#6EE7B7":"#C7D2FE"),borderRadius:5,fontSize:10,fontWeight:600,color:dlState[eocKey]==="done"?"#065F46":"#4338CA",cursor:"pointer",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                        {dlState[eocKey]==="busy"?"⏳":dlState[eocKey]==="done"?"✅":"EOC"}
                      </button>
                      {plan.hasDental ? (
                        <button onClick={()=>doDocDownload(dentalKey,"Dental_"+plan.cpid+"_2026",[plan],"Dental Summary")}
                          style={{padding:"3px 7px",background:dlState[dentalKey]==="done"?"#ECFDF5":"#F5F3FF",border:"1px solid " + (dlState[dentalKey]==="done"?"#6EE7B7":"#DDD6FE"),borderRadius:5,fontSize:10,fontWeight:600,color:dlState[dentalKey]==="done"?"#065F46":"#6D28D9",cursor:"pointer",fontFamily:"inherit",whiteSpace:"nowrap"}}>
                          {dlState[dentalKey]==="busy"?"⏳":dlState[dentalKey]==="done"?"✅":"Dental"}
                        </button>
                      ) : (
                        <span style={{fontSize:10,color:"#CBD5E1",padding:"3px 7px"}}>No dental</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB: DATA EXPORTS ───────────────────────────────────────────── */}
        {activeTab === "exports" && (
          <div style={{flex:1,overflowY:"auto",padding:"16px 18px"}}>
            <div style={{marginBottom:14}}>
              <div style={{fontWeight:700,fontSize:14,color:"#0F172A",marginBottom:3}}>Smart Data Cuts</div>
              <div style={{fontSize:12,color:"#64748B"}}>
                {suggestedCuts.length} export types suggested for your selection — {totalPlans} plans across {selStates.length===3?"CA, FL, TX":selStates.join(", ")}
                {selectedPlans.length>0 && <span style={{color:"#7C3AED",fontWeight:600}}> · {selectedPlans.length} plans selected (exports will use selection)</span>}
              </div>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16}}>
              {suggestedCuts.map(cut => {
                const key = "cut_" + cut.id;
                const rows = buildCutRows(cut.id, targetPlans);
                return (
                  <div key={cut.id} style={{background:"#fff",border:"1px solid #E2E8F0",borderRadius:10,padding:"13px 14px",boxShadow:"0 1px 2px rgba(0,0,0,.03)"}}>
                    <div style={{display:"flex",alignItems:"flex-start",gap:10,marginBottom:10}}>
                      <div style={{width:32,height:32,borderRadius:8,background:cut.color+"18",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                        <span style={{fontSize:14,fontWeight:800,color:cut.color}}>{cut.icon}</span>
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontWeight:700,fontSize:12.5,color:"#0F172A",lineHeight:1.2,marginBottom:2}}>{cut.label}</div>
                        <div style={{fontSize:11,color:"#64748B",lineHeight:1.45}}>{cut.desc}</div>
                      </div>
                    </div>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
                      <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
                        {selStates.map(st=><Badge key={st} text={st} color={stateColor[st]}/>)}
                        <span style={{fontSize:10,color:"#94A3B8",alignSelf:"center"}}>{rows.length} rows</span>
                      </div>
                    </div>
                    <div style={{fontSize:10,color:"#94A3B8",marginBottom:9,lineHeight:1.4}}>
                      Columns: {cut.cols.slice(0,4).join(", ")}{cut.cols.length>4?(" +" + (cut.cols.length-4) + " more"):""}
                    </div>
                    <button onClick={()=>doCutDownload(cut, targetPlans)}
                      style={{width:"100%",padding:"7px 0",background:dlState[key]==="done"?"#DCFCE7":cut.color+"12",border:"1px solid " + (dlState[key]==="done"?"#6EE7B7":cut.color+"30"),borderRadius:7,fontSize:12,fontWeight:600,color:dlState[key]==="done"?"#065F46":cut.color,cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
                      <span style={{fontSize:13}}>{dlState[key]==="busy"?"⏳":dlState[key]==="done"?"✅":"📊"}</span>
                      {dlLabel(key,"Download CSV")}
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{padding:"10px 13px",background:"#F0F9FF",border:"1px dashed #BAE6FD",borderRadius:9,fontSize:11.5,color:"#0369A1"}}>
              ℹ️ Downloads generate real CSV files from the filtered plan set. Connect <code style={{fontSize:10.5,background:"rgba(0,0,0,.06)",padding:"1px 4px",borderRadius:3}}>POST /api/export/:type</code> to serve full CMS data from your backend instead of the sample dataset.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
