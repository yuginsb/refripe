// Réduction de la première photo avant la proposition de titre (suggest-listing) : 512 px au plus,
// JPEG 0,6, en data URL base64. Même API contextuelle d'expo-image-manipulator (SDK 58) que photos.ts,
// qui marche aussi sur le web (canvas). Tout échec renvoie null : pas de proposition, sans message.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { LocalPhoto } from '@/api/types';

const MAX_SIDE = 512;
/** Même limite que la fonction (400 Ko une fois décodée) : au-delà, on n'envoie rien. */
const MAX_DATA_URL_CHARS = Math.floor((400 * 1024 * 4) / 3);

export async function photoForSuggestion(photo: LocalPhoto): Promise<string | null> {
  try {
    let ctx = ImageManipulator.manipulate(photo.uri);
    const w = photo.width || 0;
    const h = photo.height || 0;
    if (w && h) {
      const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
      if (scale < 1) ctx = ctx.resize({ width: Math.round(w * scale), height: Math.round(h * scale) });
    } else {
      // Dimensions inconnues : on borne la largeur (la hauteur suit le ratio).
      ctx = ctx.resize({ width: MAX_SIDE });
    }
    const ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
    try { ref.release(); ctx.release(); } catch { /* déjà libérés */ }
    if (out.uri.startsWith('blob:') && typeof URL !== 'undefined') URL.revokeObjectURL(out.uri);
    if (!out.base64) return null;
    const dataUrl = out.base64.startsWith('data:') ? out.base64 : `data:image/jpeg;base64,${out.base64}`;
    return dataUrl.length <= MAX_DATA_URL_CHARS ? dataUrl : null;
  } catch {
    return null;
  }
}
