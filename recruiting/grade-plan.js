/* Start Here: pick a grade, then see only that grade's next steps. Remembers the choice on this device, or uses a saved grad year. */
(function () {
  "use strict";
  const root = document.getElementById("gradePlan");
  const stepsEl = document.getElementById("gradeSteps");
  if (!root || !stepsEl) return;
  const KEY = "psr_roadmap_grade_v1";
  const GRADES = [
    { key: "middle", label: "Before high school", short: "Before HS" },
    { key: "freshman", label: "9th grade", short: "9th" },
    { key: "sophomore", label: "10th grade", short: "10th" },
    { key: "junior", label: "11th grade", short: "11th" },
    { key: "senior", label: "12th grade", short: "12th" }
  ];
  const STEPS = {
    middle: [
      { title: "Find your level", body: "See which college baseball levels your measurements line up with. It's free and takes about 3 minutes.", href: "find-my-level.html", label: "Find my level" },
      { title: "Start a school list", body: "Browse programs across NCAA Division I, II and III, NAIA and junior college. Aim for schools you'd actually be happy attending.", href: "colleges.html", label: "Find colleges" },
      { title: "Get your film ready", body: "Coaches usually see you on video first. Keep it short, put your best and most recent clips first, and label your position, grad year and the date.", href: "#video", label: "Open film checklist" },
      { title: "Save your work", body: "A free account keeps your schools, emails, camps and follow-ups in one private place.", href: "my-recruiting.html", label: "Create a free account" }
    ],
    freshman: [
      { title: "Find your level", body: "See which college baseball levels your measurements line up with. It's a starting point for your list, not a prediction of offers.", href: "find-my-level.html", label: "Find my level" },
      { title: "Start your school list", body: "Pick programs at the levels that fit, then mix in schools a little above and below. Check rosters, academics, cost and distance.", href: "colleges.html", label: "Find colleges" },
      { title: "Get your film ready", body: "Keep it short, put your best and most recent clips first, and label your position, grad year and the date.", href: "#video", label: "Open film checklist" },
      { title: "Review your courses", body: "Check graduation progress and NCAA-approved core courses with your counselor. Overall GPA alone does not establish eligibility.", href: "https://www.ncaa.org/eligibility-center/initial-eligibility-requirements/", label: "Open eligibility guidance", ext: true },
      { title: "Save your work", body: "A free account keeps your schools, emails, camps and follow-ups in one private place.", href: "my-recruiting.html", label: "Create a free account" }
    ],
    sophomore: [
      { title: "Find your level", body: "Update your measurements and see which college baseball levels they line up with today.", href: "find-my-level.html", label: "Find my level" },
      { title: "Build your school list", body: "Pick programs at your level, then mix in schools a little above and below. Aim for a list you'd actually be happy attending.", href: "colleges.html", label: "Find colleges" },
      { title: "Get your film ready", body: "Keep it short, put your best and most recent clips first, and label your position, grad year and the date.", href: "#video", label: "Open film checklist" },
      { title: "Email coaches", body: "Write a short, personal email yourself, one school at a time. Division I baseball coaches generally cannot call, text or email you until August 1 before junior year.", href: "email-coach.html", label: "Write my email" },
      { title: "Pick camps on purpose", body: "A camp is most useful when it's run by a school on your list and its coaches will be there. Check who's coaching, which grades it's for, and the full travel cost.", href: "camps.html", label: "Find camps" }
    ],
    junior: [
      { title: "Find your level", body: "See which college baseball levels your measurements line up with today, and which gaps matter most.", href: "find-my-level.html", label: "Find my level" },
      { title: "Build your school list", body: "Tighten your list to programs you'd actually attend. Check rosters at your position and class, plus academics, cost and distance.", href: "colleges.html", label: "Find colleges" },
      { title: "Email coaches", body: "Write to each coach personally: who you are, your metrics, a link to your film, and why that school. Send it yourself and follow up when you have something new.", href: "email-coach.html", label: "Write my email" },
      { title: "Pick camps on purpose", body: "A camp is most useful when it's run by a school on your list and its coaches will be there.", href: "camps.html", label: "Find camps" },
      { title: "Track replies and follow-ups", body: "Keep a private log of emails, replies and next steps. A free account saves that work on every device.", href: "my-recruiting.html", label: "Open My Recruiting" }
    ],
    senior: [
      { title: "Email coaches still on your list", body: "Keep writing to the schools you're serious about, and send new film when you have it. Send it yourself, one coach at a time.", href: "email-coach.html", label: "Write my email" },
      { title: "Get new film out", body: "Put your best and most recent clips first. Label your position, grad year and the date, and test the link while signed out.", href: "#video", label: "Open film checklist" },
      { title: "Compare costs and written terms", body: "Compare full annual costs minus grants and scholarships. Confirm verbal statements in writing. This is a planning worksheet, not an aid offer.", href: "#cost", label: "Compare costs" },
      { title: "Keep applications and eligibility moving", body: "Confirm each school's admissions, financial-aid and deposit deadlines. NCAA: your final transcript with proof of graduation goes to the Eligibility Center.", href: "https://www.ncaa.org/eligibility-center/initial-eligibility-requirements/", label: "Review eligibility tasks", ext: true },
      { title: "Track deadlines and follow-ups", body: "Keep emails, replies and next steps in one private place so nothing slips at the end of the year.", href: "my-recruiting.html", label: "Open My Recruiting" }
    ]
  };

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function readPick() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "null");
      if (v && GRADES.some(g => g.key === v.stage)) return v;
    } catch (_) {}
    return null;
  }
  function writePick(stage, source, gradYear) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, stage, source, gradYear: gradYear || null, t: Date.now() })); } catch (_) {}
  }
  function savedGradYear() {
    try {
      const v = window.PSRLevelSync ? window.PSRLevelSync.anon() : JSON.parse(localStorage.getItem("psr_level_summary_v1") || "null");
      if (v && v.gradYear && !v.owner) return +v.gradYear;
    } catch (_) {}
    return null;
  }
  function stageFromGrad(gy) {
    const L = window.PSRLogic;
    if (!L || !gy) return null;
    const c = L.classYear(+gy, new Date());
    if (c.key === "graduated") return "senior";
    return GRADES.some(g => g.key === c.key) ? c.key : null;
  }

  let stage = null;
  let inferred = null; // { stage, gradYear, label }

  function apply(next, source, gradYear) {
    stage = next;
    if (source === "pick") writePick(next, "pick", gradYear || (inferred && inferred.gradYear) || null);
    const stageSel = document.getElementById("stage");
    if (stageSel && GRADES.some(g => g.key === next)) {
      stageSel.value = next;
      stageSel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    draw();
  }

  function openHashTarget() {
    const id = (location.hash || "").slice(1);
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    let p = el;
    while (p) {
      if (p.tagName === "DETAILS") p.open = true;
      p = p.parentElement;
    }
    const nav = document.querySelector(".nav");
    const top = el.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 64) - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  function draw() {
    const note = document.getElementById("gradeNote");
    root.innerHTML = `<h2 id="gradeTitle">What grade are you in?</h2>
      <div class="rm-grades" role="group" aria-labelledby="gradeTitle">
        ${GRADES.map(g => `<button type="button" class="rm-grade-btn${stage === g.key ? " is-on" : ""}" data-grade="${g.key}" aria-pressed="${stage === g.key ? "true" : "false"}">${esc(g.label)}</button>`).join("")}
      </div>`;
    if (note) {
      if (inferred && inferred.gradYear && stage === inferred.stage) {
        note.hidden = false;
        note.textContent = inferred.graduated
          ? "Using the 12th-grade plan because your saved grad year is already past this school year (Class of " + inferred.gradYear + ")."
          : "Based on your saved graduation year (Class of " + inferred.gradYear + "). You can pick a different grade.";
      } else {
        note.hidden = true;
        note.textContent = "";
      }
    }
    const grade = GRADES.find(g => g.key === stage);
    const list = STEPS[stage] || [];
    if (!stage) {
      stepsEl.hidden = true;
      stepsEl.innerHTML = "";
      return;
    }
    stepsEl.hidden = false;
    stepsEl.innerHTML = `<h2 id="stTitle">${esc(grade.label)}: your next steps</h2>
      <ol class="st-steps">${list.map((s, i) => `<li class="st-step${i === 0 ? " st-now" : ""}">
        <span class="st-n" aria-hidden="true">${i + 1}</span>
        <div class="st-body"><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p>
        <a class="btn btn-peach" href="${esc(s.href)}"${s.ext ? " target=\"_blank\" rel=\"noopener\"" : ""}>${esc(s.label)}</a>
        </div></li>`).join("")}</ol>`;
  }

  root.addEventListener("click", e => {
    const b = e.target.closest("[data-grade]");
    if (!b) return;
    apply(b.dataset.grade, "pick");
    const heading = document.getElementById("stTitle");
    if (heading) heading.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  window.addEventListener("hashchange", openHashTarget);

  const pick = readPick();
  const gy = savedGradYear();
  const fromYear = stageFromGrad(gy);
  if (gy && fromYear) {
    const L = window.PSRLogic;
    const c = L ? L.classYear(+gy, new Date()) : null;
    inferred = { stage: fromYear, gradYear: gy, graduated: !!(c && c.key === "graduated") };
  }
  if (pick && pick.source === "pick") apply(pick.stage, "saved", pick.gradYear);
  else if (fromYear) apply(fromYear, "gradYear", gy);
  else draw();

  if (window.PSRLevelSync && window.PSRLevelSync.current) {
    window.PSRLevelSync.current().then(s => {
      if (!s || !s.gradYear) return;
      const next = stageFromGrad(s.gradYear);
      if (!next) return;
      const c = window.PSRLogic ? window.PSRLogic.classYear(+s.gradYear, new Date()) : null;
      inferred = { stage: next, gradYear: +s.gradYear, graduated: !!(c && c.key === "graduated") };
      const current = readPick();
      if (current && current.source === "pick") { draw(); return; }
      apply(next, "gradYear", +s.gradYear);
    }).catch(() => {});
  }
  if (location.hash) setTimeout(openHashTarget, 0);
})();
