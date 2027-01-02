import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { forgetPushToken } from '@/features/notifications/push';
import { repo } from '@/api';
import type { AppConfig, Profile } from '@/api/types';

import { auth } from './adapter';

export type AuthStatus = 'loading' | 'signedOut' | 'needsProfile' | 'ready';

interface Session {
  status: AuthStatus;
  userId: string | null;
  profile: Profile | null;
  config: AppConfig | null;
  /** Re-reads my profile (after sign-up or an edit). */
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<Session | null>(null);

const FALLBACK_CONFIG: AppConfig = {
  commissionRate: 0.05, minPhotos: 1, maxPhotos: 8, escrowHours: 72, reservationHours: 2,
  deliveryFees: { main_propre: 0, relais: 1000, yango: 2500 },
  buyerFeeRate: 0.03, buyerFeeMin: 150,
  referral: { enabled: false, sellerSales: 3, perkDays: 60, minOrder: 2000, monthlyCap: 10 }, paymentNetworkChoice: false,
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [config, setConfig] = useState<AppConfig | null>(null);

  useEffect(() => {
    Promise.resolve().then(() => repo.config()).then(setConfig).catch(() => setConfig(FALLBACK_CONFIG));
  }, []);

  const load = useCallback(async (id: string | null) => {
    setUserId(id);
    if (!id) { setProfile(null); setStatus('signedOut'); return; }
    try {
      const p = await repo.myProfile();
      setProfile(p);
      setStatus(p ? 'ready' : 'needsProfile');
    } catch {
      setProfile(null);
      setStatus('needsProfile');
    }
  }, []);

  useEffect(() => auth.onChange((id) => { void load(id); }), [load]);

  const value: Session = {
    status, userId, profile, config: config ?? FALLBACK_CONFIG,
    refreshProfile: () => load(userId),
    signOut: async () => { await forgetPushToken(); await auth.signOut(); await load(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside AuthProvider');
  return v;
}
