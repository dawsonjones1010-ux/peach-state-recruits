/* Find My Level: a "Get featured" card in every result. Lives outside ui.js so the estimator
   can change freely: whenever the results view renders (#lvlApp .lvl-results), the card is added once per read.
   Counted in site_events: fml_getfeatured_order (detail basic or compare), fml_getfeatured_dm, and package_click
   (sent by the checkout step in shared.js when the $25 button is tapped). */
(function () {
  "use strict";
  const app = document.getElementById("lvlApp");
  if (!app) return;
  const C = window.PSR_CONFIG || {};
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const handle = C.instagram || "peachstaterecruits";
  const checkoutOn = !!(window.PSR && window.PSR.checkoutEnabled ? window.PSR.checkoutEnabled(C) : C.checkoutEnabled);
  const links = C.paymentLinks || {};
  const PK = {}; (C.packages || []).forEach(p => { PK[p.id] = p; });
  // Dec 17: the $25 Basic feature is the offer for every result. Pro and Elite are one "compare" line under it.
  // (Before this, juniors, seniors and D1-range results were sent to Pro or Elite, so most visitors never saw $25.)
  function pickPackage() { return { id: "basic" }; }
  const basic = PK.basic || { price: 25 };
  const price = `$${basic.price}`;
  // Set by ui.js when someone comes back from creating an account or signing in (?unlocked=1), for this visit only.
  const afterSignup = () => !!window.PSRFmlAfterSignup;
  let n = 0;
  function card() {
    const el = document.createElement("section");
    const id = "gfTitle" + (n++ || "");
    const post = afterSignup();
    el.className = "lvl-getfeat no-print" + (post ? " lvl-getfeat-post" : "");
    el.setAttribute("aria-labelledby", id);
    const pk = pickPackage();
    const canBuy = checkoutOn && !!links[pk.id];
    const proof = (window.PSR && window.PSR.basicFeatureProof) ? window.PSR.basicFeatureProof() : "";
    const buy = canBuy ? `<a class="btn btn-peach btn-lg" href="${esc(links[pk.id])}" target="_blank" rel="noopener" data-track="fml_getfeatured_order" data-track-detail="${esc(pk.id)}">Get my ${esc(price)} feature</a>` : "";
    // After sign-up the DM button is an equal main button; otherwise it's the quiet secondary choice.
    const dmMain = post || !canBuy;
    const dm = `<a class="btn ${dmMain ? "btn-peach btn-lg" : "btn-line"}" href="https://ig.me/m/${esc(handle)}" target="_blank" rel="noopener" data-track="fml_getfeatured_dm"${post ? ' data-track-detail="after_signup"' : ""}>${dmMain ? "" : "Questions? "}DM @${esc(handle)}</a>`;
    const head = post ? `Your result is saved. Next step: your ${esc(price)} feature.` : `Get featured on @${esc(handle)} for ${esc(price)}.`;
    el.innerHTML = `<div class="lvl-getfeat-copy">${post ? "" : `<span class="lvl-getfeat-kick">Next step</span>`}
      <h3 id="${id}">${head}</h3>
      <p>One time. Send your 3 best clips and we make a cover photo. You approve it before it posts. Practice and cage clips work, any time of year.</p>
      ${canBuy ? `<p class="lvl-gf-more">Want a full coach-ready video? <a href="/#packages" data-track="fml_getfeatured_order" data-track-detail="compare">Compare packages</a></p>` : ""}
      ${proof}</div>
      <div class="lvl-getfeat-side">
        <div class="lvl-getfeat-btns${post && canBuy ? " is-equal" : ""}">${buy}${dm}</div>
        ${canBuy ? `<p class="lvl-gf-note">Checkout asks for the player's Instagram @ so we can match your order.</p>` : ""}
      </div>`;
    return el;
  }
  // Where the card goes in one read: after the level board and its "save this result" line, ahead of the
  // next-level board, the next-steps checklist and the college list. Right after sign-up it goes to the top.
  function placeIn(read) {
    if (read.querySelector(":scope > .lvl-getfeat")) return;
    const el = card();
    if (afterSignup()) { read.insertBefore(el, read.firstChild); return; }
    const board = read.querySelector(":scope > .lvl-board");
    if (board) {
      const after = board.nextElementSibling && board.nextElementSibling.classList.contains("lvl-acct-line") ? board.nextElementSibling : board;
      after.after(el); return;
    }
    read.appendChild(el);
  }
  function place() {
    const res = app.querySelector(".lvl-results");
    if (!res) return;
    const reads = res.querySelectorAll(".lvl-read[data-read]");
    if (reads.length) { reads.forEach(placeIn); return; }
    if (res.querySelector(".lvl-getfeat")) return;
    const anchor = res.querySelector(":scope > .lvl-res-actions");
    if (anchor) res.insertBefore(card(), anchor); else res.appendChild(card());
  }
  function replaceAll() { app.querySelectorAll(".lvl-getfeat").forEach(old => old.remove()); n = 0; place(); }
  document.addEventListener("psr:fml-result", replaceAll);
  // Coming back from sign-up lands at the top of the page, so bring the card (and the result under it) into view.
  document.addEventListener("psr:fml-after-signup", () => {
    replaceAll();
    const c = app.querySelector(".lvl-tabpanel:not([hidden]) .lvl-getfeat") || app.querySelector(".lvl-getfeat");
    if (c) requestAnimationFrame(() => c.scrollIntoView({ block: "start" }));
  });
  new MutationObserver(place).observe(app, { childList: true, subtree: true });
  place();
})();
