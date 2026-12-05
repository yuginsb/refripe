import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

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
