// Photo picking + compression (max 1280 px, JPEG 0.8) for the sell flow.
// expo-image-manipulator SDK 58: contextual API — ImageManipulator.manipulate(uri).resize(...).renderAsync()
// then ImageRef.saveAsync({ compress, format }).
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { LocalPhoto } from '@/api/types';

const MAX_SIDE = 1280;

/** Camera is offered on iOS / Android only (the web picker handles files). */
export const CAN_USE_CAMERA = Platform.OS !== 'web';

export async function compress(asset: { uri: string; width?: number; height?: number }): Promise<LocalPhoto> {
  const w = asset.width ?? 0;
  const h = asset.height ?? 0;
  try {
    let ctx = ImageManipulator.manipulate(asset.uri);
    const scale = w && h ? Math.min(1, MAX_SIDE / Math.max(w, h)) : 1;
    if (scale < 1) ctx = ctx.resize({ width: Math.round(w * scale), height: Math.round(h * scale) });
    const ref = await ctx.renderAsync();
    const web = Platform.OS === 'web';
    const out = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: web });
    try { ref.release(); ctx.release(); } catch { /* already released */ }
    if (web && out.base64) {
      // A blob: URL dies with the tab; a data: URI survives in the saved draft.
      if (out.uri.startsWith('blob:') && typeof URL !== 'undefined') URL.revokeObjectURL(out.uri);
      const b64 = out.base64.startsWith('data:') ? out.base64 : `data:image/jpeg;base64,${out.base64}`;
      return { uri: b64, width: out.width, height: out.height };
    }
    return { uri: out.uri, width: out.width, height: out.height };
  } catch {
    return { uri: asset.uri, width: w, height: h };
  }
}

/** Library picker (multiple). Returns compressed photos, [] if cancelled. */
export async function pickFromLibrary(limit: number): Promise<LocalPhoto[]> {
  if (limit <= 0) return [];
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: limit > 1, selectionLimit: limit, quality: 1,
  });
  if (res.canceled) return [];
  return Promise.all(res.assets.slice(0, limit).map(compress));
}

/** Camera (native). Returns null if cancelled or refused. */
export async function takePhoto(): Promise<LocalPhoto | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Autorisez l\'appareil photo dans les réglages du téléphone.');
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (res.canceled || !res.assets[0]) return null;
  return compress(res.assets[0]);
}
