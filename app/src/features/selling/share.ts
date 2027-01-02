import * as Clipboard from 'expo-clipboard';
import { Linking, Platform, Share } from 'react-native';

import { WEB_URL } from '@/lib/config';
import { fcfa } from '@/lib/money';
import { listingSlug, shortRef } from '@/lib/ref';

/** Native share sheet; on the web the Web Share API when present, else copies the link. Returns what happened. */
export async function shareLink(url: string, message: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : null;
    if (nav?.share) {
      try { await nav.share({ title: 'ReFripe', text: message, url }); return 'shared'; } catch { /* fall back to copy */ }
    }
    await Clipboard.setStringAsync(url);
    return 'copied';
  }
  const r = await Share.share(Platform.OS === 'ios' ? { message, url } : { message: `${message} ${url}` });
  return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
}

// --- Partage WhatsApp -----------------------------------------------------------------------------

/** Adresse publique courte d'une annonce : refripe.ci/annonce/<ref>-<slug>. */
export function listingUrl(l: { id: string; title?: string | null }): string {
  return `${WEB_URL}/annonce/${listingSlug(l)}`;
}

/** « Je vends Robe wax à 3 500 FCFA sur ReFripe : https://refripe.ci/annonce/… » */
export function listingShareText(l: { id: string; title: string; price: number }): string {
  return `Je vends ${l.title} à ${fcfa(l.price)} sur ReFripe : ${listingUrl(l)}`;
}

/** Adresse publique d'un profil (même forme que le partage du profil) : refripe.ci/membre/<ref>. */
export function profileUrl(userId: string): string {
  return `${WEB_URL}/membre/${shortRef(userId)}`;
}

/**
 * Ouvre WhatsApp avec le message prérempli. Web : wa.me ; téléphone : whatsapp://send, et le partage
 * du système si WhatsApp n'est pas installé. Renvoie ce qui s'est passé.
 */
export async function shareOnWhatsApp(text: string): Promise<'whatsapp' | 'shared' | 'cancelled'> {
  const q = encodeURIComponent(text);
  if (Platform.OS === 'web') {
    await Linking.openURL(`https://wa.me/?text=${q}`);
    return 'whatsapp';
  }
  try {
    await Linking.openURL(`whatsapp://send?text=${q}`);
    return 'whatsapp';
  } catch {
    const r = await Share.share({ message: text });
    return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
  }
}

/** Copie un lien dans le presse-papiers. */
export async function copyLink(url: string): Promise<void> {
  await Clipboard.setStringAsync(url);
}
