#!/usr/bin/env node
/* Bakes crawler-readable copies of JavaScript-rendered content into the static HTML.
   Run after changing prices or FAQ:  node tools/seo_static.js
   - index.html: the package cards (names, prices, what's included) inside #pricing, which the page
     script replaces on load; Offer + FAQPage structured data.
   - baseball-player-features.html: the same package list and Offer data.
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
  // Current homepage (Dec 11, 2026 design): plan cards are plain HTML between markers, FAQ is a grid of h3 + p.
  const tick = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>';
  const best = p => { const r = (C.compare || []).find(x => x.label === "Best for"); return r && r[p.id] ? r[p.id] : ""; };
  const short = p => p.name.split(" ")[0];
  // Dec 18: Basic shows its list; Pro and Elite fold theirs behind "What's included".
  const chev = '<svg class="plan-more-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
  const plans = C.packages.map(p => {
    const paid = checkoutOn && C.paymentLinks && C.paymentLinks[p.id];
    const href = paid ? C.paymentLinks[p.id] : dmHref;
    const lines = [p.clips, ...p.features].map(f => `<li>${tick}<span>${esc(f)}</span></li>`).join("");
    return `<article class="plan${p.highlight ? " plan--lead" : ""}" id="plan-${esc(p.id)}" aria-labelledby="plan-${esc(p.id)}-t">
  <div class="plan-head"><h3 id="plan-${esc(p.id)}-t">${esc(p.name)}</h3>${p.highlight ? '<span class="plan-flag">Most complete</span>' : ""}</div>
${best(p) ? `  <p class="plan-best">Best for: ${esc(best(p))}</p>\n` : ""}  <p class="plan-price">$${p.price}<small>${esc(p.unit)}</small></p>
  <p class="plan-tagline">${esc(p.tagline)}</p>
${p.id === "basic" ? `  <ul>${lines}</ul>` : `  <details class="plan-more"><summary>What’s included${chev}</summary><ul>${lines}</ul></details>`}
  <a class="btn ${p.highlight ? "btn--primary" : "btn--secondary"}" href="${esc(href)}" data-pkg="${esc(p.id)}" rel="noopener"${paid ? "" : ' target="_blank"'}>${paid ? "Order " + esc(short(p)) : esc(dmLabel)}</a>
</article>`;
  }).join("");
  idx = between(idx, "<!--seo:plans-->", "<!--/seo:plans-->", plans);
  const faqSec = idx.slice(idx.indexOf('<section class="section" id="faq"'), idx.indexOf("</section>", idx.indexOf('id="faq"')));
  qa = [...faqSec.matchAll(/<div><h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p><\/div>/g)].map(m => ({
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
  h = between(h, '<div class="pricing" id="pricing">', "</div><!--/pricing-->", lpCards);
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
