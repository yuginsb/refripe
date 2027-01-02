import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ListingDraft } from '@/api/types';
import { CONDITIONS, DEFECT_LEVELS, SELL_GENDERS, ITEM_TYPES, SIZES, SIZE_SECTION_LABEL } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Button, Chip, Field, Icon, Text } from '@/ui';

import { ChipWrap, RequiredNote, Section } from './parts';
import { DESCRIPTION_MAX, draftSizeType, TITLE_MAX } from './rules';

export function ItemStep({
  draft, hasDefectPhoto, onChange, onTitle, onAddDefectPhoto, suggesting = false, titleSuggested = false,
}: {
  draft: ListingDraft; hasDefectPhoto: boolean;
  /** Analyse de la première photo en cours ; titre actuel proposé à partir de cette photo. */
  suggesting?: boolean; titleSuggested?: boolean;
  onChange: (patch: Partial<ListingDraft>) => void; onTitle: (t: string) => void; onAddDefectPhoto: () => void;
}) {
  const book = draft.itemType === 'livre';
  const { c } = useTheme();
  const sizeType = draftSizeType(draft.itemType, draft.gender);
  const defect = draft.defectLevel !== 'none';
  // Mention discrète sous le titre : analyse en cours, ou titre proposé à partir de la photo.
  const titleNote = suggesting ? (
    <View style={styles.note} testID="sell.suggesting">
      <ActivityIndicator size="small" color={c.textDim} />
      <Text variant="footnote" tone="dim">Analyse de la photo…</Text>
    </View>
  ) : titleSuggested ? (
    <View style={styles.note}>
      <Icon name="sparkles-outline" size={14} color={c.textDim} />
      <Text variant="footnote" tone="dim" testID="sell.titleSuggested">Proposé à partir de votre photo, modifiable.</Text>
    </View>
  ) : null;
  const commentShort = defect && draft.defectComment.trim().length > 0 && draft.defectComment.trim().length < 3;

  return (
    <View style={{ gap: 22 }}>
      <View style={{ gap: 4 }}>
        <Text variant="title">L’article</Text>
        <RequiredNote />
      </View>

      <Section label="Type" required>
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

      <Section label="Pour qui" required>
        <ChipWrap>
          {SELL_GENDERS.map((g) => (
            <Chip key={g.label} testID={`sell.gender.${g.value}`} label={g.label} selected={draft.gender === g.value}
              onPress={() => onChange({ gender: g.value })} />
          ))}
        </ChipWrap>
      </Section>

      {sizeType && sizeType !== 'unique' ? (
        <Section label={SIZE_SECTION_LABEL[sizeType]} required>
          <ChipWrap>
            {SIZES[sizeType].map((s) => (
              <Chip key={s} testID={`sell.size.${s}`} label={s} selected={draft.sizeValue === s} onPress={() => onChange({ sizeValue: s })} />
            ))}
          </ChipWrap>
        </Section>
      ) : null}

      <Section label="État" required>
        <ChipWrap>
          {CONDITIONS.map((o) => (
            <Chip key={o.value} testID={`sell.condition.${o.value}`} label={o.label} selected={draft.condition === o.value}
              onPress={() => onChange({ condition: o.value })} />
          ))}
        </ChipWrap>
      </Section>

      <Section label="Défauts" required>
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
                <Text variant="callout" style={{ flex: 1 }}>Montrez le défaut en photo</Text>
                <Button title="Ajouter" kind="ghost" small onPress={onAddDefectPhoto} />
              </View>
            ) : null}
          </View>
        ) : null}
      </Section>

      {book ? (
        <>
          {/* Books: the real title and the author (kept in « brand ») instead of the brand. */}
          <Field testID="sell.title" label="Titre du livre" required placeholder="L’Enfant noir" value={draft.title} onChangeText={onTitle} maxLength={TITLE_MAX}
            error={draft.title.length > 0 && draft.title.trim().length < 3 ? '3 caractères minimum' : null} />
          {titleNote}
          <Field testID="sell.author" label="Auteur (facultatif)" placeholder="Camara Laye" value={draft.brand}
            onChangeText={(t) => onChange({ brand: t })} maxLength={40} />
        </>
      ) : (
      <>
      <Field testID="sell.brand" label="Marque (facultatif)" placeholder="Zara, Nike, Wax local…" value={draft.brand}
        onChangeText={(t) => onChange({ brand: t })} maxLength={40} />


      <Field testID="sell.title" label="Titre" required value={draft.title} onChangeText={onTitle} maxLength={TITLE_MAX}
        error={draft.title.length > 0 && draft.title.trim().length < 3 ? '3 caractères minimum' : null} />
      {titleNote}
      </>
      )}

      <Field testID="sell.description" label="Description (facultatif)" placeholder={book ? 'Édition, langue, état des pages…' : 'Coupe, matière, mesures…'} value={draft.description}
        onChangeText={(t) => onChange({ description: t })} maxLength={DESCRIPTION_MAX} multiline
        style={{ minHeight: 96, textAlignVertical: 'top' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -14 },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 4, borderRadius: radius.lg, minHeight: 48 },
});
