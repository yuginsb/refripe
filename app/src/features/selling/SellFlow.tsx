import { useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { Listing, ListingDraft, LocalPhoto } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { itemTypeLabel } from '@/lib/catalog';
import { confirm, notify } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Icon, Screen, Text } from '@/ui';

import { clearDraft, initialSellState, isBlank, loadDraft, saveDraft, type PhotoSlot, type SellState, GUIDED_SLOTS } from './draftStore';
import { ItemStep } from './ItemStep';
import { PhotoStep } from './PhotoStep';
import { detectColor } from './detectColor';
import { CAN_USE_CAMERA, pickFromLibrary, takePhoto } from './photos';
import { PriceStep } from './PriceStep';
import { DEFAULT_CONFIG, defaultMinOffer, draftSizeType, MIN_PRICE } from './rules';
import { onNewSaleRequest, requestNewSale } from './newSale';
import { SellSuccess } from './SellSuccess';
import { SIZES } from '@/lib/catalog';
import { shortRef } from '@/lib/ref';

const STEP_NAMES = ['Photos', "L'article", 'Prix'] as const;

/** "Robe Zara bleu" — type, brand, colour. */
export function suggestTitle(d: Pick<ListingDraft, 'itemType' | 'brand' | 'color'>): string {
  // A book's title is its real title, typed by the seller.
  if (!d.itemType || d.itemType === 'livre') return '';
  return [itemTypeLabel(d.itemType), d.brand.trim(), d.color.toLowerCase()].filter(Boolean).join(' ').slice(0, 80);
}

/** What still blocks the current step, or null. */
function missingFor(s: SellState, minPhotos: number, maxPhotos: number): string | null {
  const d = s.draft;
  if (s.step === 0) {
    const left = minPhotos - d.photos.length;
    if (left > 0) return left === 1 ? 'Encore 1 photo' : `Encore ${left} photos`;
    if (d.photos.length > maxPhotos) return `${maxPhotos} photos maximum`;
    return null;
  }
  if (s.step === 1) {
    if (!d.itemType) return 'Choisis le type';
    if (!d.gender) return 'Choisis pour qui';
    const st = draftSizeType(d.itemType, d.gender);
    if (st && st !== 'unique' && !d.sizeValue) return 'Choisis la taille';
    if (!d.condition) return "Choisis l'état";
    if (d.defectLevel !== 'none' && d.defectComment.trim().length < 3) return 'Décris le défaut';
    if (d.title.trim().length < 3) return 'Ajoute un titre';
    return null;
  }
  if (d.price == null || d.price < MIN_PRICE) return 'Indique un prix';
  if (d.negotiable && d.minOffer != null && d.minOffer >= d.price) return 'Offre minimum trop haute';
  if (!d.deliveryMethods.length) return 'Choisis une remise';
  return null;
}

export function SellFlow() {
  const { c } = useTheme();
  const router = useRouter();
  const session = useSession();
  const config = session.config ?? DEFAULT_CONFIG;
  const profile = session.profile;
  const [state, setState] = useState<SellState>(initialSellState);
  const [restored, setRestored] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState<Listing | null>(null);

  useEffect(() => {
    let alive = true;
    loadDraft().then((s) => {
      if (!alive) return;
      if (s && !isBlank(s)) { setState(s); setRestored(true); }
      setReady(true);
    });
    return () => { alive = false; };
  }, []);

  // Save on every change (after the initial restore).
  useEffect(() => { if (ready && !published) void saveDraft(state); }, [state, ready, published]);

  const update = useCallback((fn: (s: SellState) => SellState) => { setError(null); setState(fn); }, []);

  const patchDraft = useCallback((patch: Partial<ListingDraft>) => update((s) => {
    const draft = { ...s.draft, ...patch };
    // Keep the size coherent with type / gender.
    const st = draftSizeType(draft.itemType, draft.gender);
    draft.sizeType = st;
    if (!st || st === 'unique') draft.sizeValue = st === 'unique' ? '' : null;
    else if (draft.sizeValue && !SIZES[st].includes(draft.sizeValue)) draft.sizeValue = null;
    // Books: no colour (and none guessed from the cover).
    if (draft.itemType === 'livre') draft.color = '';
    if (!s.titleTouched && ('itemType' in patch || 'brand' in patch || 'color' in patch)) draft.title = suggestTitle(draft);
    if ('price' in patch && !s.minOfferTouched) draft.minOffer = defaultMinOffer(draft.price);
    return { ...s, draft };
  }), [update]);

  // Automatic colour: guessed from the main photo while the person hasn't chosen one.
  const [autoColor, setAutoColor] = useState(false);
  const mainPhoto = state.draft.photos[0];
  const colorEmpty = !state.draft.color;
  useEffect(() => {
    if (!mainPhoto || (!colorEmpty && !autoColor) || state.draft.itemType === 'livre') return undefined;
    let alive = true;
    void detectColor(mainPhoto).then((name) => {
      if (!alive || !name) return;
      patchDraft({ color: name });
      setAutoColor(true);
    });
    return () => { alive = false; };
  }, [mainPhoto?.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPhotos = useCallback((photos: LocalPhoto[], slot: PhotoSlot | null) => update((s) => {
    const room = config.maxPhotos - s.draft.photos.length;
    const add = photos.slice(0, Math.max(0, room));
    const taken = new Set(s.slots);
    const free = GUIDED_SLOTS.map((g) => g.slot).filter((g) => !taken.has(g) && g !== 'defaut');
    const newSlots = add.map((_, i): PhotoSlot => (i === 0 && slot ? slot : free.shift() ?? 'autre'));
    return { ...s, draft: { ...s.draft, photos: [...s.draft.photos, ...add] }, slots: [...s.slots, ...newSlots] };
  }), [update, config.maxPhotos]);

  const runPick = useCallback(async (source: 'library' | 'camera', slot: PhotoSlot | null) => {
    setBusy(true);
    try {
      const room = config.maxPhotos - state.draft.photos.length;
      if (source === 'camera') {
        const p = await takePhoto();
        if (p) addPhotos([p], slot);
      } else {
        addPhotos(await pickFromLibrary(slot ? 1 : room), slot);
      }
    } catch (e) {
      notify('Photo impossible', e instanceof Error ? e.message : undefined);
    } finally { setBusy(false); }
  }, [addPhotos, config.maxPhotos, state.draft.photos.length]);

  const onAdd = useCallback((source: 'library' | 'camera' | 'ask', slot: PhotoSlot | null) => {
    if (source !== 'ask') { void runPick(source, slot); return; }
    if (!CAN_USE_CAMERA || Platform.OS === 'web') { void runPick('library', slot); return; }
    Alert.alert('Ajouter une photo', undefined, [
      { text: 'Appareil photo', onPress: () => void runPick('camera', slot) },
      { text: 'Galerie', onPress: () => void runPick('library', slot) },
      { text: 'Annuler', style: 'cancel' },
    ]);
  }, [runPick]);

  const removePhoto = (i: number) => update((s) => ({
    ...s,
    draft: { ...s.draft, photos: s.draft.photos.filter((_, k) => k !== i) },
    slots: s.slots.filter((_, k) => k !== i),
  }));
  const firstPhoto = (i: number) => update((s) => {
    const photos = [...s.draft.photos]; const slots = [...s.slots];
    const [p] = photos.splice(i, 1); const [sl] = slots.splice(i, 1);
    return { ...s, draft: { ...s.draft, photos: [p, ...photos] }, slots: [sl ?? 'autre', ...slots] };
  });

  const restart = async () => {
    if (!(await confirm('Recommencer ?', 'Le brouillon sera effacé.', 'Recommencer', true))) return;
    await clearDraft();
    setRestored(false); setPublished(null); setError(null);
    setState(initialSellState());
  };

  const go = (step: SellState['step']) => { update((s) => ({ ...s, step })); };

  const publish = async () => {
    setPublishing(true); setError(null);
    try {
      const listing = await repo.publish(state.draft);
      await clearDraft();
      setPublished(listing);
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(e instanceof Error ? e.message : 'Réessaie.');
      if (code === 'photos_count') go(0);
      else if (code && ['defect_comment', 'title', 'size', 'condition', 'item_type', 'gender'].includes(code)) go(1);
    } finally { setPublishing(false); }
  };

  // Pressing « Vendre » again from the confirmation starts a new listing.
  const startAnother = useCallback(() => {
    setPublished(null); setRestored(false); setState(initialSellState());
  }, []);
  const navigation = useNavigation();
  useEffect(() => onNewSaleRequest(() => { if (published) startAnother(); }), [published, startAnother]);
  useEffect(() => {
    // Bottom tab pressed while already on « Vendre ».
    const nav = navigation as unknown as { addListener?: (e: string, cb: () => void) => () => void };
    return nav.addListener?.('tabPress', () => requestNewSale());
  }, [navigation]);

  if (published) {
    return (
      <SellSuccess listing={published}
        onAnother={startAnother}
        onView={() => router.push({ pathname: '/annonce/[id]', params: { id: shortRef(published.id) } })} />
    );
  }

  const missing = missingFor(state, config.minPhotos, config.maxPhotos);
  const last = state.step === 2;
  const hasDefectPhoto = state.slots.includes('defaut');

  const bottom = (
    <View style={{ gap: 8 }}>
      {error ? <Text variant="footnote" tone="danger" center testID="sell.error">{error}</Text>
        : missing ? <Text variant="footnote" tone="dim" center>{missing}</Text> : null}
      <Button
        testID={last ? 'sell.publish' : 'sell.primary'}
        title={last ? 'Publier' : 'Continuer'}
        disabled={!!missing || busy}
        loading={publishing}
        onPress={last ? publish : () => go((state.step + 1) as SellState['step'])}
      />
    </View>
  );

  return (
    <Screen bottom={bottom} key={`step-${state.step}`}>
      <View style={styles.header}>
        {state.step > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Étape précédente" onPress={() => go((state.step - 1) as SellState['step'])}
            hitSlop={8} style={styles.back} testID="sell.back">
            <Icon name="chevron-back" size={24} />
          </Pressable>
        ) : null}
        <Text variant="headline" style={{ flex: 1 }}>Vendre</Text>
        <Text variant="callout" tone="dim" testID="sell.step">Étape {state.step + 1}/3 : {STEP_NAMES[state.step]}</Text>
      </View>
      <View style={styles.progress}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.bar, { backgroundColor: i <= state.step ? c.accent : c.line }]} />
        ))}
      </View>

      {restored || !isBlank(state) ? (
        <View style={[styles.draft, { backgroundColor: c.paperDim }]}>
          <Icon name="document-text-outline" size={16} color={c.textDim} />
          <Text variant="footnote" tone="dim" style={{ flex: 1 }}>Brouillon</Text>
          <Pressable accessibilityRole="button" onPress={restart} hitSlop={10} testID="sell.restart" style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text variant="footnote" tone="blue">Recommencer</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ paddingTop: space.md }}>
        {state.step === 0 ? (
          <PhotoStep photos={state.draft.photos} slots={state.slots} min={config.minPhotos} max={config.maxPhotos}
            busy={busy} onAdd={onAdd} onRemove={removePhoto} onFirst={firstPhoto}
            defectComment={state.draft.defectComment}
            onDefectComment={(t) => patchDraft({
              defectComment: t,
              defectLevel: t.trim() ? (state.draft.defectLevel === 'none' ? 'minor' : state.draft.defectLevel) : 'none',
            })} />
        ) : state.step === 1 ? (
          <ItemStep draft={state.draft} hasDefectPhoto={hasDefectPhoto} autoColor={autoColor}
            onChange={(p) => { if (p.color !== undefined) setAutoColor(false); patchDraft(p); }}
            onTitle={(t) => update((s) => ({ ...s, titleTouched: true, draft: { ...s.draft, title: t } }))}
            onAddDefectPhoto={() => onAdd('ask', 'defaut')} />
        ) : (
          <PriceStep draft={state.draft} config={config} district={profile?.district ?? ''} onChange={patchDraft}
            onMinOffer={(v) => update((s) => ({ ...s, minOfferTouched: true, draft: { ...s.draft, minOffer: v } }))} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -12 },
  progress: { flexDirection: 'row', gap: 6, marginBottom: space.md },
  bar: { flex: 1, height: 4, borderRadius: radius.pill },
  draft: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: radius.md, minHeight: 40 },
});
