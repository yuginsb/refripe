// Public page (web and apps): how buying, selling and the protected payment work.
// Figures (commission, escrow delay, delivery fees) come from the server settings.
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { fcfa } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Icon, type IconName, Screen, Text, WebFooter, useWideWeb } from '@/ui';

type Step = { icon: IconName; title: string; text: string };

export default function CommentCaMarche() {
  const { c } = useTheme();
  const wide = useWideWeb();
  const router = useRouter();
  const ask = useAskSignIn();
  const { status } = useSession();
  const { data: cfg } = useLoad(() => repo.config(), []);
  const pct = (r: number) => `${Math.round(r * 1000) / 10} %`.replace('.', ',');
  const rate = cfg ? pct(cfg.commissionRate) : '...';
  const protection = cfg ? (cfg.buyerFeeRate > 0 ? pct(cfg.buyerFeeRate) : 'Aucun') : '...';
  const hours = cfg?.escrowHours ?? 72;

  const buy: Step[] = [
    { icon: 'search-outline', title: 'Trouvez votre pièce', text: 'Filtrez par taille, commune, état et budget. Pas besoin de compte pour regarder.' },
    { icon: 'chatbubble-outline', title: 'Posez vos questions', text: 'Écrivez au vendeur ou à la vendeuse, ou faites une offre si le prix est négociable.' },
    { icon: 'lock-closed-outline', title: 'Payez en sécurité', text: `Par Mobile Money, sur une page de paiement sécurisée. ReFripe garde le paiement et ne paie le vendeur qu’après votre réception. Les frais de protection (${protection}) s’ajoutent au prix.` },
    { icon: 'checkmark-circle-outline', title: 'Confirmez la réception', text: `Article en main et conforme ? Appuyez sur « J’ai reçu l’article ». Si le vendeur déclare la remise sans votre confirmation, vous avez ${hours} h pour signaler un problème.` },
  ];
  const sell: Step[] = [
    { icon: 'camera-outline', title: 'Photographiez', text: 'Face, dos et un détail, à la lumière du jour. Décrivez les défauts s’il y en a.' },
    { icon: 'pricetag-outline', title: 'Fixez votre prix', text: 'Acceptez ou non les offres, choisissez la main propre, la livraison à domicile ou les deux.' },
    { icon: 'cube-outline', title: 'Remettez l’article', text: 'En main propre ou au coursier qui livre à domicile. L’acheteur confirme la réception d’un simple bouton.' },
    { icon: 'wallet-outline', title: 'Recevez votre argent', text: cfg?.commissionRate === 0 ? 'Sur votre numéro Mobile Money, sans commission ReFripe pour le moment.' : `Sur votre numéro Mobile Money, moins la commission ReFripe de ${rate}.` },
  ];

  return (
    <Screen wide>
      <Head>
        <title>Comment ça marche | ReFripe</title>
        <meta name="description" content="Acheter et vendre de la fripe en Côte d'Ivoire : paiement protégé, le vendeur est payé après la réception, remise en main propre ou livraison à domicile." />
      </Head>
      <View style={{ gap: space.xxl, paddingVertical: space.xl }}>
        <View style={{ gap: space.sm, maxWidth: 680 }}>
          <Text variant="largeTitle">Acheter et vendre sans risque</Text>
          <Text variant="body" tone="dim">ReFripe met en relation des particuliers près de chez vous. Le paiement passe par nous et n&apos;est versé qu&apos;une fois l&apos;article reçu.</Text>
        </View>

        <View style={{ gap: space.md }}>
          <Text variant="title3">Pour acheter</Text>
          <Steps list={buy} wide={wide} />
        </View>
        <View style={{ gap: space.md }}>
          <Text variant="title3">Pour vendre</Text>
          <Steps list={sell} wide={wide} />
        </View>

        <View style={[styles.facts, { backgroundColor: c.paperDim }, wide && { flexDirection: 'row' }]}>
          <Fact label="Commission sur la vente" value={rate} note={cfg?.commissionRate === 0 ? 'Aucune pour le moment' : 'Déduite au moment du versement'} />
          <Fact label="Frais de protection" value={protection}
            note={cfg && cfg.buyerFeeMin > 0 ? `Payés par l'acheteur, ${fcfa(cfg.buyerFeeMin)} minimum` : "Payés par l'acheteur"} />
          <Fact label="Livraison à domicile" value="Selon le vendeur" note="Offerte ou payante, prix affiché avant l'achat" />
          <Fact label="Main propre" value="Gratuit" note="Lieu à convenir avec le vendeur" />
        </View>

        <View style={{ gap: space.sm }}>
          <Text variant="title3">Si quelque chose ne va pas</Text>
          <Text variant="body" tone="dim" style={{ maxWidth: 680 }}>Article différent de l&apos;annonce, jamais remis, abîmé : ouvrez un litige depuis la commande avant de confirmer la réception. Le versement est suspendu pendant que l&apos;équipe vérifie.</Text>
        </View>

        {status !== 'ready' ? (
          <View style={styles.ctas}>
            <Button title="Créer un compte" onPress={() => ask('signup', '/')} />
            <Button title="Voir les articles" kind="secondary" onPress={() => router.navigate('/')} />
          </View>
        ) : null}
      </View>
      <WebFooter />
    </Screen>
  );
}

function Steps({ list, wide }: { list: Step[]; wide: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.steps, wide && { flexDirection: 'row' }]}>
      {list.map((s, i) => (
        <View key={s.title} style={[styles.step, { borderColor: c.line, backgroundColor: c.card }, wide && { flex: 1 }]}>
          <View style={styles.stepHead}>
            <View style={styles.ic}><Icon name={s.icon} size={24} color={c.accentText} /></View>
            <Text variant="footnote" tone="dim">Étape {i + 1}</Text>
          </View>
          <Text variant="headline">{s.title}</Text>
          <Text variant="callout" tone="dim">{s.text}</Text>
        </View>
      ))}
    </View>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <View style={{ flex: 1, gap: 2, minWidth: 140 }}>
      <Text variant="footnote" tone="dim">{label}</Text>
      <Text variant="title3">{value}</Text>
      <Text variant="footnote" tone="dim">{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { gap: space.md },
  step: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.xl, padding: space.lg, gap: 6 },
  stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  ic: { width: 28, paddingTop: 2 },
  facts: { borderRadius: radius.xl, padding: space.xl, gap: space.xl, flexWrap: 'wrap' },
  ctas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
