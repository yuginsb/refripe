// Abstraction des prestataires de paiement mobile money (séquestre ReFripe).
//
// Production : toujours un vrai prestataire, dans cet ordre : Jèko (agrégateur ivoirien : Wave, Orange Money…),
//   puis SasPay, puis Wave ou Orange Money en direct, selon les clés configurées. Si le premier refuse
//   d'ouvrir la session (clés refusées, API coupée), payment-init essaie le suivant. Aucun prestataire
//   configuré : le paiement échoue (PaymentUnavailableError), jamais de confirmation sans argent.
// PAYMENT_MODE=sandbox : réservé aux tests locaux (SandboxProvider confirme sans argent). Le déploiement
//   ne le pose jamais.
//
// Aucune clé n'est en dur : tout vient des variables d'environnement
// (`supabase secrets set ...`, voir docs/BACKEND.md).

import { hmacSha256Hex, optionalEnv, requireEnv, timingSafeEqual, verifyTimestampedSignature } from "./http.ts";

export type PaymentMethod = "wave" | "orange_money" | "mtn" | "moov" | "djamo" | "mobile_money";
export type ProviderName = "sandbox" | "wave" | "orange_money" | "jeko" | "saspay";

export interface CreateSessionInput {
  orderId: string;
  amount: number;          // FCFA (XOF n'a pas de sous-unité)
  currency: "XOF";
  method: PaymentMethod;
  description: string;
  successUrl: string;      // deep link de retour dans l'app
  errorUrl: string;
  webSuccessUrl: string;   // même retour en HTTPS (site), pour les prestataires qui l'exigent (Jèko)
  webErrorUrl: string;
  orderRef: string;        // identifiant court de la commande (orders.ref)
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  webhookUrl: string;      // URL publique de payment-webhook?provider=...
}

export interface PaymentSession {
  sessionId: string;
  checkoutUrl: string | null;   // à ouvrir côté app (Wave / Orange Money), null en sandbox
  notifToken?: string | null;   // Orange Money : jeton renvoyé dans la notification
  raw: unknown;
}

export type RemoteStatus = "pending" | "success" | "error";

export interface WebhookEvent {
  eventId: string;              // identifiant unique (idempotence)
  orderId: string | null;       // null si le prestataire ne le renvoie pas (OM : résolu via notif_token)
  sessionId: string | null;
  notifToken?: string | null;
  outcome: "succeeded" | "failed" | "ignored";
  amount: number | null;
  providerRef: string | null;   // identifiant de transaction côté prestataire
  reference?: string | null;    // Jèko : notre référence de demande (payments.raw->>reference)
  raw: unknown;
}

export interface PaymentProvider {
  readonly name: ProviderName;
  /** true : la session est confirmée immédiatement sans webhook (sandbox). */
  readonly autoConfirm: boolean;
  createSession(input: CreateSessionInput): Promise<PaymentSession>;
  /** Vérifie la signature puis traduit la notification. Lève une erreur si invalide. */
  parseWebhook(headers: Headers, rawBody: string): Promise<WebhookEvent>;
  /** Statut d'une session demandé au prestataire (contre-vérification, reprise). Facultatif. */
  checkStatus?(sessionId: string): Promise<RemoteStatus>;
  /** Le webhook ne désigne pas la session : revérifier toutes les sessions en attente (SasPay). */
  readonly reconcileOnWebhook?: boolean;
}

export class WebhookSignatureError extends Error {}

// ---------------------------------------------------------------------------
// Sandbox
// ---------------------------------------------------------------------------
export class SandboxProvider implements PaymentProvider {
  readonly name = "sandbox" as const;
  readonly autoConfirm: boolean;

  constructor() {
    // SANDBOX_AUTO_CONFIRM=false pour tester le webhook à la main (curl signé).
    this.autoConfirm = optionalEnv("SANDBOX_AUTO_CONFIRM", "true") !== "false";
  }

  createSession(input: CreateSessionInput): Promise<PaymentSession> {
    return Promise.resolve({
      sessionId: `sbx_${crypto.randomUUID()}`,
      checkoutUrl: null,
      raw: { sandbox: true, method: input.method, amount: input.amount },
    });
  }

  async parseWebhook(headers: Headers, rawBody: string): Promise<WebhookEvent> {
    const secret = requireEnv("SANDBOX_WEBHOOK_SECRET");
    const ok = await verifyTimestampedSignature(headers.get("x-refripe-signature"), rawBody, secret);
    if (!ok) throw new WebhookSignatureError("Signature sandbox invalide");
    const body = JSON.parse(rawBody) as {
      id: string; order_id: string; session_id?: string; status: string; amount: number;
    };
    return {
      eventId: body.id,
      orderId: body.order_id,
      sessionId: body.session_id ?? null,
      outcome: body.status === "succeeded" ? "succeeded" : body.status === "failed" ? "failed" : "ignored",
      amount: Number(body.amount),
      providerRef: body.id,
      raw: body,
    };
  }
}

// ---------------------------------------------------------------------------
// Wave — API Checkout (https://docs.wave.com/checkout)
// Variables : WAVE_API_KEY, WAVE_WEBHOOK_SECRET, (option) WAVE_AGGREGATED_MERCHANT_ID
// ---------------------------------------------------------------------------
export class WaveProvider implements PaymentProvider {
  readonly name = "wave" as const;
  readonly autoConfirm = false;
  private readonly baseUrl = optionalEnv("WAVE_API_BASE", "https://api.wave.com");

  async createSession(input: CreateSessionInput): Promise<PaymentSession> {
    // TODO(Wave) : valider avec le contrat marchand — champs obligatoires, plafond
    // par transaction, signature des requêtes API si activée sur la clé
    // (en-tête Wave-Signature côté requête), et usage de aggregated_merchant_id.
    const body: Record<string, unknown> = {
      amount: String(input.amount),
      currency: input.currency,
      client_reference: input.orderId,
      success_url: input.successUrl,
      error_url: input.errorUrl,
    };
    const aggregated = optionalEnv("WAVE_AGGREGATED_MERCHANT_ID");
    if (aggregated) body.aggregated_merchant_id = aggregated;

    const res = await fetch(`${this.baseUrl}/v1/checkout/sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("WAVE_API_KEY")}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `refripe-${input.orderId}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Wave checkout ${res.status}: ${JSON.stringify(data)}`);
    }
    return {
      sessionId: String(data.id),
      checkoutUrl: data.wave_launch_url ?? null,
      raw: data,
    };
  }

  async parseWebhook(headers: Headers, rawBody: string): Promise<WebhookEvent> {
    // Wave signe les webhooks : `Wave-Signature: t=<timestamp>,v1=<hmac>` avec
    // HMAC-SHA256(WAVE_WEBHOOK_SECRET, timestamp + corps brut).
    // TODO(Wave) : confirmer le schéma exact des événements sur le compte marchand.
    const ok = await verifyTimestampedSignature(
      headers.get("wave-signature"), rawBody, requireEnv("WAVE_WEBHOOK_SECRET"),
    );
    if (!ok) throw new WebhookSignatureError("Signature Wave invalide");

    const evt = JSON.parse(rawBody) as {
      id: string;
      type: string;
      data?: {
        id?: string; client_reference?: string; amount?: string;
        payment_status?: string; checkout_status?: string; transaction_id?: string;
      };
    };
    const d = evt.data ?? {};
    let outcome: WebhookEvent["outcome"] = "ignored";
    if (evt.type === "checkout.session.completed" && d.payment_status === "succeeded") outcome = "succeeded";
    else if (evt.type === "checkout.session.payment_failed" ||
             (evt.type === "checkout.session.completed" && d.payment_status === "cancelled")) outcome = "failed";

    return {
      eventId: evt.id,
      orderId: d.client_reference ?? null,
      sessionId: d.id ?? null,
      outcome,
      amount: d.amount != null ? Number(d.amount) : null,
      providerRef: d.transaction_id ?? d.id ?? null,
      raw: evt,
    };
  }
}

// ---------------------------------------------------------------------------
// Orange Money — Web Payment (API Orange Developer « Orange Money Web Pay »)
// Variables : OM_CLIENT_ID, OM_CLIENT_SECRET, OM_MERCHANT_KEY, OM_COUNTRY (ci par défaut)
// ---------------------------------------------------------------------------
export class OrangeMoneyProvider implements PaymentProvider {
  readonly name = "orange_money" as const;
  readonly autoConfirm = false;
  private readonly baseUrl = optionalEnv("OM_API_BASE", "https://api.orange.com");

  private async accessToken(): Promise<string> {
    const basic = btoa(`${requireEnv("OM_CLIENT_ID")}:${requireEnv("OM_CLIENT_SECRET")}`);
    const res = await fetch(`${this.baseUrl}/oauth/v3/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: "grant_type=client_credentials",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) throw new Error(`Orange OAuth ${res.status}`);
    return data.access_token as string;
  }

  async createSession(input: CreateSessionInput): Promise<PaymentSession> {
    // TODO(Orange Money) : l'API Web Pay est ouverte pays par pays (« ci » pour la
    // Côte d'Ivoire). Le Sénégal passe par l'API Sonatel / Orange Money SN, à
    // brancher dans une implémentation dédiée (ou via un agrégateur).
    // En environnement de test Orange, la devise est « OUV » au lieu de « XOF ».
    const country = optionalEnv("OM_COUNTRY", "ci");
    const currency = optionalEnv("OM_CURRENCY", input.currency);
    const token = await this.accessToken();
    const res = await fetch(`${this.baseUrl}/orange-money-webpay/${country}/v1/webpayment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        merchant_key: requireEnv("OM_MERCHANT_KEY"),
        currency,
        order_id: input.orderId,
        amount: input.amount,
        return_url: input.successUrl,
        cancel_url: input.errorUrl,
        notif_url: input.webhookUrl,
        lang: "fr",
        reference: "ReFripe",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Orange Money webpayment ${res.status}: ${JSON.stringify(data)}`);
    return {
      sessionId: String(data.pay_token),
      checkoutUrl: data.payment_url ?? null,
      notifToken: data.notif_token ?? null,
      raw: data,
    };
  }

  parseWebhook(_headers: Headers, rawBody: string): Promise<WebhookEvent> {
    // Orange Money n'envoie pas de HMAC : la notification contient le notif_token
    // reçu à la création de la session. La vérification (comparaison en temps
    // constant avec payments.notif_token) est faite par payment-webhook.
    // TODO(Orange Money) : restreindre en plus l'appel aux IP Orange si possible.
    const body = JSON.parse(rawBody) as { status?: string; notif_token?: string; txnid?: string };
    if (!body.notif_token) throw new WebhookSignatureError("notif_token manquant");
    const status = (body.status ?? "").toUpperCase();
    return Promise.resolve({
      eventId: `${body.notif_token}:${status}`,
      orderId: null,
      sessionId: null,
      notifToken: body.notif_token,
      outcome: status === "SUCCESS" ? "succeeded" : status === "FAILED" || status === "EXPIRED" ? "failed" : "ignored",
      amount: null,
      providerRef: body.txnid ?? null,
      raw: body,
    });
  }
}


// ---------------------------------------------------------------------------
// Jèko — Partner API, Jèko Checkout (https://developer.jeko.africa/docs/payments/checkout)
// Variables : JEKO_API_KEY, JEKO_API_KEY_ID, JEKO_STORE_ID, JEKO_WEBHOOK_SECRET, (option) JEKO_API_BASE
// Webhook à déclarer dans le Dashboard Jèko (Paramètres > API & Webhooks) :
//   https://<projet>.supabase.co/functions/v1/payment-webhook?provider=jeko
// Pas de bac à sable chez Jèko : tester avec un petit montant réel.
// ---------------------------------------------------------------------------
// Réseau choisi par l'acheteur dans ReFripe, transmis à Jèko (qui l'exige pour ouvrir la demande).
const JEKO_METHOD: Record<Exclude<PaymentMethod, "mobile_money">, string> = { wave: "wave", orange_money: "orange", mtn: "mtn", moov: "moov", djamo: "djamo" };

export class JekoProvider implements PaymentProvider {
  readonly name = "jeko" as const;
  readonly autoConfirm = false;
  private readonly baseUrl = optionalEnv("JEKO_API_BASE", "https://api.jeko.africa").replace(/\/$/, "");

  private headers(): HeadersInit {
    return {
      "X-API-KEY": requireEnv("JEKO_API_KEY"),
      "X-API-KEY-ID": requireEnv("JEKO_API_KEY_ID"),
      "Content-Type": "application/json",
      Accept: "application/json",
    };
  }

  async createSession(input: CreateSessionInput): Promise<PaymentSession> {
    // Jèko refuse deux demandes avec la même référence (5 à 100 caractères) :
    // une référence par tentative, « RF-<COMMANDE>-<4 caractères> ».
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase();
    const reference = `RF-${input.orderRef.toUpperCase()}-${suffix}`;
    const res = await fetch(`${this.baseUrl}/partner_api/payment_requests`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        storeId: requireEnv("JEKO_STORE_ID"),
        amountCents: Math.round(input.amount) * 100,
        currency: input.currency,
        reference,
        paymentDetails: {
          type: "redirect",
          data: {
            paymentMethod: JEKO_METHOD[input.method as Exclude<PaymentMethod, "mobile_money">] ?? "wave",
            successUrl: input.webSuccessUrl,
            errorUrl: input.webErrorUrl,
          },
        },
      }),
    });
    const data = await res.json().catch(() => ({})) as { id?: string; redirectUrl?: string; status?: string; errorReason?: unknown };
    if (!res.ok || !data.id || !data.redirectUrl) {
      throw new Error(`Jèko payment_requests ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
    }
    return { sessionId: String(data.id), checkoutUrl: data.redirectUrl, raw: { ...data, reference } };
  }

  async checkStatus(sessionId: string): Promise<RemoteStatus> {
    const res = await fetch(`${this.baseUrl}/partner_api/payment_requests/${encodeURIComponent(sessionId)}`, {
      headers: this.headers(),
    });
    const data = await res.json().catch(() => ({})) as { status?: string };
    if (!res.ok) throw new Error(`Jèko payment_requests/${sessionId} ${res.status}`);
    return data.status === "success" ? "success" : data.status === "error" ? "error" : "pending";
  }

  async parseWebhook(headers: Headers, rawBody: string): Promise<WebhookEvent> {
    // Jeko-Signature = HMAC-SHA256(JEKO_WEBHOOK_SECRET, corps brut), en hexadécimal.
    const given = (headers.get("jeko-signature") ?? "").trim().toLowerCase();
    const expected = await hmacSha256Hex(requireEnv("JEKO_WEBHOOK_SECRET"), rawBody);
    if (!given || !timingSafeEqual(given, expected)) throw new WebhookSignatureError("Signature Jèko invalide");

    const kind = headers.get("jeko-event") ?? "";
    const body = JSON.parse(rawBody) as {
      id?: string; status?: string; transactionType?: string;
      transactionDetails?: { id?: string; reference?: string; paymentLinkId?: string };
    };
    const d = body.transactionDetails ?? {};
    // Seul TRANSACTION_COMPLETED d'un paiement nous concerne. Un paiement échoué n'envoie rien :
    // la commande est libérée par l'annulation automatique des commandes impayées.
    let outcome: WebhookEvent["outcome"] = "ignored";
    if (kind === "TRANSACTION_COMPLETED" && (body.transactionType ?? "payment") === "payment") {
      if (body.status === "success") outcome = "succeeded";
      else if (body.status === "error") outcome = "failed";
    }
    return {
      eventId: `${kind}:${body.id ?? d.id ?? crypto.randomUUID()}:${body.status ?? ""}`,
      orderId: null,
      sessionId: d.id ?? null,
      reference: d.reference ?? null,
      outcome,
      amount: null, // montant de la session enregistrée, après contre-vérification
      providerRef: body.id ?? null,
      raw: body,
    };
  }
}

// ---------------------------------------------------------------------------
// SasPay — page de paiement hébergée (https://docs.saspay.me, spécification OpenAPI)
// Variables : SASPAY_SECRET_KEY (sk_test_… ou sk_live_…), SASPAY_WEBHOOK_SECRET.
// L'adresse suit la clé : sk_test_ → sandbox-api.saspay.me (aucune transaction réelle),
// sk_live_ → api.saspay.me. Attention : api.saspay.me débite pour de vrai, même avec une clé de test.
// Webhook à créer dans le tableau de bord (Développeur > Webhooks) :
//   https://<projet>.supabase.co/functions/v1/payment-webhook?provider=saspay
// ---------------------------------------------------------------------------
export class SasPayProvider implements PaymentProvider {
  readonly name = "saspay" as const;
  readonly autoConfirm = false;
  /** Le webhook SasPay ne donne pas la session : il déclenche une revérification des sessions en attente. */
  readonly reconcileOnWebhook = true;

  private key(): string { return requireEnv("SASPAY_SECRET_KEY").trim(); }
  private base(): string {
    return this.key().startsWith("sk_live_") ? "https://api.saspay.me/api/v1" : "https://sandbox-api.saspay.me/api/v1";
  }
  private headers(): HeadersInit {
    return { Authorization: `Bearer ${this.key()}`, "Content-Type": "application/json", Accept: "application/json" };
  }

  async createSession(input: CreateSessionInput): Promise<PaymentSession> {
    const res = await fetch(`${this.base()}/checkout-sessions/`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        amount: `${Math.round(input.amount)}.00`,
        currency: input.currency,
        country: "CI",
        description: input.description,
        customer_email: input.customerEmail || "acheteur@refripe.app",
        customer_name: input.customerName || "Acheteur ReFripe",
        ...(input.customerPhone ? { customer_phone: input.customerPhone } : {}),
        return_url: input.webSuccessUrl,
        // Frais SasPay retirés du solde de ReFripe : l'acheteur paie exactement le total affiché.
        // Pris en compte seulement si « ALLOW_CLIENT_OVERRIDE » est activé chez SasPay ; sinon, c'est le
        // mode réglé dans le tableau de bord qui s'applique (à mettre sur DEDUCTED).
        fee_charge_mode: "DEDUCTED",
        metadata: { order_id: input.orderId, order_ref: input.orderRef },
      }),
    });
    const body = await res.json().catch(() => ({})) as { data?: Record<string, unknown> } & Record<string, unknown>;
    const d = (body.data ?? body) as { id?: string; checkout_url?: string };
    if (!res.ok || !d.id || !d.checkout_url) {
      throw new Error(`SasPay checkout-sessions ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
    }
    return { sessionId: String(d.id), checkoutUrl: d.checkout_url, raw: d };
  }

  async checkStatus(sessionId: string): Promise<RemoteStatus> {
    // Revérifié côté opérateur par SasPay à chaque appel.
    const res = await fetch(`${this.base()}/checkout-sessions/${encodeURIComponent(sessionId)}/status/`, { headers: this.headers() });
    const body = await res.json().catch(() => ({})) as { data?: Record<string, unknown> } & Record<string, unknown>;
    if (!res.ok) throw new Error(`SasPay checkout-sessions/${sessionId}/status ${res.status}`);
    const d = (body.data ?? body) as { status?: string; transaction_status?: string };
    if (d.status === "PAID" && (d.transaction_status ?? "SUCCESS") === "SUCCESS") return "success";
    if (d.status === "EXPIRED" || d.status === "CANCELLED") return "error";
    return "pending";
  }

  async parseWebhook(headers: Headers, rawBody: string): Promise<WebhookEvent> {
    // X-Webhook-Signature = HMAC-SHA256(secret, `${X-Webhook-Timestamp}.${corps brut}`) en hexadécimal ;
    // horodatage à moins de 5 minutes.
    const ts = headers.get("x-webhook-timestamp") ?? "";
    const given = (headers.get("x-webhook-signature") ?? "").trim().toLowerCase();
    const now = Math.floor(Date.now() / 1000);
    if (!/^\d+$/.test(ts) || Math.abs(now - Number(ts)) > 300) throw new WebhookSignatureError("Horodatage SasPay invalide");
    const expected = await hmacSha256Hex(requireEnv("SASPAY_WEBHOOK_SECRET"), `${ts}.${rawBody}`);
    if (!given || !timingSafeEqual(given, expected)) throw new WebhookSignatureError("Signature SasPay invalide");
    const body = JSON.parse(rawBody) as { event?: string; data?: { id?: string; status?: string; metadata?: { order_id?: string } } };
    const kind = body.event ?? headers.get("x-webhook-event") ?? "";
    const d = body.data ?? {};
    return {
      eventId: `${kind}:${d.id ?? crypto.randomUUID()}:${d.status ?? ""}`,
      orderId: d.metadata?.order_id ?? null,
      sessionId: null,
      outcome: "ignored", // la décision vient de la revérification des sessions (voir payment-webhook)
      amount: null,
      providerRef: d.id ?? null,
      raw: body,
    };
  }
}

// ---------------------------------------------------------------------------

export class PaymentUnavailableError extends Error {}

export function paymentMode(): "sandbox" | "live" {
  return optionalEnv("PAYMENT_MODE") === "sandbox" ? "sandbox" : "live";
}

/**
 * Prestataires configurés pour ce moyen, par ordre de préférence : Jèko d'abord, SasPay en secours,
 * puis Wave / Orange Money en direct. Liste vide : PaymentUnavailableError.
 */
export function providersForMethod(method: PaymentMethod): PaymentProvider[] {
  if (paymentMode() === "sandbox") return [new SandboxProvider()];
  const list: PaymentProvider[] = [];
  // Jèko a besoin du réseau : « mobile_money » (pas de choix dans ReFripe) passe directement à SasPay.
  if (method !== "mobile_money" && optionalEnv("JEKO_API_KEY") && optionalEnv("JEKO_API_KEY_ID") && optionalEnv("JEKO_STORE_ID")) list.push(new JekoProvider());
  if (optionalEnv("SASPAY_SECRET_KEY")) list.push(new SasPayProvider());
  if (method === "wave" && optionalEnv("WAVE_API_KEY")) list.push(new WaveProvider());
  if (method === "orange_money" && optionalEnv("OM_CLIENT_ID")) list.push(new OrangeMoneyProvider());
  if (!list.length) throw new PaymentUnavailableError(`Aucun prestataire de paiement configuré pour ${method}`);
  return list;
}

/** Prestataire désigné par le paramètre `?provider=` du webhook. */
export function providerByName(name: string | null): PaymentProvider | null {
  switch (name) {
    case "sandbox": return new SandboxProvider();
    case "wave": return new WaveProvider();
    case "orange_money": return new OrangeMoneyProvider();
    case "jeko": return new JekoProvider();
    case "saspay": return new SasPayProvider();
    default: return null;
  }
}

/** Signe un corps de webhook sandbox (utile pour les tests). */
export async function signSandboxPayload(rawBody: string, secret: string): Promise<string> {
  const t = Math.floor(Date.now() / 1000).toString();
  return `t=${t},v1=${await hmacSha256Hex(secret, `${t}${rawBody}`)}`;
}

export { timingSafeEqual };
