// Pure helpers (no Deno APIs) so they can be unit-tested with plain Node.
// Normalize a buyer-typed Instagram handle: trim, drop a leading '@', lowercase, no spaces/control chars, max 40 chars.
export function normalizeInstagram(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const h = raw.trim().replace(/^@+/, "").replace(/[\s\u0000-\u001f]/g, "").toLowerCase().slice(0, 40);
  return h || null;
}

// The site asks for the handle BEFORE sending the buyer to Stripe and appends it to the Payment Link as
// ?client_reference_id=ig_<handle>. Stripe only keeps letters, digits, '-' and '_' (up to 200), so a '.' in a handle is
// sent as '-' (Instagram handles never contain '-', so this is reversible). Must match shared.js (igRefId).
export function encodeIgRef(handle: string): string {
  return "ig_" + String(handle).toLowerCase().replace(/\./g, "-");
}
// A referral rides in the same field: ig_<buyer>--ref-<referrer> (shared.js clientRefId). Encoded handles never contain
// "--" (a handle can't have ".."), so the buyer is everything before the first "--ref-".
function splitClientRef(ref: unknown): { buyer: string | null; referrer: string | null } {
  if (typeof ref !== "string") return { buyer: null, referrer: null };
  const none = { buyer: null, referrer: null };
  const t = ref.trim();
  if (!/^ig_/i.test(t)) return none;
  const i = t.indexOf("--ref-");
  const buyerPart = i < 0 ? t.slice(3) : t.slice(3, i);
  const refPart = i < 0 ? null : t.slice(i + 6);
  const dec = (x: string) => /^[a-z0-9_-]{1,30}$/i.test(x) ? normalizeInstagram(x.replace(/-/g, ".")) : null;
  const buyer = dec(buyerPart);
  if (!buyer) return none;
  if (refPart === null) return { buyer, referrer: null };
  // A tail that is not a clean single handle makes the whole value suspect: ignore it entirely.
  if (/--/.test(refPart) || /-$/.test(refPart) || /--|-$/.test(buyerPart)) return none;
  const referrer = dec(refPart);
  return referrer ? { buyer, referrer } : none;
}
export function instagramFromClientRef(ref: unknown): string | null {
  return splitClientRef(ref).buyer;
}
// Normalized referrer handle, or null (none, malformed, or the buyer referring themselves).
export function referrerFromClientRef(ref: unknown): string | null {
  const { buyer, referrer } = splitClientRef(ref);
  return referrer && referrer !== buyer ? referrer : null;
}

// Handle for a Checkout Session: client_reference_id from the site's pre-checkout step first, then the legacy required
// 'instagram' custom field on the Payment Link (still used by buyers who reach the link without the site).
// Missing/odd shapes return null, never throw.
export function instagramFromSession(session: any): string | null {
  try {
    const fromRef = instagramFromClientRef(session?.client_reference_id);
    if (fromRef) return fromRef;
    const fields = session?.custom_fields;
    if (!Array.isArray(fields)) return null;
    const f = fields.find((x: any) => x?.key === "instagram");
    return normalizeInstagram(f?.text?.value);
  } catch {
    return null;
  }
}
