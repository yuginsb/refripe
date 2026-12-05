import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ReportReason } from '@/api/types';
import { REPORT_REASONS } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Chip, Group, Row, Text } from '@/ui';

/** "⋯" sheet: Signaler (reason chips) and Bloquer. */
export function ListingMenu({
  visible, onClose, sellerName, onReport, onBlock,
}: {
  visible: boolean; onClose: () => void; sellerName: string;
  onReport: (reason: ReportReason) => Promise<void>; onBlock: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => { setStep('menu'); setReason(null); onClose(); };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={[styles.scrim, { backgroundColor: c.scrim }]} onPress={close} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { backgroundColor: c.paper, paddingBottom: insets.bottom + space.lg }]}>
        {step === 'menu' ? (
          <Group>
            <Row testID="product.report" icon="flag-outline" title="Signaler l'annonce" onPress={() => setStep('report')} />
            <Row testID="product.block" icon="ban-outline" title={`Bloquer ${sellerName}`} danger last onPress={() => { close(); onBlock(); }} />
          </Group>
        ) : (
          <View style={{ gap: space.lg }}>
            <Text variant="title3">Pourquoi signaler ?</Text>
            <View style={styles.chips}>
              {REPORT_REASONS.map((r) => (
                <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
              ))}
            </View>
            <Button
              testID="product.report.send"
              title="Envoyer"
              disabled={!reason}
              loading={busy}
              onPress={async () => {
                if (!reason) return;
                setBusy(true);
                try { await onReport(reason); close(); } finally { setBusy(false); }
              }}
            />
          </View>
        )}
        <Button title="Annuler" kind="ghost" onPress={close} style={{ marginTop: space.sm }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.gutter, gap: space.sm,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, width: '100%', maxWidth: 640, alignSelf: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
