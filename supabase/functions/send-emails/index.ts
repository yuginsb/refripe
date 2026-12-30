// send-emails — envoie les e-mails en attente (private.email_outbox) par l'API Brevo.
//
// Appelée par la base juste après chaque dépôt (pg_net) et toutes les 5 minutes (reprise).
// verify_jwt = false : l'appel ne transporte aucune donnée et ne fait qu'envoyer ce qui attend déjà
// dans la file (chaque message une seule fois) ; il n'y a rien à protéger de plus.
// Variables : BREVO_API_KEY (sans elle, les messages restent en file), APP_WEB_URL,
// (option) MAIL_FROM (« nepasrepondre@refripe.ci »), MAIL_REPLY_TO (« support@refripe.ci »).

import { json, optionalEnv } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

type Row = { id: string; kind: string; to_email: string; payload: Record<string, unknown> };
type Mail = { subject: string; html: string; text: string };

const WEB = optionalEnv("APP_WEB_URL", "https://refripe.ci").replace(/\/$/, "");
const FROM = optionalEnv("MAIL_FROM", "nepasrepondre@refripe.ci");
const REPLY_TO = optionalEnv("MAIL_REPLY_TO", "support@refripe.ci");

const PAYMENT_LABEL: Record<string, string> = {
  wave: "Wave", orange_money: "Orange Money", mtn: "MTN MoMo", moov: "Moov Money", djamo: "Djamo", mobile_money: "Mobile Money",
};
const DELIVERY_LABEL: Record<string, string> = { main_propre: "Main propre", yango: "Livraison à domicile", relais: "Point relais" };
const DISPUTE_LABEL: Record<string, string> = {
  not_received: "Article jamais reçu", not_as_described: "Différent de l'annonce", damaged: "Article abîmé", other: "Autre",
};

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const fcfa = (n: unknown) => `${Math.round(Number(n) || 0).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA`;
const date = (v: unknown) => {
  const d = v ? new Date(String(v)) : new Date();
  return d.toLocaleString("fr-FR", { timeZone: "Africa/Abidjan", day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** Tableau de lignes « libellé : valeur » (le total en gras). */
function lines(rows: [string, string, boolean?][]) {
  const html = rows.map(([k, v, strong]) =>
    `<tr><td style="padding:6px 0;color:#5b6159">${esc(k)}</td><td style="padding:6px 0;text-align:right;${strong ? "font-weight:600;color:#1d211c" : "color:#1d211c"}">${esc(v)}</td></tr>`).join("");
  const text = rows.map(([k, v]) => `${k} : ${v}`).join("\n");
  return { html: `<table role="presentation" width="100%" style="border-collapse:collapse;font-size:15px">${html}</table>`, text };
}

function layout(title: string, intro: string, body: { html: string; text: string }, cta?: { label: string; path: string }, foot = ""): Mail {
  const link = cta ? `${WEB}${cta.path}` : "";
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f3ee;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" style="background:#f4f3ee;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td style="font-size:22px;font-weight:700;color:#1d211c;padding-bottom:4px"><span style="color:#7fa384">Re</span>Fripe</td></tr>
<tr><td style="font-size:19px;font-weight:600;color:#1d211c;padding:18px 0 6px">${esc(title)}</td></tr>
<tr><td style="font-size:15px;color:#5b6159;padding-bottom:14px;line-height:1.5">${esc(intro)}</td></tr>
<tr><td>${body.html}</td></tr>
${cta ? `<tr><td style="padding-top:22px"><a href="${esc(link)}" style="display:inline-block;background:#2f4a35;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:15px">${esc(cta.label)}</a></td></tr>` : ""}
<tr><td style="font-size:12px;color:#8a8f88;padding-top:26px;line-height:1.5">${esc(foot)}${foot ? "<br>" : ""}Une question ? Répondez à cet e-mail ou écrivez à ${esc(REPLY_TO)}.<br>ReFripe, refripe.ci</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${title}\n\n${intro}\n\n${body.text}${cta ? `\n\n${cta.label} : ${link}` : ""}\n\n${foot ? foot + "\n" : ""}Une question ? Répondez à cet e-mail ou écrivez à ${REPLY_TO}.\nReFripe, refripe.ci`;
  return { subject: title, html, text };
}

function render(r: Row): Mail | null {
  const p = r.payload as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const pay = PAYMENT_LABEL[String(p.payment)] ?? "Mobile Money";
  switch (r.kind) {
    case "receipt_payment": {
      const rows: [string, string, boolean?][] = [
        ["Commande", p.order_ref], ["Article", p.title], ["Prix de l'article", fcfa(p.item_price)],
        ["Livraison", p.delivery_pay_on_arrival ? "À régler au coursier" : Number(p.delivery_fee) > 0 ? fcfa(p.delivery_fee) : (DELIVERY_LABEL[p.delivery] ?? "Gratuite")],
        ["Frais de protection", p.buyer_fee_waived ? "Offerts" : fcfa(p.buyer_fee)],
        ["Total payé", fcfa(p.total), true], ["Payé avec", pay], ["Date", date(p.paid_at)],
      ];
      return layout(`Reçu de paiement ${p.order_ref}`,
        `Merci ${p.buyer ?? ""} ! Votre paiement est bien reçu. ReFripe le garde et ne paie le vendeur qu'après votre confirmation de réception.`,
        lines(rows), { label: "Suivre ma commande", path: p.order_path },
        "Ce reçu confirme votre paiement sur ReFripe. Il ne vaut pas facture.");
    }
    case "receipt_payout": {
      const rows: [string, string, boolean?][] = [
        ["Commande", p.order_ref], ["Article", p.title], ["Prix de vente", fcfa(p.item_price)],
        ...(Number(p.delivery_fee) > 0 && !p.delivery_pay_on_arrival ? [["Livraison payée par l'acheteur", fcfa(p.delivery_fee)] as [string, string]] : []),
        ["Commission ReFripe", p.commission_waived ? "Offerte" : `- ${fcfa(p.commission_amount)}`],
        ["Montant versé", fcfa(p.amount), true],
        ...(p.phone_end ? [["Envoyé au numéro", `se terminant par ${p.phone_end}`] as [string, string]] : []),
        ...(p.transfer_reference ? [["Référence du transfert", String(p.transfer_reference)] as [string, string]] : []),
        ["Date", date(p.sent_at)],
      ];
      return layout(`Vente payée : ${fcfa(p.amount)} envoyés sur votre Mobile Money`,
        `Bonne nouvelle ${p.seller ?? ""} : votre vente de « ${p.title} » est terminée. ReFripe vient de vous envoyer ${fcfa(p.amount)} sur votre numéro Mobile Money.`,
        lines(rows), { label: "Voir la vente", path: p.order_path }, "Ce relevé récapitule votre vente sur ReFripe. Il ne vaut pas facture.");
    }
    case "receipt_refund": {
      const rows: [string, string, boolean?][] = [
        ["Commande", p.order_ref], ["Article", p.title], ["Montant remboursé", fcfa(p.amount), true],
        ...(p.phone_end ? [["Envoyé au numéro", `se terminant par ${p.phone_end}`] as [string, string]] : []),
        ...(p.transfer_reference ? [["Référence du transfert", String(p.transfer_reference)] as [string, string]] : []),
        ["Date", date(p.sent_at)],
      ];
      return layout(`Remboursement reçu : ${fcfa(p.amount)} envoyés sur votre Mobile Money`,
        `ReFripe vient de vous rembourser ${fcfa(p.amount)} pour « ${p.title} », sur votre numéro Mobile Money.`,
        lines(rows), { label: "Voir la commande", path: p.order_path });
    }
    case "refund_pending": {
      // Dès que le remboursement est décidé (annulation après paiement, litige, retour), avant l'envoi de l'argent.
      const rows: [string, string, boolean?][] = [
        ["Commande", p.order_ref], ["Article", p.title], ["Montant à rembourser", fcfa(p.amount), true],
        ...(p.phone_end ? [["Sur le numéro", `se terminant par ${p.phone_end}`] as [string, string]] : []),
      ];
      return layout(`Vous allez être remboursé : ${fcfa(p.amount)}`,
        `Votre commande de « ${p.title} » ne pourra pas aboutir. ReFripe va vous rembourser la totalité de ce que vous avez payé sur votre numéro Mobile Money, en général sous 48 heures. Vous recevrez un e-mail dès que l'argent sera envoyé.`,
        lines(rows), { label: "Voir la commande", path: p.order_path });
    }
    case "signup_reminder":
      // Relance des comptes restés sans profil (bug de la page « Ton profil » corrigé le 28/12/2026). Au vouvoiement.
      return layout("Terminez votre inscription sur ReFripe",
        "Vous avez commencé à créer votre compte ReFripe, mais l'inscription n'a pas pu aller jusqu'au bout à cause d'un souci de notre côté. C'est corrigé, et nous sommes désolés pour la gêne !",
        { html: `<p style="font-size:15px;color:#1d211c;line-height:1.5;margin:0">Pour terminer, reconnectez-vous sur refripe.ci avec le même compte (Google ou e-mail) : il ne reste qu'à indiquer votre prénom, votre numéro et votre ville.</p>`,
          text: "Pour terminer, reconnectez-vous sur refripe.ci avec le même compte (Google ou e-mail) : il ne reste qu'à indiquer votre prénom, votre numéro et votre ville." },
        { label: "Terminer mon inscription", path: "/connexion" },
        "L'équipe ReFripe");
    case "admin_alert": {
      const a = String(p.alert);
      const t: Record<string, [string, string]> = {
        payout_due: [`Versement à faire : ${fcfa(p.amount)} pour ${p.member ?? "un vendeur"}`, "Une vente est terminée : le vendeur attend son argent."],
        refund_due: [`Remboursement à faire : ${fcfa(p.amount)} pour ${p.member ?? "un acheteur"}`, "Une commande est remboursée : l'acheteur attend son argent."],
        dispute: [`Litige ouvert sur ${p.order_ref}`, "Un acheteur signale un problème. Le versement est suspendu en attendant ta décision."],
        report: ["Nouveau signalement", "Un membre a signalé une annonce ou un profil."],
        test: ["E-mail de test ReFripe", "Si tu lis ce message, les reçus et les alertes de l'équipe fonctionnent."],
        review: ["Annonce à vérifier", "Une annonce attend ta validation avant d'être visible sur ReFripe."],
        photo: ["Photo à vérifier", "L'analyse automatique a signalé une photo : l'annonce attend ta vérification."],
      };
      const [title, intro] = t[a] ?? ["Action à faire sur ReFripe", ""];
      const rows: [string, string, boolean?][] = [];
      if (p.order_ref) rows.push(["Commande", p.order_ref]);
      if (p.title) rows.push(["Article", p.title]);
      if (p.member) rows.push(["Membre", p.member]);
      if (p.amount) rows.push(["Montant", fcfa(p.amount), true]);
      if (p.reason) rows.push(["Motif", DISPUTE_LABEL[p.reason] ?? String(p.reason)]);
      if (p.details) rows.push(["Détails", String(p.details)]);
      if (Array.isArray(p.labels) && p.labels.length) rows.push(["Détecté", p.labels.join(", ")]);
      return layout(title, intro, lines(rows), { label: "Ouvrir dans l'admin", path: p.path ?? "/admin" });
    }
    default:
      return null;
  }
}

async function sendBrevo(key: string, to: string, m: Mail): Promise<string | null> {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "ReFripe", email: FROM }, replyTo: { email: REPLY_TO, name: "ReFripe" },
      to: [{ email: to }], subject: m.subject, htmlContent: m.html, textContent: m.text,
    }),
  });
  if (res.ok) return null;
  return `Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`;
}

Deno.serve(async (_req: Request): Promise<Response> => {
  const key = optionalEnv("BREVO_API_KEY");
  if (!key) return json({ sent: 0, skipped: "BREVO_API_KEY absente : les messages restent en file" });
  const admin = adminClient();
  const { data, error } = await admin.rpc("email_outbox_claim", { p_limit: 20 });
  if (error) { console.error("send-emails: claim", error.message); return json({ error: "claim" }, 500); }
  let sent = 0, failed = 0;
  for (const r of (data ?? []) as Row[]) {
    let err: string | null;
    try {
      const m = render(r);
      err = m ? await sendBrevo(key, r.to_email, m) : `type inconnu : ${r.kind}`;
    } catch (e) {
      err = String(e).slice(0, 300);
    }
    if (err) { failed++; console.warn("send-emails: échec", r.kind, err); } else sent++;
    await admin.rpc("email_outbox_result", { p_id: r.id, p_error: err });
  }
  return json({ sent, failed });
});
