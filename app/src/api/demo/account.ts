import { RepoError, type AccountRepo } from '../repository';
import type { Profile } from '../types';
import { USERNAME_RE, usernameCandidates } from '@/lib/usernames';

import { delay, requireMe, type DemoDB } from './store';

const demoDetails: Record<string, { lastName: string; birthDate: string | null }> = {};

export function demoAccount(db: DemoDB): AccountRepo {
  return {
    async currentUserId() { return db.me; },
    async myProfile() { await delay(); return db.me ? db.profiles[db.me] ?? null : null; },
    async completeSignup(input) {
      await delay();
      const me = requireMe(db);
      const taken = Object.values(db.profiles).some((p) => p.id !== me && p.username.toLowerCase() === input.username.toLowerCase());
      if (taken) throw new RepoError('Ce pseudo est déjà pris.', 'username_taken');
      const profile: Profile = {
        id: me, username: input.username, firstName: input.firstName, country: input.country, sex: input.sex ?? null, city: input.city, district: input.district,
        avatarUrl: null, verified: false, rating: 0, reviewCount: 0, salesCount: 0, responseTimeMinutes: null,
        memberSince: db.now().toISOString(),
      };
      db.profiles[me] = profile;
      db.preferences[me] = { categories: [], sizes: { haut: 'M', pantalon: '38', chaussures: '40' }, onboardingCompleted: true };
      return profile;
    },
    async updateProfile(patch) {
      await delay();
      const me = requireMe(db);
      db.profiles[me] = { ...db.profiles[me], ...patch };
      return db.profiles[me];
    },
    async loadPreferences() {
      const me = requireMe(db);
      return db.preferences[me] ?? { categories: [], sizes: {}, onboardingCompleted: false };
    },
    async savePreferences(prefs) { db.preferences[requireMe(db)] = prefs; },
    async suggestUsernames(firstName, lastName, country) {
      await delay();
      const taken = new Set(Object.values(db.profiles).filter((p) => p.id !== db.me).map((p) => p.username.toLowerCase()));
      return usernameCandidates(firstName, lastName, country).filter((c) => !taken.has(c)).slice(0, 4);
    },
    async usernameAvailable(username) {
      const u = username.trim();
      return USERNAME_RE.test(u) && !Object.values(db.profiles).some((p) => p.id !== db.me && p.username.toLowerCase() === u.toLowerCase());
    },
    async setAvatar(localUri) {
      await delay();
      const me = requireMe(db);
      db.profiles[me] = { ...db.profiles[me], avatarUrl: localUri };
      return db.profiles[me];
    },
    async removeAvatar() {
      const me = requireMe(db);
      db.profiles[me] = { ...db.profiles[me], avatarUrl: null };
      return db.profiles[me];
    },
    async details() { return demoDetails[requireMe(db)] ?? { lastName: '', birthDate: null }; },
    async saveDetails(d) { demoDetails[requireMe(db)] = { ...d }; },
    async setPaymentPhone(phone) { db.paymentPhones[requireMe(db)] = phone; },
    async hasPaymentPhone() { return !!db.paymentPhones[requireMe(db)]; },
    async blockedUserIds() {
      const me = requireMe(db);
      return db.blocks.filter((b) => b.blocker === me).map((b) => b.blocked);
    },
    async block(userId) {
      const me = requireMe(db);
      if (!db.blocks.some((b) => b.blocker === me && b.blocked === userId)) db.blocks.push({ blocker: me, blocked: userId });
    },
    async unblock(userId) {
      const me = requireMe(db);
      db.blocks = db.blocks.filter((b) => !(b.blocker === me && b.blocked === userId));
    },
    async report(target, reason, details) {
      db.reports.push({ reporter: requireMe(db), ...target, reason, details });
    },
    async deleteAccount() {
      const me = requireMe(db);
      delete db.profiles[me];
      db.listings = db.listings.filter((l) => l.sellerId !== me);
      db.me = null;
    },
  };
}
