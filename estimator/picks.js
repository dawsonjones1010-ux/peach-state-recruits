/*
  Find My Level: "Schools to start with".
  After a result, lists college programs at the player's level, closest to home first,
  each with an "Email coach" button that opens Email Coach with the player's metrics and that school.
  Selection is by level, location and the filters the player sets (region or state, max net price, division, school size).
  It is not a rating of fit for any school.
  Cost and enrollment come from the College Scorecard fields already on the public directory.
  Reads the public directory (live programs list, or data/programs.json as a fallback). Nothing about the player is sent anywhere;
  the chosen home state and filters are kept in this browser only.
*/
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../recruiting/logic.js"));
  else root.PSRPicks = factory(root.PSRLogic);
})(typeof self !== "undefined" ? self : this, function (L) {
  "use strict";

  const COUNT = 15;
  const COUNT_MAX = 25;
  const STATE_KEY = "psr_home_state";
  // Bordering states (by postal code), used to fill the list when the home state has few programs.
  const NEAR = {
    AL: "FL GA MS TN", AK: "WA", AZ: "CA NV UT NM CO", AR: "LA MS TN MO OK TX", CA: "OR NV AZ",
    CO: "WY NE KS OK NM AZ UT", CT: "NY MA RI", DE: "MD PA NJ", DC: "MD VA", FL: "GA AL",
    GA: "FL AL TN NC SC", HI: "CA", ID: "WA OR NV UT WY MT", IL: "WI IA MO KY IN", IN: "IL MI OH KY",
    IA: "MN WI IL MO NE SD", KS: "NE MO OK CO", KY: "IN OH WV VA TN MO IL", LA: "TX AR MS",
    ME: "NH MA", MD: "PA DE VA WV DC", MA: "RI CT NY VT NH", MI: "OH IN WI", MN: "WI IA SD ND",
    MS: "LA AR TN AL", MO: "IA IL KY TN AR OK KS NE", MT: "ID WY SD ND", NE: "SD IA MO KS CO WY",
    NV: "CA OR ID UT AZ", NH: "ME MA VT", NJ: "NY PA DE", NM: "AZ UT CO OK TX", NY: "PA NJ CT MA VT",
    NC: "VA TN GA SC", ND: "MN SD MT", OH: "PA WV KY IN MI", OK: "KS MO AR TX NM CO", OR: "WA ID NV CA",
    PA: "NY NJ DE MD WV OH", PR: "FL", RI: "CT MA", SC: "NC GA", SD: "ND MN IA NE WY MT",
    TN: "KY VA NC GA AL MS AR MO", TX: "NM OK AR LA", UT: "ID WY CO NM AZ NV", VT: "NY NH MA",
    VA: "MD DC WV KY TN NC", WA: "ID OR", WV: "OH PA MD VA KY", WI: "MI MN IA IL", WY: "MT SD NE CO UT ID"
  };
  const CODE = Object.fromEntries(Object.entries(L.STATES).map(([c, n]) => [n, c]));
  // Named regions for the area filter (U.S. states; Puerto Rico is grouped with the Southeast).
  const REGION = {
    Southeast: "AL AR FL GA KY LA MS NC SC TN VA WV PR",
    Northeast: "CT DE DC ME MD MA NH NJ NY PA RI VT",
    Midwest: "IL IN IA KS MI MN MO NE ND OH SD WI",
    Southwest: "AZ NM OK TX",
    West: "AK CA CO HI ID MT NV OR UT WA WY"
  };
  const REGION_NAMES = Object.keys(REGION);
  const DIVISIONS = ["NCAA D1", "NCAA D2", "NCAA D3", "NAIA", "JUCO"];
  const SIZES = [
    { id: "small", label: "Small (under 5,000 undergraduates)" },
    { id: "medium", label: "Medium (5,000–15,000)" },
    { id: "large", label: "Large (15,000 or more)" }
  ];

  function nearNames(stateName) {
    const c = CODE[stateName];
    return new Set(((c && NEAR[c]) || "").split(" ").filter(Boolean).map(x => L.STATES[x]).filter(Boolean));
  }
  function regionNames(region) {
    return new Set(((REGION[region] || "").split(" ").filter(Boolean).map(x => L.STATES[x]).filter(Boolean)));
  }
  // College Scorecard undergraduate enrollment buckets. Null if the directory has no enrollment for that school — never invent a size.
  function sizeBucket(enrollment) {
    if (enrollment == null || enrollment === "" || Number.isNaN(Number(enrollment))) return null;
    const n = Number(enrollment);
    if (n < 5000) return "small";
    if (n < 15000) return "medium";
    return "large";
  }

  // Home state first, then bordering states (unless a state/region filter is set). Within each, the player's level before the next one down, then A to Z.
  // Filters: { state, region, maxNet, division, size }. Schools missing a Scorecard figure are dropped from a filter that needs that figure.
  function pick(programs, bands, homeState, n, filters) {
    n = n || COUNT;
    filters = filters || {};
    if (!bands || !bands.length) return { list: [], total: 0, inState: 0 };
    const near = nearNames(homeState);
    const stateFilter = filters.state || "";
    const regionSet = filters.region ? regionNames(filters.region) : null;
    const maxNet = filters.maxNet == null || filters.maxNet === "" ? null : Number(filters.maxNet);
    let pool = programs.filter(p => p.record_status !== "hidden" && bands.includes(p.band || L.bandOf(p)));
    if (stateFilter) pool = pool.filter(p => p.state === stateFilter);
    else if (regionSet) pool = pool.filter(p => regionSet.has(p.state));
    else if (homeState) pool = pool.filter(p => (p.state === homeState ? 0 : near.has(p.state) ? 1 : 2) < 2);
    if (maxNet != null && !Number.isNaN(maxNet)) pool = pool.filter(p => p.avg_net_price != null && Number(p.avg_net_price) <= maxNet);
    if (filters.division) pool = pool.filter(p => p.level === filters.division);
    if (filters.size) pool = pool.filter(p => sizeBucket(p.undergrad_enrollment) === filters.size);
    const tier = p => !homeState ? 1 : p.state === homeState ? 0 : near.has(p.state) ? 1 : 2;
    const list = pool.slice().sort((a, b) =>
      tier(a) - tier(b) || bands.indexOf(a.band || L.bandOf(a)) - bands.indexOf(b.band || L.bandOf(b)) || a.name.localeCompare(b.name)
    ).slice(0, n);
    return { list, total: pool.length, inState: pool.filter(p => p.state === homeState).length };
  }

  // One directory for every recommendation (audit PSR-009): the same live, public program list College Finder uses.
  // Falls back to the saved copy only if the live list can't load, and says so (stale: true).
  async function loadPrograms(fetchFn, cfg) {
    fetchFn = fetchFn || (typeof fetch !== "undefined" ? fetch : null);
    cfg = cfg || (typeof window !== "undefined" ? window.PSR_CONFIG : null) || {};
    const key = cfg.supabasePublishableKey || cfg.supabaseAnonKey;
    const withBand = rows => rows.filter(p => p.record_status !== "hidden").map(p => Object.assign({ band: L.bandOf(p) }, p));
    if (fetchFn && cfg.supabaseUrl && key) {
      try {
        const rows = [];
        for (let from = 0; from < 10000; from += 1000) {
          const r = await fetchFn(`${cfg.supabaseUrl.replace(/\/$/, "")}/rest/v1/programs?select=id,slug,name,level,conference,city,state,record_status,avg_net_price,tuition_in_state,tuition_out_state,undergrad_enrollment,academic_year,academic_source_url&order=name.asc,id.asc&offset=${from}&limit=1000`, { headers: { apikey: key, Authorization: "Bearer " + key } });
          if (!r.ok) throw new Error(String(r.status));
          const page = await r.json();
          rows.push.apply(rows, page);
          if (page.length < 1000) break;
        }
        if (rows.length) return { programs: withBand(rows), stale: false };
      } catch (_) { /* fall through to the saved copy */ }
    }
    const r = await fetchFn("data/programs.json");
    const d = await r.json();
    return { programs: withBand(d.programs || []), stale: true };
  }

  return { pick, nearNames, regionNames, sizeBucket, loadPrograms, COUNT, COUNT_MAX, STATE_KEY, REGION_NAMES, DIVISIONS, SIZES, REGION };
});
