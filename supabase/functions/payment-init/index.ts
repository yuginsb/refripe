// payment-init — crée la session de paiement (Jèko, Wave ou Orange Money) d'une commande
// PAYMENT_PENDING appartenant à l'acheteuse authentifiée.
//
// POST { "order_id": "<uuid>" }   (JWT utilisateur requis : verify_jwt = true)
// → 200 { payment_id, provider, status, checkout_url, ussd_code, masked_phone, amount, method }
//
// v3 (paiement guidé) : l'app ouvre `checkout_url` (Wave : wave_launch_url, Orange Money :
// payment_url) avec UIApplication.open / SFSafariViewController, ou affiche `ussd_code`
// (OM_USSD_CODE, optionnel), puis interroge la commande toutes les 3 s jusqu'à PAID.
// `masked_phone` = numéro du compte masqué (« 07 07 •• •• 07 ») pour l'écran de confirmation.
// v4 : comptes e-mail / Google / Apple sans numéro → `masked_phone: null` (accepté en sandbox ;
// l'app demande le numéro via la RPC set_payment_phone). Priorité : profiles.phone, puis le
// téléphone de connexion SMS (comptes v1–v3), sinon null.
//
// En sandbox (PAYMENT_MODE=sandbox, tests locaux uniquement), le paiement est confirmé
// immédiatement : la commande passe PAYMENT_PENDING → PAID → AWAITING_SHIPMENT.

import { errorResponse, json, optionalEnv, requireEnv, preflight } from "../_shared/http.ts";
import { type PaymentMethod, PaymentUnavailableError, providersForMethod } from "../_shared/payments.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";

/** "+2250707070707" → "07 07 •• •• 07" ; "+221770000004" → "77 ••• •• 04". */
function maskPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("225") && digits.length === 13) digits = digits.slice(3);
  else if (digits.startsWith("221") && digits.length === 12) digits = digits.slice(3);
  if (digits.length === 10) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 4)} •• •• ${digits.slice(8, 10)}`;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 2)} ••• •• ${digits.slice(7, 9)}`;
  }
  return digits.length > 4 ? `•• ${digits.slice(-2)}` : null;
}

interface OrderRow {
  id: string;
  buyer_id: string;
  listing_title: string;
  item_price: number;
  delivery_fee: number;
  buyer_fee: number;
  payment: PaymentMethod;
  status: string;
  ref: string;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return errorResponse("Méthode non autorisée", 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return errorResponse("Connectez-vous pour continuer.", 401, "not_authenticated");

  let orderId: string;
  let fromApp = false; // appli iPhone/Android : retour par /retour-paiement, qui rouvre l'appli
  try {
    const body = await req.json();
    orderId = String(body?.order_id ?? "");
    fromApp = body?.client === "app";
  } catch {
    return errorResponse("Corps JSON invalide", 400);
  }
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return errorResponse("order_id invalide", 400);

  try {
    const { data: userData, error: userError } = await userClient(authorization).auth.getUser();
    if (userError || !userData?.user) return errorResponse("Session expirée, reconnectez-vous.", 401, "not_authenticated");
    const userId = userData.user.id;

    const admin = adminClient();
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, buyer_id, listing_title, item_price, delivery_fee, buyer_fee, payment, status, ref")
      .eq("id", orderId)
      .maybeSingle<OrderRow>();
    if (orderError) throw orderError;
    if (!order || order.buyer_id !== userId) return errorResponse("Commande introuvable.", 404, "not_found");

    // Montant payé = article + livraison + frais de protection (même calcul que confirm_payment).
    const amount = order.item_price + order.delivery_fee + (order.buyer_fee ?? 0);
    const { data: profile } = await admin
      .from("profiles")
      .select("phone")
      .eq("id", userId)
      .maybeSingle<{ phone: string | null }>();
    const extra = {
      amount,
      method: order.payment,
      masked_phone: maskPhone(profile?.phone || userData.user.phone || null),
      ussd_code: order.payment === "orange_money" ? (optionalEnv("OM_USSD_CODE") || null) : null,
    };

    // Idempotence : commande déjà payée / annulée → on renvoie simplement l'état.
    if (order.status !== "PAYMENT_PENDING") {
      return json({ payment_id: null, provider: null, status: order.status, checkout_url: null, ...extra });
    }

    const providers = providersForMethod(order.payment);

    // Idempotence : une session déjà ouverte (chez l'un des prestataires configurés) est réutilisée.
    // On demande d'abord où en est cette session (un échec n'envoie pas toujours de webhook,
    // et le webhook d'un succès peut avoir du retard) : payé → confirmé, échoué → nouvelle session.
    let { data: existing } = await admin
      .from("payments")
      .select("id, checkout_url, session_id, provider")
      .eq("order_id", order.id)
      .in("provider", providers.map((p) => p.name))
      .eq("state", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string; checkout_url: string | null; session_id: string | null; provider: string }>();
    const existingProvider = existing ? providers.find((p) => p.name === existing!.provider) ?? null : null;
    if (existing && existingProvider?.checkStatus && existing.session_id) {
      const remote = await existingProvider.checkStatus(existing.session_id).catch((e) => {
        console.warn("payment-init: statut indisponible", existingProvider.name, String(e));
        return "pending" as const;
      });
      if (remote === "success") {
        const { data, error } = await admin.rpc("confirm_payment", {
          p_order_id: order.id, p_amount: amount, p_provider: existingProvider.name, p_provider_ref: existing.session_id,
        });
        if (error) throw error;
        return json({ payment_id: existing.id, provider: existingProvider.name, status: String(data), checkout_url: null, ...extra });
      }
      if (remote === "error") {
        await admin.from("payments").update({ state: "failed" }).eq("id", existing.id);
        existing = null;
      }
    }
    if (existing && existingProvider && !existingProvider.autoConfirm) {
      return json({
        payment_id: existing.id, provider: existingProvider.name, status: order.status,
        checkout_url: existing.checkout_url, ...extra,
      });
    }
    existing = null;

    const functionsBase = `${requireEnv("SUPABASE_URL")}/functions/v1`;
    const { data: buyerProfile } = await admin.from("profiles").select("username").eq("id", userId).maybeSingle<{ username: string }>();
    const buyerName = buyerProfile?.username ?? undefined;
    const appScheme = optionalEnv("APP_URL_SCHEME", "refripe");
    const webUrl = optionalEnv("APP_WEB_URL", "https://refripe.ci").replace(/\/$/, "");

    // Premier prestataire qui accepte d'ouvrir la session ; s'il refuse (clés refusées, API coupée),
    // le suivant prend le relais. Tous refusent : l'erreur du dernier remonte.
    let provider = providers[0];
    let session: Awaited<ReturnType<typeof provider.createSession>> | null = null;
    let lastError: unknown = null;
    for (const candidate of providers) {
      try {
        session = await candidate.createSession({
          orderId: order.id,
          amount,
          currency: "XOF",
          method: order.payment,
          description: `ReFripe — ${order.listing_title}`.slice(0, 120),
          successUrl: `${appScheme}://orders/${order.id}?payment=success`,
          errorUrl: `${appScheme}://orders/${order.id}?payment=error`,
          // Site : retour sur la commande. Appli : page de retour qui rouvre l'appli (refripe://) et
          // ferme la fenêtre de paiement (la page du prestataire n'accepte qu'une adresse https).
          webSuccessUrl: fromApp ? `${webUrl}/retour-paiement?ref=${order.ref}&payment=success&app=1` : `${webUrl}/commande/${order.ref}?payment=success`,
          webErrorUrl: fromApp ? `${webUrl}/retour-paiement?ref=${order.ref}&payment=error&app=1` : `${webUrl}/commande/${order.ref}?payment=error`,
          orderRef: order.ref,
          customerEmail: userData.user.email ?? undefined,
          customerName: buyerName,
          // Numéro du profil (+225…) : SasPay le préremplit au lieu de le redemander.
          customerPhone: profile?.phone || userData.user.phone || undefined,
          webhookUrl: `${functionsBase}/payment-webhook?provider=${candidate.name}`,
        });
        provider = candidate;
        break;
      } catch (e) {
        lastError = e;
        console.warn("payment-init: prestataire indisponible, essai du suivant", candidate.name, String(e).slice(0, 300));
      }
    }
    if (!session) throw lastError ?? new PaymentUnavailableError("Aucun prestataire n’a ouvert la session");

    let paymentId: string | null = null;
    if (!paymentId) {
      const { data: inserted, error: insertError } = await admin
        .from("payments")
        .insert({
          order_id: order.id,
          provider: provider.name,
          amount,
          currency: "XOF",
          session_id: session.sessionId,
          checkout_url: session.checkoutUrl,
          notif_token: session.notifToken ?? null,
          raw: session.raw,
        })
        .select("id")
        .single<{ id: string }>();
      if (insertError) throw insertError;
      paymentId = inserted.id;
    }

    let status = order.status;
    if (provider.autoConfirm) {
      const { data, error } = await admin.rpc("confirm_payment", {
        p_order_id: order.id,
        p_amount: amount,
        p_provider: provider.name,
        p_provider_ref: session.sessionId,
      });
      if (error) throw error;
      status = String(data);
    }

    return json({ payment_id: paymentId, provider: provider.name, status, checkout_url: session.checkoutUrl, ...extra });
  } catch (e) {
    if (e instanceof PaymentUnavailableError) {
      console.error("payment-init: aucun prestataire", e.message);
      return errorResponse("Le paiement en ligne n’est pas disponible pour l’instant. Réessayez plus tard.", 503, "payment_unavailable");
    }
    console.error("payment-init", e);
    return errorResponse("Le paiement n’a pas pu être initialisé. Réessayez dans un instant.", 502, "payment_init_failed");
  }
});
