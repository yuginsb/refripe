// payment-webhook — notifications des prestataires de paiement.
//
// URL : /functions/v1/payment-webhook?provider=saspay|jeko|wave|orange_money|sandbox
// verify_jwt = false (appelé par Wave / Orange Money) : l'authenticité est
// garantie par la signature HMAC (Wave, sandbox) ou le notif_token (Orange Money).
//
// Idempotent : chaque événement est journalisé dans payment_events
// (unique provider + event_id) ; confirm_payment / fail_payment sont eux-mêmes
// idempotents côté SQL. Transition : PAYMENT_PENDING → PAID → AWAITING_SHIPMENT.

import { errorResponse, json } from "../_shared/http.ts";
import { reconcilePending } from "../_shared/reconcile.ts";
import { type PaymentProvider, paymentMode, providerByName, timingSafeEqual, type WebhookEvent, WebhookSignatureError } from "../_shared/payments.ts";
import { adminClient } from "../_shared/supabase.ts";

Deno.serve(async (req: Request): Promise<Response> => {
  // Vérification de l'adresse par le prestataire (SasPay teste l'URL à l'enregistrement) : 200, rien d'autre.
  if (req.method === "GET" || req.method === "HEAD") return json({ ok: true });
  if (req.method !== "POST") return errorResponse("Méthode non autorisée", 405);

  const providerName = new URL(req.url).searchParams.get("provider");
  const found = providerByName(providerName);
  if (!found) return errorResponse("Prestataire inconnu", 400);
  const provider: PaymentProvider = found;
  // Sécurité (audit 12/2026) : en production, le webhook sandbox est fermé. Sinon, quiconque
  // détient SANDBOX_WEBHOOK_SECRET (CI, poste d'un associé) pourrait marquer une commande payée.
  if (provider.name === "sandbox" && paymentMode() === "live") {
    console.warn("payment-webhook: appel sandbox refusé en mode live");
    return errorResponse("Prestataire inconnu", 400);
  }

  const rawBody = await req.text();
  const admin = adminClient();

  let event: WebhookEvent;
  try {
    event = await provider.parseWebhook(req.headers, rawBody);
  } catch (e) {
    if (e instanceof WebhookSignatureError || e instanceof SyntaxError) {
      console.warn("payment-webhook: signature/corps invalide", provider.name, (e as Error).message);
      // SasPay envoie un appel de test non signé quand on enregistre l'URL : on répond 200 sans rien
      // faire (aucune commande touchée). Les autres prestataires gardent le refus 401.
      if (provider.name === "saspay") return json({ received: true, ignored: "signature" });
      return errorResponse("Signature invalide", 401);
    }
    console.error("payment-webhook: parse", e);
    return errorResponse("Erreur interne", 500);
  }

  try {
    // SasPay : la notification ne désigne pas la session ; elle déclenche la revérification, auprès de
    // SasPay, des sessions en attente (statut revérifié côté opérateur, jamais celui du message).
    if (provider.reconcileOnWebhook) {
      const result = await reconcilePending(admin, provider);
      return json({ received: true, ...result });
    }

    // Résolution de la commande et vérification complémentaire.
    let orderId = event.orderId;
    if (event.notifToken) {
      // Orange Money : le notif_token doit correspondre à une session connue.
      const { data: payment, error } = await admin
        .from("payments")
        .select("order_id, notif_token")
        .eq("provider", provider.name)
        .eq("notif_token", event.notifToken)
        .maybeSingle<{ order_id: string; notif_token: string }>();
      if (error) throw error;
      if (!payment || !timingSafeEqual(payment.notif_token, event.notifToken)) {
        return errorResponse("Signature invalide", 401);
      }
      orderId = payment.order_id;
    }
    // Jèko : la commande se retrouve par la session (id de la demande) ou par notre référence.
    let jekoSession: { order_id: string; session_id: string | null } | null = null;
    const safe = (v: string | null | undefined) => (v && /^[A-Za-z0-9_-]{1,100}$/.test(v) ? v : null);
    if (!orderId && (safe(event.sessionId) || safe(event.reference))) {
      event.sessionId = safe(event.sessionId);
      event.reference = safe(event.reference);
      let q = admin.from("payments").select("order_id, session_id").eq("provider", provider.name);
      q = event.sessionId && event.reference
        ? q.or(`session_id.eq.${event.sessionId},raw->>reference.eq.${event.reference}`)
        : event.sessionId ? q.eq("session_id", event.sessionId) : q.eq("raw->>reference", event.reference!);
      const { data, error } = await q.limit(1).maybeSingle<{ order_id: string; session_id: string | null }>();
      if (error) throw error;
      jekoSession = data;
      orderId = data?.order_id ?? null;
    }
    if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
      console.warn("payment-webhook: commande introuvable", provider.name, event.sessionId, event.reference);
      return json({ received: true, ignored: "no_order" });
    }

    // Contre-vérification auprès du prestataire avant de confirmer (Jèko) : le webhook seul ne suffit pas.
    if (event.outcome === "succeeded" && provider.checkStatus && jekoSession?.session_id) {
      const remote = await provider.checkStatus(jekoSession.session_id);
      if (remote !== "success") {
        console.warn("payment-webhook: statut non confirmé par le prestataire", provider.name, remote, orderId);
        return json({ received: true, ignored: `remote_${remote}` });
      }
    }

    // Une notification n'est prise en compte que si une session de paiement a bien été ouverte
    // par payment-init pour cette commande et ce prestataire (défense en profondeur).
    const { data: session, error: sessionError } = await admin
      .from("payments")
      .select("id")
      .eq("order_id", orderId)
      .eq("provider", provider.name)
      .limit(1)
      .maybeSingle<{ id: string }>();
    if (sessionError) throw sessionError;
    if (!session) {
      console.warn("payment-webhook: aucune session connue", provider.name, orderId);
      return json({ received: true, ignored: "unknown_session" });
    }

    // Idempotence : premier passage uniquement.
    const { error: dupError } = await admin
      .from("payment_events")
      .insert({ provider: provider.name, event_id: event.eventId, order_id: orderId, payload: event.raw });
    if (dupError) {
      if (dupError.code === "23505") return json({ received: true, duplicate: true });
      throw dupError;
    }

    if (event.outcome === "ignored") return json({ received: true, ignored: true });

    try {
      return await applyEvent(orderId);
    } catch (e) {
      // Échec du traitement : on « libère » l'événement pour que le retry du prestataire soit rejoué.
      await admin.from("payment_events").delete().eq("provider", provider.name).eq("event_id", event.eventId);
      throw e;
    }
  } catch (e) {
    console.error("payment-webhook", provider.name, e);
    return errorResponse("Erreur interne", 500);
  }

  async function applyEvent(orderId: string): Promise<Response> {
    if (event.outcome === "succeeded") {
      // Montant : celui de l'événement s'il est fourni, sinon celui de la session enregistrée.
      let amount = event.amount;
      if (amount == null) {
        const { data: p } = await admin
          .from("payments").select("amount")
          .eq("order_id", orderId).eq("provider", provider.name)
          .order("created_at", { ascending: false }).limit(1)
          .maybeSingle<{ amount: number }>();
        amount = p?.amount ?? null;
      }
      const { data, error } = await admin.rpc("confirm_payment", {
        p_order_id: orderId,
        p_amount: amount,
        p_provider: provider.name,
        p_provider_ref: event.providerRef,
      });
      if (error) throw error;
      if (data === "CANCELLED") {
        // Paiement arrivé après annulation (délai de 30 min dépassé) : remboursement manuel.
        console.error("payment-webhook: paiement reçu pour une commande annulée, à rembourser", orderId);
      }
      return json({ received: true, status: data });
    }

    const { data, error } = await admin.rpc("fail_payment", { p_order_id: orderId, p_provider: provider.name });
    if (error) throw error;
    return json({ received: true, status: data });
  }
});
