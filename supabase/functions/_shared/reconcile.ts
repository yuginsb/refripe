// Revérifie auprès du prestataire les sessions de paiement en attente et confirme celles qui sont payées.
// Utilisé quand la notification du prestataire ne désigne pas la session (SasPay).
import type { PaymentProvider } from "./payments.ts";
import type { adminClient } from "./supabase.ts";

type Admin = ReturnType<typeof adminClient>;

export async function reconcilePending(admin: Admin, provider: PaymentProvider, limit = 25) {
  if (!provider.checkStatus) return { checked: 0, confirmed: 0, failed: 0 };
  const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await admin.from("payments")
    .select("id, order_id, amount, session_id")
    .eq("provider", provider.name).eq("state", "pending").not("session_id", "is", null)
    .gte("created_at", since).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  let confirmed = 0;
  let failed = 0;
  for (const p of (data ?? []) as { id: string; order_id: string; amount: number; session_id: string }[]) {
    const remote = await provider.checkStatus(p.session_id).catch((e) => {
      console.warn("reconcile: statut indisponible", provider.name, String(e));
      return "pending" as const;
    });
    if (remote === "success") {
      const { error: e } = await admin.rpc("confirm_payment", {
        p_order_id: p.order_id, p_amount: p.amount, p_provider: provider.name, p_provider_ref: p.session_id,
      });
      if (e) console.error("reconcile: confirm_payment", p.order_id, e.message);
      else confirmed++;
    } else if (remote === "error") {
      await admin.from("payments").update({ state: "failed" }).eq("id", p.id);
      failed++;
    }
  }
  return { checked: data?.length ?? 0, confirmed, failed };
}
