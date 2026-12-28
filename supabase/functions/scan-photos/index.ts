// scan-photos — analyse automatique des photos d'annonces (nudité, violence, automutilation).
//
// POST { listing_id?: string }
//   - par l'app juste après la publication (JWT de la vendeuse) : analyse SON annonce si elle est
//     « à analyser », puis quelques annonces en retard (au plus SWEEP_BATCH) ;
//   - par la tâche planifiée (en-tête x-scan-secret = PHOTO_SCAN_SECRET) : analyse le retard.
// → 200 { scanned: [{ id, state, labels }], skipped?: string }
//
// Service : OpenAI omni-moderation-latest (gratuit, une requête par photo). Clé : secret OPENAI_API_KEY.
// Sans clé, rien n'est analysé et les annonces restent « à analyser » (traitées dès que la clé existe).
// Une photo signalée ne supprime rien : public.photo_scan_result met l'annonce « en vérification »
// dans la file de l'équipe, avec les catégories trouvées.

import { errorResponse, json, optionalEnv, requireEnv, timingSafeEqual, preflight } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

const BUCKET = "listing-photos";
const MAX_PHOTOS = 8;
const SWEEP_BATCH = 3;
/** Catégories qui comptent pour une photo (celles que le modèle évalue sur les images). */
const LABELS: Record<string, string> = {
  "sexual": "nudité",
  "violence": "violence",
  "violence/graphic": "violence choquante",
  "self-harm": "automutilation",
  "self-harm/intent": "automutilation",
  "self-harm/instructions": "automutilation",
};

type Admin = ReturnType<typeof adminClient>;
interface Listing { id: string; seller_id: string; photos: string[] | null; photo_scan: string | null }
interface ScanOutcome { id: string; state: "clean" | "flagged" | "error"; labels: string[] }

function photoUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${requireEnv("SUPABASE_URL")}/storage/v1/object/public/${BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/** Une photo → catégories signalées et scores. */
async function moderate(apiKey: string, url: string): Promise<{ labels: string[]; scores: Record<string, number> }> {
  const res = await fetch("https://api.openai.com/v1/moderations", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({ model: "omni-moderation-latest", input: [{ type: "image_url", image_url: { url } }] }),
  });
  if (!res.ok) throw new Error(`moderation ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.json() as {
    results?: { categories?: Record<string, boolean>; category_scores?: Record<string, number> }[];
  };
  const r = body.results?.[0] ?? {};
  const labels = new Set<string>();
  const scores: Record<string, number> = {};
  for (const [cat, label] of Object.entries(LABELS)) {
    const score = r.category_scores?.[cat];
    if (typeof score === "number") scores[cat] = Math.round(score * 1000) / 1000;
    if (r.categories?.[cat]) labels.add(label);
  }
  return { labels: [...labels], scores };
}

async function scanListing(admin: Admin, apiKey: string, l: Listing): Promise<ScanOutcome> {
  const photos = (l.photos ?? []).slice(0, MAX_PHOTOS);
  const labels = new Set<string>();
  const details: Record<string, unknown>[] = [];
  try {
    for (const [i, path] of photos.entries()) {
      const r = await moderate(apiKey, photoUrl(path));
      r.labels.forEach((x) => labels.add(x));
      details.push({ photo: i + 1, labels: r.labels, scores: r.scores });
    }
  } catch (e) {
    console.error(`scan-photos ${l.id}`, e);
    await admin.rpc("photo_scan_result", { p_listing_id: l.id, p_state: "error", p_labels: [], p_details: { error: String(e).slice(0, 300) } });
    return { id: l.id, state: "error", labels: [] };
  }
  const state = labels.size ? "flagged" : "clean";
  const { error } = await admin.rpc("photo_scan_result", {
    p_listing_id: l.id, p_state: state, p_labels: [...labels], p_details: { photos: details },
  });
  if (error) throw new Error(error.message);
  return { id: l.id, state, labels: [...labels] };
}

async function enabled(admin: Admin): Promise<boolean> {
  const { data } = await admin.from("app_settings").select("value").eq("key", "mod_photo_scan_enabled").maybeSingle();
  // value est du jsonb : "0", 0 ou false coupent l'analyse.
  const v = String(data?.value ?? "1").replace(/"/g, "").trim().toLowerCase();
  return v !== "0" && v !== "false";
}

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    return await handle(req);
  } catch (e) {
    console.error("scan-photos crash", e);
    const secret = optionalEnv("PHOTO_SCAN_SECRET");
    const given = req.headers.get("x-scan-secret") ?? "";
    const scheduled = !!secret && !!given && timingSafeEqual(given, secret);
    return errorResponse(scheduled ? `Erreur : ${String((e as Error)?.stack ?? e).slice(0, 600)}` : "Analyse impossible pour l'instant.", 500, "scan_failed");
  }
});

async function handle(req: Request): Promise<Response> {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return errorResponse("Méthode non autorisée", 405);
  const admin = adminClient();

  // Qui appelle : la tâche planifiée (secret) ou une membre connectée (JWT vérifié ici : verify_jwt = false
  // dans config.toml pour accepter aussi l'appel planifié).
  const secret = optionalEnv("PHOTO_SCAN_SECRET");
  const given = req.headers.get("x-scan-secret") ?? "";
  const scheduled = !!secret && !!given && timingSafeEqual(given, secret);
  let userId: string | null = null;
  if (!scheduled) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return errorResponse("Connectez-vous pour continuer.", 401, "not_authenticated");
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return errorResponse("Connectez-vous pour continuer.", 401, "not_authenticated");
    userId = data.user.id;
  }

  const apiKey = optionalEnv("OPENAI_API_KEY");
  if (!apiKey) return json({ scanned: [], skipped: "no_provider" });
  if (!(await enabled(admin))) return json({ scanned: [], skipped: "disabled" });

  const body = await req.json().catch(() => ({})) as { listing_id?: string };
  const todo: Listing[] = [];
  const columns = "id, seller_id, photos, photo_scan";

  // 1. L'annonce que la vendeuse vient de publier (seulement la sienne).
  if (userId && body.listing_id) {
    const { data } = await admin.from("listings").select(columns).eq("id", body.listing_id).maybeSingle();
    const l = data as Listing | null;
    if (l && l.seller_id === userId && l.photo_scan === "pending") todo.push(l);
  }
  // 2. Le retard (annonces publiées depuis plus de 2 minutes et jamais analysées), au plus SWEEP_BATCH
  //    par appel d'une membre, 25 pour la tâche planifiée.
  const before = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: late, error: lateError } = await admin.from("listings").select(columns)
    .eq("photo_scan", "pending").lt("created_at", before)
    .order("created_at", { ascending: true }).limit(scheduled ? 25 : SWEEP_BATCH);
  if (lateError) return errorResponse(scheduled ? `Lecture impossible : ${lateError.message}` : "Analyse impossible pour l'instant.", 500, "scan_failed");
  for (const l of (late ?? []) as Listing[]) if (!todo.some((x) => x.id === l.id)) todo.push(l);

  const scanned: ScanOutcome[] = [];
  try {
    for (const l of todo) scanned.push(await scanListing(admin, apiKey, l));
  } catch (e) {
    console.error("scan-photos", e);
    // Detail only for the scheduled task (secret); members get a plain message.
    return errorResponse(scheduled ? `Analyse impossible : ${String((e as Error)?.message ?? e).slice(0, 300)}` : "Analyse impossible pour l'instant.", 500, "scan_failed");
  }
  return json({ scanned });
}
