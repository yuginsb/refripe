import { Pressable, StyleSheet, View } from 'react-native';

import type { ListingDraft } from '@/api/types';
import { CONDITIONS, DEFECT_LEVELS, SELL_GENDERS, ITEM_TYPES, SIZES, SIZE_SECTION_LABEL } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Chip, Field, Icon, Text } from '@/ui';

import { ITEM_COLORS, MULTI } from './colors';
import { ChipWrap, Section } from './parts';
import { DESCRIPTION_MAX, draftSizeType, TITLE_MAX } from './rules';

export function ItemStep({
  draft, hasDefectPhoto, onChange, onTitle, onAddDefectPhoto, autoColor = false,
}: {
  draft: ListingDraft; hasDefectPhoto: boolean; autoColor?: boolean;
  onChange: (patch: Partial<ListingDraft>) => void; onTitle: (t: string) => void; onAddDefectPhoto: () => void;
}) {
  const book = draft.itemType === 'livre';
  const { c } = useTheme();
  const sizeType = draftSizeType(draft.itemType, draft.gender);
  const defect = draft.defectLevel !== 'none';
  const commentShort = defect && draft.defectComment.trim().length > 0 && draft.defectComment.trim().length < 3;

  return (
    <View style={{ gap: 22 }}>
      <Text variant="title">L'article</Text>

      <Section label="Type">
        <ChipWrap>
          {ITEM_TYPES.map((t) => (
            <Chip key={t.value} testID={`sell.itemType.${t.value}`} label={t.label} selected={draft.itemType === t.value}
              onPress={() => onChange({ itemType: t.value })} />
          ))}
        </ChipWrap>
        {ITEM_TYPES.find((t) => t.value === draft.itemType)?.detail ? (
          <Text variant="footnote" tone="dim">{ITEM_TYPES.find((t) => t.value === draft.itemType)!.detail}</Text>
        ) : null}
      </Section>

      <Section label="Pour qui">
        <ChipWrap>
          {SELL_GENDERS.map((g) => (
            <Chip key={g.label} testID={`sell.gender.${g.value}`} label={g.label} selected={draft.gender === g.value}
              onPress={() => onChange({ gender: g.value })} />
          ))}
        </ChipWrap>
      </Section>

      {sizeType && sizeType !== 'unique' ? (
        <Section label={SIZE_SECTION_LABEL[sizeType]}>
          <ChipWrap>
            {SIZES[sizeType].map((s) => (
              <Chip key={s} testID={`sell.size.${s}`} label={s} selected={draft.sizeValue === s} onPress={() => onChange({ sizeValue: s })} />
            ))}
          </ChipWrap>
        </Section>
      ) : null}

      <Section label="État">
        <ChipWrap>
          {CONDITIONS.map((o) => (
            <Chip key={o.value} testID={`sell.condition.${o.value}`} label={o.label} selected={draft.condition === o.value}
              onPress={() => onChange({ condition: o.value })} />
          ))}
        </ChipWrap>
      </Section>

      <Section label="Défauts">
        <ChipWrap>
          {DEFECT_LEVELS.map((o) => (
            <Chip key={o.value} testID={`sell.defect.${o.value}`} label={o.label} selected={draft.defectLevel === o.value}
              onPress={() => onChange({ defectLevel: o.value })} />
          ))}
        </ChipWrap>
        {defect ? (
          <View style={{ gap: 10 }}>
            <Field testID="sell.defectComment" placeholder="Ex. petite tache sur la manche" value={draft.defectComment}
              onChangeText={(t) => onChange({ defectComment: t })} maxLength={500} multiline
              error={commentShort ? '3 caractères minimum' : null} />
            {!hasDefectPhoto ? (
              <View style={[styles.nudge, { backgroundColor: c.accentTint }]}>
                <Icon name="camera-outline" size={18} color={c.accentText} />
                <Text variant="callout" style={{ flex: 1 }}>Montre le défaut en photo</Text>
                <Button title="Ajouter" kind="ghost" small onPress={onAddDefectPhoto} />
              </View>
            ) : null}
          </View>
        ) : null}
      </Section>

      {book ? (
        <>
          {/* Books: the real title and the author (kept in « brand ») instead of brand and colour. */}
          <Field testID="sell.title" label="Titre du livre" placeholder="L’Enfant noir" value={draft.title} onChangeText={onTitle} maxLength={TITLE_MAX}
            error={draft.title.length > 0 && draft.title.trim().length < 3 ? '3 caractères minimum' : null} />
          <Field testID="sell.author" label="Auteur" placeholder="Camara Laye" value={draft.brand}
            onChangeText={(t) => onChange({ brand: t })} maxLength={40} />
        </>
      ) : (
      <>
      <Field testID="sell.brand" label="Marque (facultatif)" placeholder="Zara, Nike, Wax local…" value={draft.brand}
        onChangeText={(t) => onChange({ brand: t })} maxLength={40} />

      <Section label="Couleur" right={
        <Text testID="sell.colorAuto" variant="footnote" tone="dim">
          {draft.color || 'Facultatif'}
        </Text>}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {ITEM_COLORS.map((col) => {
            const on = draft.color === col.name;
            return (
              <Pressable key={col.name} accessibilityRole="button" accessibilityLabel={col.name} accessibilityState={{ selected: on }}
                onPress={() => onChange({ color: on ? '' : col.name })}
                style={[styles.swatchRing, { borderColor: on ? c.brandBlue : 'transparent' }]}>
                <View style={[styles.swatch, { borderColor: c.lineStrong, backgroundColor: col.hex ?? c.card }]}>
                  {col.hex ? null : MULTI.map((m) => <View key={m} style={{ flex: 1, backgroundColor: m }} />)}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Field testID="sell.title" label="Titre" value={draft.title} onChangeText={onTitle} maxLength={TITLE_MAX}
        error={draft.title.length > 0 && draft.title.trim().length < 3 ? '3 caractères minimum' : null} />
      </>
      )}

      <Field testID="sell.description" label="Description (facultatif)" placeholder={book ? 'Édition, langue, état des pages…' : 'Coupe, matière, mesures…'} value={draft.description}
        onChangeText={(t) => onChange({ description: t })} maxLength={DESCRIPTION_MAX} multiline
        style={{ minHeight: 96, textAlignVertical: 'top' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  nudge: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 4, borderRadius: radius.lg, minHeight: 48 },
  swatchRing: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', flexDirection: 'row' },
});
