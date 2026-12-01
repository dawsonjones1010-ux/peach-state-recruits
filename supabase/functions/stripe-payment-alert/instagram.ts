// Pure helpers (no Deno APIs) so they can be unit-tested with plain Node.
// Normalize a buyer-typed Instagram handle: trim, drop a leading '@', lowercase, no spaces/control chars, max 40 chars.
export function normalizeInstagram(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const h = raw.trim().replace(/^@+/, "").replace(/[\s\u0000-\u001f]/g, "").toLowerCase().slice(0, 40);
  return h || null;
}

// Reads the required 'instagram' custom field from a Checkout Session. Missing/odd shapes return null, never throw.
export function instagramFromSession(session: any): string | null {
  try {
    const fields = session?.custom_fields;
    if (!Array.isArray(fields)) return null;
    const f = fields.find((x: any) => x?.key === "instagram");
    return normalizeInstagram(f?.text?.value);
  } catch {
    return null;
  }
}
