/* Find My Level: a "Get featured" card in every result. Lives outside ui.js so the estimator
   can change freely: whenever the results view renders (#lvlApp .lvl-results), the card is added once per read.
   Counted in site_events: fml_getfeatured_order (detail basic, compare or example), fml_getfeatured_dm, and package_click
   (basic.fml_result, sent by the checkout step in shared.js when the $25 button is tapped). */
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
  // Dec 22: a real feature cover from the same kind of player (pitcher, catcher, infielder, outfielder), linked to
  // their profile, and the same handle-then-Stripe Basic step as the player-profile strip (package_click basic.fml_result).
  const EXAMPLES = {
    pitcher: { slug: "collin-vaughan", name: "Collin Vaughan", pos: "RHP", year: 2027 },
    catcher: { slug: "judd-pearson", name: "Judd Pearson", pos: "C/1B", year: 2029 },
    outfielder: { slug: "frankie-fasone", name: "Frankie Fasone", pos: "CF/SS", year: 2031 },
    infielder: { slug: "beck-hoover", name: "Beck Hoover", pos: "SS/OF", year: 2027 }
  };
  function exampleFor(read) {
    const h = read && read.querySelector ? read.querySelector('[id^="read"]') : null;
    const t = ((h && h.textContent) || (window.PSRFmlLast && window.PSRFmlLast.position) || "").toLowerCase();
    if (/pitcher/.test(t)) return EXAMPLES.pitcher;
    if (/catcher/.test(t)) return EXAMPLES.catcher;
    if (/fielder/.test(t)) return EXAMPLES.outfielder;
    return EXAMPLES.infielder;
  }
  let n = 0;
  function card(read) {
    const el = document.createElement("section");
    const id = "gfTitle" + (n++ || "");
    const post = afterSignup();
    el.className = "lvl-getfeat no-print" + (post ? " lvl-getfeat-post" : "");
    el.setAttribute("aria-labelledby", id);
    const pk = pickPackage();
    const canBuy = checkoutOn && !!links[pk.id];
    const ex = exampleFor(read);
    const page = `/player/${ex.slug}/`;
    const thumb = `<a class="lvl-gf-ex" href="${page}" data-track="fml_getfeatured_order" data-track-detail="example">
        <picture><source type="image/webp" srcset="/images/players/${ex.slug}-640.webp"><img src="/images/players/${ex.slug}-640.jpg" alt="${esc(ex.name)} feature cover" width="640" height="800" loading="lazy" decoding="async"></picture>
        <span><b>${esc(ex.name)}</b><br>${esc(ex.pos)}, Class of ${ex.year}<br><u>See the profile</u></span></a>`;
    const buy = canBuy ? `<a class="btn btn-peach btn-lg" href="${esc(links[pk.id])}" data-pkg="${esc(pk.id)}" data-buy-src="fml_result" target="_blank" rel="noopener" data-track="fml_getfeatured_order" data-track-detail="${esc(pk.id)}">Get my ${esc(price)} feature</a>` : "";
    // After sign-up the DM button is an equal main button; otherwise it's the quiet secondary choice.
    const dmMain = post || !canBuy;
    const dm = `<a class="btn ${dmMain ? "btn-peach btn-lg" : "btn-line"}" href="https://ig.me/m/${esc(handle)}" target="_blank" rel="noopener" data-track="fml_getfeatured_dm"${post ? ' data-track-detail="after_signup"' : ""}>${dmMain ? "" : "Questions? "}DM @${esc(handle)}</a>`;
    const like = `get featured like ${esc(ex.name)}, ${esc(price)} once.`;
    const head = post ? `Your result is saved. Next step: ${like}` : like.charAt(0).toUpperCase() + like.slice(1);
    el.innerHTML = `${thumb}<div class="lvl-getfeat-copy">${post ? "" : `<span class="lvl-getfeat-kick">Next step</span>`}
      <h3 id="${id}">${head}</h3>
      <p>After checkout, send your 3 best clips and we make the cover. You approve it before it posts. Practice and cage clips work, any time of year.</p>
      ${canBuy ? `<p class="lvl-gf-more">Want a full coach-ready video? <a href="/#packages" data-track="fml_getfeatured_order" data-track-detail="compare">Compare packages</a></p>` : ""}
      </div>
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
    const el = card(read);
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
    if (anchor) res.insertBefore(card(res), anchor); else res.appendChild(card(res));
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
