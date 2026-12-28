// Parrainage: my code to share (WhatsApp first), the code of my referrer, my perks and counters.
// Rules live on the server (docs/PARRAINAGE.md); this screen only shows them.
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { ReferralInfo } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { WEB_URL } from '@/lib/config';
import { fcfa } from '@/lib/money';
import { normalizePhone } from '@/features/transactions/logic';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, ErrorState, Field, Icon, Loading, PhoneField, Screen, Text, useToast } from '@/ui';

import { shareLink } from '../selling/share';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** "12 février" */
const longDate = (iso: string) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

export function ReferralScreen() {
  const { c } = useTheme();
  const toast = useToast();
  const { profile } = useSession();
  const params = useLocalSearchParams<{ code?: string }>();
  const { data, error, loading, reload } = useLoad(() => Promise.all([repo.myReferral(), repo.hasPaymentPhone()]), []);
  const [info, setInfo] = useState<ReferralInfo | null>(null);
  const [code, setCode] = useState(typeof params.code === 'string' ? params.code.toUpperCase() : '');
  const [phone, setPhone] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (data) setInfo(data[0]); }, [data]);

  if (error) return <Screen edges={[]}><ErrorState error={error} onRetry={reload} /></Screen>;
  if (loading || !info || !data) return <Screen edges={[]}><Loading /></Screen>;
  const hasPhone = data[1];

  const link = `${WEB_URL}/parrainage?code=${info.code}`;
  const message = `Je vends et j'achète de la fripe sur ReFripe. Inscris-toi avec mon code ${info.code} : ton premier achat est sans frais de protection.`;

  const shareWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`;
    Linking.openURL(url).catch(() => toast('WhatsApp indisponible'));
  };
  const shareOther = async () => {
    try {
      const r = await shareLink(link, message);
      if (r === 'copied') toast('Lien copié');
    } catch { toast('Partage impossible'); }
  };
  const copyCode = async () => {
    await Clipboard.setStringAsync(info.code).catch(() => {});
    toast('Code copié');
  };

  const apply = async () => {
    setFieldError(null);
    if (code.replace(/[^A-Za-z0-9]/g, '').length < 6) { setFieldError('Le code a 6 caractères'); return; }
    let p: string | null = null;
    if (!hasPhone) {
      p = /^0\d{9}$/.test(phone) ? normalizePhone(phone, profile?.city ?? 'Abidjan') : null;
      if (!p) { setFieldError('Numéro Mobile Money à 10 chiffres commençant par 0'); return; }
    }
    setBusy(true);
    try {
      if (p) await repo.setPaymentPhone(p);
      const next = await repo.applyReferralCode(code);
      setInfo(next);
      toast('Code ajouté : votre premier achat est sans frais');
    } catch (e) {
      setFieldError(e instanceof Error ? e.message : 'Réessayez dans un instant.');
    } finally { setBusy(false); }
  };

  const buyerPerks = info.perks.find((p) => p.kind === 'buyer_fee_waiver');
  const sellerPerks = info.perks.find((p) => p.kind === 'seller_commission_waiver');

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Parrainage' }} />
      <View style={{ gap: space.xl, paddingTop: space.md }}>
        {info.enabled ? (
        <View style={{ gap: 6 }}>
          <Text variant="title3">Invitez vos proches</Text>
          <Text variant="body" tone="dim">
            Leur premier achat est sans frais de protection. Quand il est reçu, vous gagnez {info.sellerSales} ventes sans commission
            si vous vendez, ou un achat sans frais sinon.
          </Text>
        </View>
        ) : null}

        {info.enabled ? (
          <View style={{ gap: space.md }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Copier le code ${info.code}`} onPress={copyCode}
              style={[styles.code, { borderColor: c.lineStrong }]} testID="referral.code">
              <Text variant="caption" tone="dim">Votre code</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text variant="title" style={{ fontFamily: fonts.medium, letterSpacing: 4 }}>{info.code}</Text>
                <Icon name="copy-outline" size={20} color={c.textDim} />
              </View>
            </Pressable>
            <Button title="Partager sur WhatsApp" icon="logo-whatsapp" onPress={shareWhatsApp} testID="referral.whatsapp" />
            <Button title="Autre partage" kind="secondary" icon="share-outline" onPress={shareOther} testID="referral.share" />
          </View>
        ) : (
          <Text variant="callout" tone="dim">Le parrainage est fermé pour le moment.</Text>
        )}

        <View style={{ gap: 8 }}>
          <Text variant="headline">Mes avantages</Text>
          {sellerPerks ? (
            <Text variant="body" testID="referral.sellerPerks">
              {sellerPerks.count} {sellerPerks.count > 1 ? 'ventes' : 'vente'} sans commission, jusqu’au {longDate(sellerPerks.nextExpiry)}
            </Text>
          ) : null}
          {buyerPerks ? (
            <Text variant="body" testID="referral.buyerPerks">
              {buyerPerks.count} {buyerPerks.count > 1 ? 'achats' : 'achat'} sans frais de protection, jusqu’au {longDate(buyerPerks.nextExpiry)}
            </Text>
          ) : null}
          {!sellerPerks && !buyerPerks ? <Text variant="body" tone="dim">Aucun pour l’instant</Text> : null}
          <Text variant="footnote" tone="dim" testID="referral.counters">
            {info.invited} {info.invited > 1 ? 'filleuls' : 'filleul'}, {info.qualified} avec un premier achat reçu.
            {' '}Récompenses sur 30 jours : {info.rewardedLast30Days} sur {info.monthlyCap}.
          </Text>
        </View>

        {info.referredBy ? (
          <Text variant="callout" tone="dim" testID="referral.referredBy">Parrainé avec le code {info.referredBy}</Text>
        ) : info.enabled && info.canApplyCode ? (
          <View style={{ gap: space.sm }}>
            <Text variant="headline">On vous a donné un code ?</Text>
            <Field
              testID="referral.input"
              value={code}
              onChangeText={(t) => { setCode(t.toUpperCase()); setFieldError(null); }}
              placeholder="Code à 6 caractères"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
              error={hasPhone ? fieldError : null}
            />
            {!hasPhone ? (
              <PhoneField testID="referral.phone" label="Votre numéro Mobile Money" value={phone}
                onChange={(d) => { setPhone(d); setFieldError(null); }} error={fieldError} />
            ) : null}
            <Button title="Valider le code" kind="secondary" onPress={apply} loading={busy} testID="referral.apply" />
            <Text variant="footnote" tone="dim">
              À ajouter avant votre premier achat. Un code par numéro de téléphone.
            </Text>
          </View>
        ) : null}

        {info.enabled ? <Text variant="footnote" tone="dim">
          Le parrain est récompensé quand le premier achat du filleul (dès {fcfa(info.minOrder)}) est reçu. Les avantages durent
          {' '}{info.perkDays} jours et ne s’appliquent pas aux ventes entre parrain et filleul.
        </Text> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: space.lg, gap: 4, alignItems: 'center' },
});
