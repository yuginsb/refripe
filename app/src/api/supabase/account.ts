import { RepoError, type AccountRepo } from '../repository';
import type { Preferences, Profile, ReferralInfo, ThemeVotes } from '../types';
import { supabase } from '@/lib/supabase';
import { BUCKETS, PROFILE_COLUMNS, mapProfile, rpc, throwIf, uid, uploadImage } from './shared';

async function loadThemeVotes(): Promise<ThemeVotes> {
  const me = await uid();
  const [{ data, error }, res] = await Promise.all([
    supabase().from('theme_votes').select('theme,comment').eq('user_id', me).maybeSingle(),
    rpc<{ total: number; counts: Record<string, number> }>('theme_vote_results'),
  ]);
  throwIf(error);
  const counts = Object.fromEntries(Object.entries(res?.counts ?? {}).map(([k, n]) => [k, Number(n) || 0]));
  return { mine: (data?.theme as string) ?? null, comment: (data?.comment as string) ?? '', total: Number(res?.total ?? 0), counts };
}

type Row = Record<string, unknown>;

function mapReferral(r: Row): ReferralInfo {
  return {
    code: (r.code as string) ?? '',
    enabled: r.enabled !== false,
    referredBy: (r.referred_by as string) ?? null,
    canApplyCode: !!r.can_apply_code,
    invited: Number(r.invited ?? 0),
    qualified: Number(r.qualified ?? 0),
    rewardedLast30Days: Number(r.rewarded_last_30_days ?? 0),
    monthlyCap: Number(r.monthly_cap ?? 0),
    sellerSales: Number(r.seller_sales ?? 0),
    perkDays: Number(r.perk_days ?? 0),
    minOrder: Number(r.min_order ?? 0),
    perks: ((r.perks as Row[]) ?? []).map((p) => ({
      kind: p.kind as ReferralInfo['perks'][number]['kind'], count: Number(p.count ?? 0), nextExpiry: p.next_expiry as string,
    })),
  };
}

export function supabaseAccount(): AccountRepo {
  return {
    async currentUserId() {
      const { data } = await supabase().auth.getSession();
      return data.session?.user.id ?? null;
    },
    async myProfile() {
      const me = await uid().catch(() => null);
      if (!me) return null;
      const { data, error } = await supabase().from('profiles').select(PROFILE_COLUMNS).eq('id', me).maybeSingle();
      throwIf(error);
      return data ? mapProfile(data) : null;
    },
    async completeSignup(input) {
      const data = await rpc<Record<string, unknown>>('complete_signup', {
        p_username: input.username, p_first_name: input.firstName, p_city: input.city,
        p_district: input.district, p_is_adult: input.isAdultConfirmed, p_country: input.country,
      }).catch((e: Error) => {
        if (/username|duplicate|unique/i.test(e.message)) throw new RepoError('Ce pseudo est déjà pris.', 'username_taken');
        throw e;
      });
      if (input.sex) {
        const { data: d2, error } = await supabase().from('profiles').update({ sex: input.sex }).eq('id', await uid()).select(PROFILE_COLUMNS).single();
        if (!error && d2) return mapProfile(d2 as Record<string, unknown>);
      }
      return mapProfile(data);
    },
    async updateProfile(patch) {
      const me = await uid();
      const row: Record<string, unknown> = {};
      if (patch.username !== undefined) row.username = patch.username;
      if (patch.firstName !== undefined) row.first_name = patch.firstName;
      if (patch.city !== undefined) row.city = patch.city;
      if (patch.country !== undefined) row.country = patch.country;
      if (patch.sex !== undefined) row.sex = patch.sex;
      if (patch.district !== undefined) row.district = patch.district;
      const { data, error } = await supabase().from('profiles').update(row).eq('id', me).select(PROFILE_COLUMNS).single();
      throwIf(error);
      return mapProfile(data as Record<string, unknown>);
    },
    async loadPreferences(): Promise<Preferences> {
      const me = await uid();
      const { data, error } = await supabase().from('preferences').select('categories,sizes,onboarding_completed').eq('user_id', me).maybeSingle();
      throwIf(error);
      return {
        categories: (data?.categories as Preferences['categories']) ?? [],
        sizes: (data?.sizes as Preferences['sizes']) ?? {},
        onboardingCompleted: !!data?.onboarding_completed,
      };
    },
    async savePreferences(p) {
      const me = await uid();
      const { error } = await supabase().from('preferences').upsert({
        user_id: me, categories: p.categories, sizes: p.sizes, onboarding_completed: p.onboardingCompleted,
      });
      throwIf(error);
    },
    async suggestUsernames(firstName, lastName, country) {
      return (await rpc<string[] | null>('suggest_usernames', { p_first_name: firstName, p_last_name: lastName, p_country: country })) ?? [];
    },
    async usernameAvailable(username) {
      return !!(await rpc<boolean>('username_available', { p_username: username }));
    },
    async setAvatar(localUri) {
      const me = await uid();
      // New file name each time so caches never show the old photo.
      const path = await uploadImage(BUCKETS.avatars, `${me}/avatar-${Date.now()}.jpg`, localUri);
      const url = supabase().storage.from(BUCKETS.avatars).getPublicUrl(path).data.publicUrl;
      const { data, error } = await supabase().from('profiles').update({ avatar_url: url }).eq('id', me).select(PROFILE_COLUMNS).single();
      throwIf(error);
      return mapProfile(data as Record<string, unknown>);
    },
    async removeAvatar() {
      const me = await uid();
      const { data, error } = await supabase().from('profiles').update({ avatar_url: null }).eq('id', me).select(PROFILE_COLUMNS).single();
      throwIf(error);
      return mapProfile(data as Record<string, unknown>);
    },
    async details() {
      const me = await uid();
      const { data, error } = await supabase().from('profile_details').select('last_name,birth_date,delivery_address').eq('user_id', me).maybeSingle();
      throwIf(error);
      return { lastName: (data?.last_name as string) ?? '', birthDate: (data?.birth_date as string) ?? null, deliveryAddress: (data?.delivery_address as string) ?? '' };
    },
    async saveDetails(d) {
      const me = await uid();
      const { error } = await supabase().from('profile_details')
        .upsert({ user_id: me, last_name: d.lastName.trim(), birth_date: d.birthDate, updated_at: new Date().toISOString() });
      throwIf(error);
    },
    async saveDeliveryAddress(address) {
      const me = await uid();
      const { error } = await supabase().from('profile_details')
        .upsert({ user_id: me, delivery_address: address.trim().slice(0, 300), updated_at: new Date().toISOString() });
      throwIf(error);
    },
    themeVotes: loadThemeVotes,
    async voteTheme(theme, comment) {
      const me = await uid();
      const { error } = await supabase().from('theme_votes')
        .upsert({ user_id: me, theme, comment: comment.trim().slice(0, 500), updated_at: new Date().toISOString() });
      throwIf(error);
      return loadThemeVotes();
    },
    async setPaymentPhone(phone) { await rpc('set_payment_phone', { p_phone: phone }); },
    async hasPaymentPhone() { return !!(await rpc<boolean>('has_payment_phone')); },
    async myReferral() { return mapReferral(await rpc<Row>('my_referral')); },
    async applyReferralCode(code) { return mapReferral(await rpc<Row>('apply_referral_code', { p_code: code })); },
    async quoteBuyerFee(sellerId, itemPrice) {
      const r = await rpc<Row>('quote_buyer_fee', { p_seller_id: sellerId, p_item_price: itemPrice });
      return { buyerFee: Number(r?.buyer_fee ?? 0), waived: !!r?.waived };
    },
    async blockedUserIds() {
      const me = await uid();
      const { data, error } = await supabase().from('blocks').select('blocked_id').eq('blocker_id', me);
      throwIf(error);
      return (data ?? []).map((r) => r.blocked_id as string);
    },
    async block(userId) {
      const me = await uid();
      const { error } = await supabase().from('blocks').upsert({ blocker_id: me, blocked_id: userId });
      throwIf(error);
    },
    async unblock(userId) {
      const me = await uid();
      const { error } = await supabase().from('blocks').delete().eq('blocker_id', me).eq('blocked_id', userId);
      throwIf(error);
    },
    async report(target, reason, details) {
      const me = await uid();
      const { error } = await supabase().from('reports').insert({
        reporter_id: me, listing_id: target.listingId ?? null, reported_user_id: target.userId ?? null, reason, details,
      });
      throwIf(error);
    },
    async askAssistant(question, history) {
      const { data, error } = await supabase().functions.invoke('assistant', { body: { question, history } });
      if (error) {
        const ctx = (error as { context?: Response }).context;
        const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) as { error?: string; code?: string } | null : null;
        throw new RepoError(body?.error ?? 'L’assistant ne répond pas pour l’instant.', body?.code ?? 'assistant_failed');
      }
      const r = (data ?? {}) as { answer?: string; left?: number };
      return { answer: String(r.answer ?? ''), left: Number(r.left ?? 0) };
    },
    async deleteAccount() {
      const { error } = await supabase().functions.invoke('delete-account', { method: 'POST' });
      throwIf(error);
      await supabase().auth.signOut();
    },
  };
}

export type { Profile };
