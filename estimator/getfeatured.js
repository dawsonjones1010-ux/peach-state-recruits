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
  function card() {
    const el = document.createElement("section");
    el.className = "lvl-getfeat no-print";
    el.setAttribute("aria-labelledby", "gfTitle");
    const proof = (window.PSR && window.PSR.basicFeatureProof) ? window.PSR.basicFeatureProof() : "";
    el.innerHTML = `<div class="lvl-getfeat-copy"><span class="lvl-getfeat-kick">Next step</span>
      <h3 id="gfTitle">Want coaches and recruiters to see your film? <em>Get featured.</em></h3>
      <p>We post your highlights on Instagram as a collab with you and build your own profile page with your film and metrics, so a coach can see you play in one tap.${from ? ` Packages from $${esc(from)}, one time.` : ""}</p>
      ${proof}</div>
      <div class="lvl-getfeat-btns">
        <a class="btn btn-peach btn-lg" href="https://ig.me/m/${esc(handle)}" target="_blank" rel="noopener" data-track="fml_getfeatured_dm">Get featured: DM @${esc(handle)}</a>
        ${checkoutOn ? `<a class="btn btn-line" href="index.html#packages" data-track="fml_getfeatured_order">See packages</a>` : ""}
      </div>`;
    return el;
  }
  function place() {
    const res = app.querySelector(".lvl-results");
    if (!res || res.querySelector(".lvl-getfeat")) return;
    const el = card();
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
