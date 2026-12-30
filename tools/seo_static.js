#!/usr/bin/env node
/* Bakes crawler-readable copies of JavaScript-rendered content into the static HTML.
   Run after changing prices or FAQ:  node tools/seo_static.js
   - index.html: the package cards (names, prices, what's included) inside #pricing, which the page
     script replaces on load; Offer + FAQPage structured data.
   - baseball-player-features.html: the same package cards and Offer data.
   It also rewrites llms.txt from an older template: restore llms.txt afterwards (tools/build_llms.py owns it).
   Everything comes from config.js and the FAQ already written in index.html, so nothing is invented. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, ".."), SITE = "https://peachstaterecruits.com";
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "config.js"), "utf8"), ctx);
const C = ctx.window.PSR_CONFIG; if (!C || !C.packages) throw new Error("config.js: no packages");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const strip = s => String(s).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "’").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const ld = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, "\\u003c") + "</script>";
function between(html, a, b, inner) {
  const i = html.indexOf(a), j = html.indexOf(b, i + a.length);
  if (i < 0 || j < 0) throw new Error("marker missing: " + a);
  return html.slice(0, i + a.length) + inner + html.slice(j);
}
const checkoutOn = !!C.checkoutEnabled;
const handle = C.instagram || "peachstaterecruits";
const dmHref = "https://ig.me/m/" + handle;
const dmLabel = "Get featured: DM @" + handle;
const bestFor = (p) => { const r = (C.compare || []).find(x => x.label === "Best for"); return r && r[p.id] ? `<p class="plan-best"><b>Best for:</b> ${esc(r[p.id])}</p>` : ""; };
const clipsLine = p => "Includes " + p.clips.charAt(0).toLowerCase() + p.clips.slice(1) + ".";
const promiseHtml = p => `<ul class="plan-promise" aria-label="What to expect"><li>${esc(clipsLine(p))}</li><li>Delivered within an hour of receiving your clips.</li><li>${esc(C.terms.revisions)} included.</li></ul>`;
// withTerms: the landing page keeps the per-card Stripe line; the homepage says it once, under the cards (#payNote).
const makeCards = (withTerms) => C.packages.map(p => {
  const paid = checkoutOn && C.paymentLinks && C.paymentLinks[p.id];
  const href = paid ? C.paymentLinks[p.id] : dmHref;
  const label = paid ? `Buy ${p.name}, $${p.price}` : dmLabel;
  const termsPay = paid ? "Secure card checkout by Stripe." : "Order by Instagram DM to @" + handle + ".";
  return `
    <article class="plan${p.highlight ? " featured" : ""}" id="plan-${esc(p.id)}"><h3>${esc(p.name)}</h3><p class="plan-tag">${esc(p.tagline)}</p>${bestFor(p)}<div class="price">$${p.price}<small>${esc(p.unit)}</small></div><ul class="ticks">${p.features.map(f => `<li>${esc(f)}</li>`).join("")}</ul><a class="btn ${p.highlight ? "btn-peach" : "btn-ink"} btn-block" href="${esc(href)}"${paid ? "" : ' target="_blank" rel="noopener"'}>${esc(label)}</a>${promiseHtml(p)}`
    + ((withTerms || !paid) ? `<p class="plan-terms">${esc(termsPay)}</p>` : "") + `</article>`;
}).join("") + "\n    ";
// Dec 22: package cards show what you get as pictures, short labels, and the full list folded under "What's included".
// Basic: Collin Vaughan's real cover, his real collab post (the full, uncropped Instagram screenshot; tap opens it full
// size) and a real profile page. Pro and Elite: labeled design samples for a made-up player ("Sample Player"), rendered
// by tools/build_pkg_samples.py; to show a real piece later, replace the files in images/samples/ at the same paths.
// The same markup goes on the homepage (home.css) and the features page (styles.css); only the button classes differ.
const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>',
  video: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
  stat: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 17v-3M12 17v-6M15.5 17v-4.5"/>',
  files: '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M12 10.5v5M9.75 13.25 12 15.5l2.25-2.25"/>',
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 16.5h5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M7.5 13.5h1.5M11.25 13.5h1.5M15 13.5h1.5M7.5 16.5h1.5M11.25 16.5h1.5"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>'
};
const SHOTS = {
  basic: { items: [
    { img: "images/players/collin-vaughan-480", w: 480, h: 720, label: "Cover" },
    { img: "images/proof/collin-vaughan-collab-ig-480", w: 480, h: 815, proof: "images/proof/collin-vaughan-collab-ig-1080.jpg",
      alt: "Collin Vaughan’s collab post on Instagram", label: "Collab post" },
    { img: "images/deliverables/profile-page-480", w: 480, h: 600, label: "Profile page" }
  ], note: "From Collin Vaughan’s feature" },
  pro: { lead: "Everything in Basic, plus", items: [
    { img: "images/samples/pro-coach-video-960", w: 960, h: 540, wide: true, sample: true, alt: "Sample coach video frame for a made-up player", label: "60–90 sec coach video" },
    { img: "images/samples/pro-stat-card-480", w: 480, h: 600, sample: true, alt: "Sample stat card graphic for a made-up player", label: "Stat card graphic" }
  ], note: "Samples with a made-up player" },
  elite: { lead: "Everything in Pro, plus", items: [
    { img: "images/samples/elite-recruiting-pdf-480", w: 480, h: 600, sample: true, alt: "Sample one-page recruiting PDF for a made-up player", label: "Recruiting PDF" },
    { img: "images/samples/elite-schedule-480", w: 480, h: 600, sample: true, alt: "Sample schedule graphic for a made-up player", label: "Schedule graphic" },
    { icon: "mail", label: "Coach intro email" }
  ], note: "Samples with a made-up player" }
};
// The collab picture opens full size; tagged per page (homepage route tags, features page guide tags).
const PROOF_TAG = { home: 'data-track="home_route" data-track-detail="collab_proof"', lp: 'data-track="guide_click" data-track-detail="features.collab_proof"' };
const pic = x => `<picture><source type="image/webp" srcset="${x.img}.webp"><img src="${x.img}.jpg" alt="${esc(x.alt || "")}" width="${x.w}" height="${x.h}" loading="lazy" decoding="async"></picture>`;
const shotHtml = (x, variant) => x.proof
  ? `<li><a class="pk-shot pk-shot--proof" href="${x.proof}" target="_blank" rel="noopener" ${PROOF_TAG[variant]}>${pic(x)}</a>${esc(x.label)}</li>`
  : x.img
  ? `<li${x.wide ? ' class="pk-wide"' : ""}><span class="pk-shot${x.sample ? " pk-shot--sample" : ""}${x.wide ? " pk-shot--wide" : ""}">${pic(x)}${x.sample ? '<span class="pk-sample" aria-hidden="true">Sample</span>' : ""}</span>${esc(x.label)}</li>`
  : `<li><span class="pk-shot pk-shot--icon">${SVG(ICONS[x.icon])}</span>${esc(x.label)}</li>`;
const pictureCards = (variant) => C.packages.map(p => {
  const paid = checkoutOn && C.paymentLinks && C.paymentLinks[p.id];
  const href = paid ? C.paymentLinks[p.id] : dmHref;
  const sh = SHOTS[p.id] || { items: [] };
  const r = (C.compare || []).find(x => x.label === "Best for");
  const best = r && r[p.id] ? r[p.id] : "";
  const tick = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>';
  const lines = [p.clips, ...p.features, `${C.terms.revisions} included`].map(f => `<li>${tick}<span>${esc(f)}</span></li>`).join("");
  const btnCls = variant === "home" ? (p.highlight ? "btn btn--primary" : "btn btn--secondary") : (p.highlight ? "btn btn-peach btn-block" : "btn btn-ink btn-block");
  const label = paid ? `Order ${esc(p.name.split(" ")[0])}, $${p.price}` : esc(dmLabel);
  const chev = '<svg class="plan-more-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
  return `<article class="pk${p.highlight ? " pk--lead" : ""}" id="plan-${esc(p.id)}" aria-labelledby="plan-${esc(p.id)}-t">
  <div class="pk-head"><h3 id="plan-${esc(p.id)}-t">${esc(p.name)}</h3>${p.highlight ? '<span class="pk-flag">Most complete</span>' : ""}</div>
  <p class="pk-price">$${p.price}<small>${esc(p.unit)}</small></p>${best ? `<p class="pk-best">Best for ${esc(best.charAt(0).toLowerCase() + best.slice(1))}</p>` : ""}
  <div class="pk-media">${sh.lead ? `<p class="pk-plus">${esc(sh.lead)}</p>` : ""}<ul class="pk-shots" aria-label="What you get">${sh.items.map(x => shotHtml(x, variant)).join("")}</ul>${sh.note ? `<p class="pk-note">${esc(sh.note)}</p>` : ""}</div>
  <a class="${btnCls}" href="${esc(href)}" data-pkg="${esc(p.id)}" rel="noopener"${paid ? "" : ' target="_blank"'}>${label}</a>
  <details class="plan-more"><summary>What’s included${chev}</summary><ul>${lines}</ul></details>
</article>`;
}).join("");
const cards = makeCards(false), lpCards = makeCards(true);
const offers = {
  "@context": "https://schema.org", "@type": "Service", name: "Baseball player features and recruiting media",
  serviceType: "Baseball recruiting media", areaServed: { "@type": "Country", name: "United States" },
  provider: { "@type": "Organization", name: "Peach State Recruits", url: SITE + "/" },
  offers: C.packages.map(p => ({ "@type": "Offer", name: p.name, description: p.tagline + " " + p.features.join("; ") + ".",
    price: String(p.price), priceCurrency: "USD", url: SITE + "/#packages", availability: "https://schema.org/InStock" }))
};

// index.html
let idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
let qa;
if (idx.includes("<!--seo:plans-->")) {
  // Current homepage (Dec 22, 2026 trim): picture cards between markers; FAQ is a list of details/summary in #faq.
  idx = between(idx, "<!--seo:plans-->", "<!--/seo:plans-->", pictureCards("home"));
  const faqSec = idx.slice(idx.indexOf('id="faq"'), idx.indexOf("</section>", idx.indexOf('id="faq"')));
  qa = [...faqSec.matchAll(/<details><summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p><\/details>/g)].map(m => ({
    "@type": "Question", name: strip(m[1]), acceptedAnswer: { "@type": "Answer", text: strip(m[2]) } }));
} else {
  idx = between(idx, '<div class="pricing" id="pricing">', "</div>\n    <p class=\"pay-note\"", cards);
  const faqSec = idx.slice(idx.indexOf('<section id="faq"'), idx.indexOf("</section>", idx.indexOf('<section id="faq"')));
  qa = [...faqSec.matchAll(/<details><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map(m => ({
    "@type": "Question", name: strip(m[1]), acceptedAnswer: { "@type": "Answer", text: strip(m[2]) } }));
}
if (!qa.length) throw new Error("no FAQ found");
const faq = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: qa };
idx = idx.includes("<!--seo-static-->") ? between(idx, "<!--seo-static-->", "<!--/seo-static-->", "\n" + ld(offers) + "\n" + ld(faq) + "\n")
  : idx.replace("</head>", "<!--seo-static-->\n" + ld(offers) + "\n" + ld(faq) + "\n<!--/seo-static-->\n</head>");
if (!idx.includes("Find your level")) throw new Error("index.html is missing the free Find your level section");
if (!idx.includes('id="packages"')) throw new Error("index.html is missing #packages");
fs.writeFileSync(path.join(ROOT, "index.html"), idx);


// landing page
const lp = path.join(ROOT, "baseball-player-features.html");
if (fs.existsSync(lp)) {
  let h = fs.readFileSync(lp, "utf8");
  h = between(h, '<div class="pricing pk-grid" id="pricing">', "</div><!--/pricing-->", "\n    " + pictureCards("lp") + "\n    ");
  h = between(h, "<!--seo-static-->", "<!--/seo-static-->", "\n" + ld(offers) + "\n");
  fs.writeFileSync(lp, h);
}
console.log(`baked ${C.packages.length} packages and ${qa.length} FAQ answers`);

// llms.txt: a plain summary of the site for AI assistants and AI search.
const players = (fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8").match(/\/player\/[\w-]+\//g) || []).map(u => SITE + u);
const llms = `# Peach State Recruits

> Baseball recruiting media for high school and travel ball players across the U.S.: Instagram player features, coach-ready highlight videos and recruiting profile pages, plus free recruiting tools (Find My Level, College Finder, Camp Finder, Email Coach). Based on Instagram at @peachstaterecruits. Not a recruiting agency; no guarantees of offers or scholarships.

## Packages (one-time prices, USD; ${checkoutOn ? "buy by card on the website through Stripe, or ask questions by Instagram DM" : "order by Instagram DM"} to @${handle})
${C.packages.map(p => `- ${p.name}: $${p.price}. ${p.tagline} Includes: ${p.features.join("; ")}. ${p.clips}.`).join("\n")}

## Main pages
- [Home](${SITE}/): what Peach State Recruits does, packages, FAQ
- [Baseball player features](${SITE}/baseball-player-features.html): what a feature includes, examples, prices
- [Featured players](${SITE}/players.html): every player profile
- [Find My Level](${SITE}/find-my-level.html): free tool comparing a player's measurements with published college baseball benchmarks (D1 to JUCO)
- [College Finder](${SITE}/colleges.html): 1,600+ college baseball programs by level and state
- [Camp Finder](${SITE}/camps.html): college baseball camps
- [Email Coach](${SITE}/email-coach.html): free tool that drafts a personal email to a college coach from the player's own details
- [Start Here](${SITE}/recruiting-roadmap.html): step-by-step recruiting plan

## Player profiles
${players.map(u => `- ${u}`).join("\n")}
`;
fs.writeFileSync(path.join(ROOT, "llms.txt"), llms);
console.log(`wrote llms.txt with ${players.length} player profiles`);
