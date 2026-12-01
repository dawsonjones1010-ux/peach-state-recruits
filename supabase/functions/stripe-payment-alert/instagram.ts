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
export function instagramFromClientRef(ref: unknown): string | null {
  if (typeof ref !== "string") return null;
  const m = /^ig_([a-z0-9_-]{1,30})$/i.exec(ref.trim());
  return m ? normalizeInstagram(m[1].replace(/-/g, ".")) : null;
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
