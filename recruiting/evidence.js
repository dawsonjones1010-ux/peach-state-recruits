/* School evidence ("Why this school, why now?").
   Facts come only from each school's official roster page, saved in data/school-evidence/*.txt
   (position + class per player, no names) and compiled into data/school-evidence-v1.json by
   tools/build_school_evidence.js. Three kinds of statement, always labeled:
     official  - counted straight from the posted roster
     projected - worked out from class years (transfers, redshirts and the draft change it)
     unknown   - commits, coach plans and transfers; the family has to ask */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.PSREvidence = factory(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const GROUPS = { C: "Catchers", INF: "Infielders", OF: "Outfielders", P: "Pitchers" };
  const GROUP_ONE = { C: "catcher", INF: "infielder", OF: "outfielder", P: "pitcher" };
  const FINAL = ["SR", "GR", "5TH"];

  // "R-So" -> 2, "Gr." -> 5, "Rs" (redshirt, class not shown) -> 1
  function classNum(raw) {
    const c = String(raw || "").toUpperCase().replace(/\./g, "").replace(/^R-?(?=FR|SO|JR|SR)/, "").trim();
    if (c === "FR" || c === "RS" || c === "RF") return 1;
    if (c === "SO") return 2;
    if (c === "JR") return 3;
    if (c === "SR") return 4;
    if (c === "GR" || c === "5TH") return 5;
    return 0;
  }
  // A player listed "C/OF" counts in both groups. UTL/U alone counts in none.
  function groupsOf(pos) {
    const g = new Set();
    String(pos || "").toUpperCase().split(/[\/|,]/).map(s => s.trim()).forEach(t => {
      if (/^(RHP|LHP|P)$/.test(t)) g.add("P");
      else if (t === "C") g.add("C");
      else if (/^(INF|IF|MIF|MI|SS|2B|3B|1B|CIF)$/.test(t)) g.add("INF");
      else if (/^(OF|LF|CF|RF|COF)$/.test(t)) g.add("OF");
    });
    return [...g];
  }

  // Parse one source file (see data/school-evidence/*.txt).
  function parseSource(text) {
    const out = { season: null, url: "", coaches: [], players: [] };
    String(text).split(/\r?\n/).forEach(line => {
      const l = line.trim(); if (!l) return;
      if (l.startsWith("#season")) out.season = parseInt(l.slice(7), 10) || null;
      else if (l.startsWith("#url")) out.url = l.slice(4).trim();
      else if (l.startsWith("#coaches")) out.coaches = l.slice(8).split(";").map(x => x.split("|").map(s => s.trim())).filter(x => x[0]).map(([name, title]) => ({ name, title: title || "" }));
      else if (!l.startsWith("#")) { const m = /^(\S+)\s+(\S+)$/.exec(l); if (m) out.players.push({ pos: m[1], cls: m[2] }); }
    });
    return out;
  }

  // Compact record stored in the JSON: per group, players by "seasons left including this one".
  function summarize(src) {
    const groups = {};
    Object.keys(GROUPS).forEach(g => { groups[g] = { total: 0, lhp: 0, byFinal: {} }; });
    src.players.forEach(p => {
      const n = classNum(p.cls); if (!n) return;
      const final = src.season + Math.max(0, 4 - Math.min(n, 4));   // last season on this roster's path
      groupsOf(p.pos).forEach(g => {
        const r = groups[g]; r.total++; r.byFinal[final] = (r.byFinal[final] || 0) + 1;
        if (g === "P" && /(^|\/)LHP/.test(p.pos.toUpperCase())) r.lhp++;
      });
    });
    const head = src.coaches.find(c => /head (baseball )?coach|^head coach/i.test(c.title) && !/associate head|assistant|jv/i.test(c.title)) || null;
    const rc = src.coaches.find(c => /recruit/i.test(c.title)) || null;
    const finalNow = src.players.filter(p => classNum(p.cls) >= 4).length;
    return { season: src.season, url: src.url, players: src.players.length, finalNow, groups, headCoach: head, recruitingCoach: rc };
  }

  // Player position code (P, C, 1B, SS, LF, OF, IF...) -> group key
  function groupFor(position) {
    const p = String(position || "").toUpperCase();
    if (/^(P|RHP|LHP)$/.test(p)) return "P";
    if (p === "C") return "C";
    if (/^(1B|2B|SS|3B|IF|INF|MIF)$/.test(p)) return "INF";
    if (/^(LF|CF|RF|OF)$/.test(p)) return "OF";
    return null;
  }

  // What the card says for one school, one player.
  // gradYear = high school class (arrives for the fall after, plays first spring season gradYear+1).
  function outlook(rec, gradYear, position) {
    if (!rec) return null;
    const g = groupFor(position), Y = Number(gradYear);
    const base = { season: rec.season, url: rec.url, checked: rec.checked, recruitingCoach: rec.recruitingCoach, headCoach: rec.headCoach };
    if (!g || !Y) return Object.assign(base, { status: "need_input" });
    const r = rec.groups[g];
    const firstSeason = Y + 1;
    const out = Object.assign(base, { group: g, groupLabel: GROUPS[g], one: GROUP_ONE[g], onRoster: r.total, lhp: g === "P" ? r.lhp : null, firstSeason });
    if (firstSeason <= rec.season) return Object.assign(out, { status: "roster_current" });
    if (firstSeason - rec.season > 4) return Object.assign(out, { status: "too_early" });
    // Players whose path ends before the player's first season.
    let leaving = 0;
    Object.entries(r.byFinal).forEach(([f, n]) => { if (Number(f) < firstSeason) leaving += n; });
    return Object.assign(out, { status: "ok", leaving, staying: r.total - leaving, yearsOut: firstSeason - rec.season });
  }

  // One sentence a family can put in an email: only the official count, no claim of an opening.
  function emailFact(o) {
    if (!o || o.status !== "ok" && o.status !== "roster_current") return "";
    const seniors = o.status === "ok" && o.yearsOut === 1 ? o.leaving : null;
    return seniors != null && seniors > 0
      ? `I saw that your ${o.season} roster lists ${o.onRoster} ${o.groupLabel.toLowerCase()}, with ${seniors} in their final season.`
      : `I saw that your ${o.season} roster lists ${o.onRoster} ${o.groupLabel.toLowerCase()}.`;
  }

  function contactLine(o) {
    const c = o && (o.recruitingCoach || o.headCoach);
    return c ? { name: c.name, title: c.title } : null;
  }

  return { GROUPS, classNum, groupsOf, parseSource, summarize, groupFor, outlook, emailFact, contactLine, FINAL };
});
