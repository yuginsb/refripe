// Unread counters shown on the bell (notifications) and on the « Messages » icon.
// Refreshed when the route changes, when the tab comes back to the front, and every 30 s.
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';

export interface UnreadCounts { notifications: number; messages: number }

export function useUnreadCounts(): UnreadCounts {
  const { status } = useSession();
  const signedIn = status === 'ready';
  const pathname = usePathname();
  const [counts, setCounts] = useState<UnreadCounts>({ notifications: 0, messages: 0 });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setTick((x) => x + 1); });
    return () => { clearInterval(t); sub.remove(); };
  }, []);

  useEffect(() => {
    let alive = true;
    if (!signedIn) {
      Promise.resolve().then(() => { if (alive) setCounts({ notifications: 0, messages: 0 }); });
      return () => { alive = false; };
    }
    Promise.all([
      repo.notifications().then((n) => n.filter((x) => !x.read).length).catch(() => 0),
      repo.conversations().then((cs) => cs.reduce((s, cv) => s + (cv.unreadCount || 0), 0)).catch(() => 0),
    ]).then(([notifications, messages]) => { if (alive) setCounts({ notifications, messages }); });
    return () => { alive = false; };
  }, [signedIn, pathname, tick]);

  return counts;
}
