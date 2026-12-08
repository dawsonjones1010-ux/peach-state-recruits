/* Find My Level: a "Get featured" card right after every result. Lives outside ui.js so the estimator
   can change freely: whenever the results view renders (#lvlApp .lvl-results), the card is added once.
   Both buttons are counted in site_events: fml_getfeatured_dm and fml_getfeatured_order. */
(function () {
  "use strict";
  const app = document.getElementById("lvlApp");
  if (!app) return;
  const C = window.PSR_CONFIG || {};
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const handle = C.instagram || "peachstaterecruits";
  const checkoutOn = !!(window.PSR && window.PSR.checkoutEnabled ? window.PSR.checkoutEnabled(C) : C.checkoutEnabled);
  const prices = (C.packages || []).map((p) => Number(p.price)).filter((n) => n > 0);
  const from = prices.length ? Math.min(...prices) : null;
  // Dec 7: recommend the package that fits this result, with the reason, instead of three equal choices.
  // Juniors and seniors are in the window to email coaches, so a sendable kit matters most; younger players
  // get seen now and upgrade later. Every rule is shown to the buyer in plain words.
  const PK = {}; (C.packages || []).forEach(p => { PK[p.id] = p; });
  const links = C.paymentLinks || {};
  function pickPackage(sum) {
    const lvKey = sum && sum.level && sum.level.key, g = sum && sum.gradYear;
    const now = new Date(), senior = now.getFullYear() + (now.getMonth() >= 7 ? 1 : 0);
    const yearsLeft = g ? g - senior : null;
    const d1 = ["p4", "mid", "low"].includes(lvKey);
    if (yearsLeft != null && yearsLeft <= 1 && lvKey) return { id: "elite", why: `You graduate in ${g} and fit ${sum.level.short}. Now is when you email coaches, and the Elite kit gives you one link with your video, numbers, grades and contact info to send them.` };
    if (yearsLeft != null && yearsLeft <= 1) return { id: "pro", why: `You graduate in ${g}, so coaches need film now. Pro adds a coach-ready highlight video you can attach to every email.` };
    if (d1) return { id: "pro", why: `Your numbers already line up with ${sum.level.short}. Pro gives you a coach-ready highlight video to start sending as soon as D1 coaches can reach out.` };
    return { id: "basic", why: g ? `You're class of ${g}, with time to grow. Basic gets your film seen now; you can upgrade when you start emailing coaches.` : "Basic gets your film seen now; you can upgrade when you start emailing coaches." };
  }
  function recHtml(sum) {
    if (!checkoutOn || !sum) return "";
    const r = pickPackage(sum), p = PK[r.id]; if (!p) return "";
    const buy = links[r.id] ? `<a class="btn btn-peach btn-lg" href="${esc(links[r.id])}" target="_blank" rel="noopener" data-track="fml_getfeatured_order" data-track-detail="${esc(r.id)}">Get ${esc(p.name)}: $${esc(p.price)}</a>` : "";
    return `<div class="lvl-gf-rec"><p class="lvl-gf-rec-k">Best fit for this result</p>
      <p class="lvl-gf-rec-n"><b>${esc(p.name)}</b> <span>$${esc(p.price)} one time · ${esc(p.clips || "")}</span></p>
      <p class="lvl-gf-rec-why">${esc(r.why)}</p>
      <ul>${(p.features || []).slice(0, 4).map(f => `<li>${esc(f)}</li>`).join("")}</ul>
      <div class="lvl-getfeat-btns">${buy}<a class="btn btn-line" href="/#packages" data-track="fml_getfeatured_order" data-track-detail="compare">Compare all packages</a></div>
      <p class="lvl-gf-rec-note">Checkout asks for the player's Instagram @ so we can match your order.</p></div>`;
  }
  function card() {
    const el = document.createElement("section");
    el.className = "lvl-getfeat no-print";
    el.setAttribute("aria-labelledby", "gfTitle");
    const proof = (window.PSR && window.PSR.basicFeatureProof) ? window.PSR.basicFeatureProof() : "";
    el.innerHTML = `<div class="lvl-getfeat-copy"><span class="lvl-getfeat-kick">Next step</span>
      <h3 id="gfTitle">Want coaches and recruiters to see your film? <em>Get featured.</em></h3>
      <p>We post your highlights on Instagram as a collab with you and build your own profile page with your film and metrics, so a coach can see you play in one tap.${from ? ` Packages from $${esc(from)}, one time.` : ""}</p>
      ${proof}</div>
      <div class="lvl-gf-slot">${recHtml(window.PSRFmlLast)}</div>
      <div class="lvl-getfeat-btns">
        <a class="btn ${window.PSRFmlLast && checkoutOn ? "btn-line" : "btn-peach btn-lg"}" href="https://ig.me/m/${esc(handle)}" target="_blank" rel="noopener" data-track="fml_getfeatured_dm">Questions? DM @${esc(handle)}</a>
        ${checkoutOn && !window.PSRFmlLast ? `<a class="btn btn-line" href="/#packages" data-track="fml_getfeatured_order">See packages</a>` : ""}
      </div>`;
    return el;
  }
  document.addEventListener("psr:fml-result", () => {
    app.querySelectorAll(".lvl-getfeat").forEach(old => old.replaceWith(card()));
  });
  function place() {
    const res = app.querySelector(".lvl-results");
    if (!res || res.querySelector(".lvl-getfeat")) return;
    const el = card();
    // Dec 8: right after the next-steps checklist, so the package that fits is seen, not folded away.
    const steps = res.querySelector(".lvl-journey");
    if (steps && steps.parentNode) { steps.parentNode.insertBefore(el, steps.nextSibling); return; }
    const more = res.querySelector(".lvl-more-you .lvl-more-b");
    if (more) more.appendChild(el);
    else {
      const anchor = res.querySelector(":scope > .lvl-res-actions");
      if (anchor) res.insertBefore(el, anchor); else res.appendChild(el);
    }
  }
  new MutationObserver(place).observe(app, { childList: true, subtree: true });
  place();
})();
