// Profile photo framing: move the photo with a finger (or the mouse), zoom with − / +, and
// nothing is saved until « Valider ». Returns a 512 × 512 JPEG.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { LocalPhoto } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, Icon, Text } from '@/ui';

const V = 280;          // framing square, on screen
const MAX_ZOOM = 3;
const OUT = 512;        // saved avatar side

export async function cropAvatar(photo: LocalPhoto, rect: { originX: number; originY: number; width: number; height: number }): Promise<string> {
  const ctx = ImageManipulator.manipulate(photo.uri).crop(rect).resize({ width: OUT, height: OUT });
  const ref = await ctx.renderAsync();
  const web = Platform.OS === 'web';
  const out = await ref.saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: web });
  try { ref.release(); ctx.release(); } catch { /* already released */ }
  if (web && out.base64) return out.base64.startsWith('data:') ? out.base64 : `data:image/jpeg;base64,${out.base64}`;
  return out.uri;
}

export function AvatarCropper({ photo, onCancel, onConfirm, busy }: {
  photo: LocalPhoto | null; onCancel: () => void; onConfirm: (uri: string) => void; busy?: boolean;
}) {
  const { c } = useTheme();
  const w = photo?.width || V; const h = photo?.height || V;
  const base = V / Math.min(w, h);          // zoom 1 = the photo just covers the circle
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const start = useRef({ x: 0, y: 0 });

  const s = base * zoom;
  const W = w * s; const H = h * s;
  const clamp = (p: { x: number; y: number }, z = zoom) => {
    const mx = (w * base * z - V) / 2; const my = (h * base * z - V) / 2;
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { start.current = pos; },
    onPanResponderMove: (_e, g) => setPos(clamp({ x: start.current.x + g.dx, y: start.current.y + g.dy })),
  }), [pos, zoom, w, h]); // eslint-disable-line react-hooks/exhaustive-deps

  const setZ = (z: number) => {
    const nz = Math.max(1, Math.min(MAX_ZOOM, Math.round(z * 100) / 100));
    setZoom(nz); setPos((p) => clamp(p, nz));
  };
  const reset = () => { setZoom(1); setPos({ x: 0, y: 0 }); };

  const confirm = async () => {
    if (!photo) return;
    setSaving(true);
    try {
      // On-screen square → source pixels.
      const left = (V - W) / 2 + pos.x; const top = (V - H) / 2 + pos.y;
      const size = Math.min(w, h, V / s);
      const originX = Math.max(0, Math.min(w - size, -left / s));
      const originY = Math.max(0, Math.min(h - size, -top / s));
      onConfirm(await cropAvatar(photo, { originX: Math.round(originX), originY: Math.round(originY), width: Math.round(size), height: Math.round(size) }));
    } finally { setSaving(false); }
  };

  return (
    <Modal visible={!!photo} transparent animationType="fade" onRequestClose={onCancel} onShow={reset}>
      <View style={[styles.scrim]}>
        <View style={[styles.sheet, { backgroundColor: c.card }]} testID="avatar.cropper">
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: c.text }}>Cadrez votre photo</Text>
          <Text variant="footnote" tone="dim" center>Faites glisser la photo et zoomez pour centrer votre visage.</Text>

          <View style={styles.frame} {...pan.panHandlers}>
            {photo ? (
              <Image source={{ uri: photo.uri }} accessibilityIgnoresInvertColors
                style={{ position: 'absolute', width: W, height: H, left: (V - W) / 2 + pos.x, top: (V - H) / 2 + pos.y }} />
            ) : null}
            {/* dark corners around the circle */}
            <View pointerEvents="none" style={styles.mask} />
            <View pointerEvents="none" style={[styles.ring, { borderColor: 'rgba(255,255,255,0.9)' }]} />
          </View>

          <View style={styles.zoomRow}>
            <Pressable testID="avatar.zoomOut" accessibilityRole="button" accessibilityLabel="Dézoomer" onPress={() => setZ(zoom - 0.25)}
              disabled={zoom <= 1} style={[styles.zoomBtn, { backgroundColor: c.paperDim, opacity: zoom <= 1 ? 0.4 : 1 }]}>
              <Icon name="remove" size={22} />
            </Pressable>
            <View style={[styles.track, { backgroundColor: c.line }]}>
              <View style={[styles.fill, { backgroundColor: c.accent, width: `${((zoom - 1) / (MAX_ZOOM - 1)) * 100}%` }]} />
            </View>
            <Pressable testID="avatar.zoomIn" accessibilityRole="button" accessibilityLabel="Zoomer" onPress={() => setZ(zoom + 0.25)}
              disabled={zoom >= MAX_ZOOM} style={[styles.zoomBtn, { backgroundColor: c.paperDim, opacity: zoom >= MAX_ZOOM ? 0.4 : 1 }]}>
              <Icon name="add" size={22} />
            </Pressable>
          </View>

          <View style={styles.actions}>
            <Button title="Annuler" kind="secondary" style={{ flex: 1 }} onPress={onCancel} disabled={saving || busy} />
            <Button testID="avatar.confirm" title="Valider" style={{ flex: 1 }} loading={saving || busy} onPress={confirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const B = 400;
const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(5,10,25,0.6)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
  sheet: { width: '100%', maxWidth: 380, borderRadius: radius.xl, padding: space.xl, gap: 12, alignItems: 'center' },
  frame: { width: V, height: V, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: '#000', marginVertical: 6, cursor: 'grab' } as object,
  mask: { position: 'absolute', left: -B, top: -B, width: V + 2 * B, height: V + 2 * B, borderRadius: (V + 2 * B) / 2, borderWidth: B, borderColor: 'rgba(0,0,0,0.55)' },
  ring: { position: 'absolute', left: 0, top: 0, width: V, height: V, borderRadius: V / 2, borderWidth: 2 },
  zoomRow: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  zoomBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  actions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 4 },
});
