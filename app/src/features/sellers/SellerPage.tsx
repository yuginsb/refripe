// Page vendeurs (refripe.ci/vendeurs) : ce qu'on gagne à vendre ici, en trois étapes, avant de demander un compte.
// Les chiffres viennent des réglages du serveur : si la commission change, la page change toute seule.
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { Linking, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { SOCIAL_LINKS } from '@/content/links';
import { requestNewSale } from '@/features/selling/newSale';
import { fcfa, sellerNet } from '@/lib/money';
import { useLoad } from '@/lib/useLoad';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, Screen, Text, WebFooter, useWideWeb } from '@/ui';

const EXAMPLE = 5000;
const pct = (r: number) => `${Math.round(r * 1000) / 10} %`.replace('.', ',');

export function SellerPage() {
  const { c } = useTheme();
  const wide = useWideWeb();
  const router = useRouter();
  const ask = useAskSignIn();
  const { status } = useSession();
  const { data: cfg, error } = useLoad(() => repo.config(), []);
  const free = cfg?.commissionRate === 0;
  const hours = cfg?.escrowHours ?? 72;

  const start = () => {
    if (status !== 'ready') { ask('signup', '/vendre'); return; }
    requestNewSale();
    router.navigate('/vendre');
  };
  const whatsapp = SOCIAL_LINKS.find((x) => x.key === 'whatsapp')?.url;
  const help = () => void Linking.openURL(whatsapp || `mailto:contact@refripe.ci?subject=${encodeURIComponent('Je veux vendre sur ReFripe')}`);
  const cta = status === 'ready' ? 'Publier un article' : 'Commencer à vendre';

  const steps = [
    { title: 'Crée ton compte', text: 'Avec Google, Apple ou ton e-mail. Ton prénom, ton numéro et ta commune suffisent.' },
    { title: 'Publie tes articles', text: `Au moins ${cfg?.minPhotos ?? 2} photos, la taille, l’état et ton prix. L’équipe relit tes premières annonces avant de les afficher.` },
    { title: 'Remets l’article, reçois ton argent', text: `En main propre ou par coursier. Tu es payé quand l’acheteur confirme la réception, ou ${hours} h après la remise s’il ne signale rien.` },
  ];
  const gains = [
    { title: 'L’acheteur paie avant la remise', text: 'ReFripe garde l’argent jusqu’à la réception. Tu ne te déplaces pas pour un article qui n’est pas payé.' },
    { title: 'Ton numéro reste privé', text: 'Les questions et les rendez-vous passent par la messagerie de l’annonce.' },
    { title: 'Un lien par article', text: 'Mets-le dans ton statut WhatsApp ou ta bio TikTok : on achète directement depuis l’annonce.' },
  ];
  const questions = [
    {
      title: 'Combien ça coûte ?',
      text: !cfg ? 'Publier est gratuit. La commission éventuelle est affichée avant que tu publies.'
        : `Publier est gratuit. ${free ? 'ReFripe ne prend aucune commission aux vendeurs pour le moment.' : `ReFripe prend ${pct(cfg.commissionRate)} sur le prix de vente, affichés avant que tu publies.`}${cfg.buyerFeeRate > 0 ? ` L’acheteur, lui, paie des frais de protection de ${pct(cfg.buyerFeeRate)}${cfg.buyerFeeMin > 0 ? `, ${fcfa(cfg.buyerFeeMin)} minimum` : ''}.` : ''}`,
    },
    { title: 'Qu’est-ce que je peux vendre ?', text: 'Vêtements, chaussures, sacs, accessoires, pagnes, livres et jouets d’occasion qui t’appartiennent. Pas de contrefaçon.' },
    { title: 'Je n’ai pas le temps de créer les annonces', text: 'Écris-nous avec tes photos, tes prix et les tailles : on prépare tes premières annonces avec toi.' },
  ];

  return (
    <Screen wide edges={['bottom']}>
      <Head>
        <title>Vendre sur ReFripe, la fripe en ligne à Abidjan</title>
        <meta name="description" content="Vends tes vêtements de seconde main à Abidjan : l’acheteur paie avant la remise et tu reçois ton argent par Mobile Money." />
      </Head>
      <View testID="sellers.page" style={[styles.page, { paddingVertical: wide ? 56 : space.xl, gap: wide ? 64 : 44 }]}>
        <View style={[styles.lead, wide && { flexDirection: 'row', alignItems: 'center', gap: 64 }]}>
          <View style={[{ gap: space.lg }, wide && { flex: 1.25 }]}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, color: c.text, fontSize: wide ? 42 : 30, lineHeight: wide ? 52 : 39 }}>
              Vends ta fripe à Abidjan, <Text style={{ fontFamily: fonts.bold, color: c.accentText, fontSize: wide ? 42 : 30, lineHeight: wide ? 52 : 39 }}>{free ? 'garde tout le prix.' : cfg || error ? 'avec un paiement protégé.' : ' '}</Text>
            </Text>
            <Text style={{ fontFamily: fonts.regular, color: c.textDim, fontSize: wide ? 18 : 16, lineHeight: wide ? 28 : 25 }}>
              L’acheteur paie avant la remise. Tu reçois l’argent sur ton Mobile Money une fois l’article reçu.
              {free ? ' Aucune commission pour les vendeurs pendant le pré-lancement.' : ''}
            </Text>
            <View style={[styles.ctas, wide && { flexDirection: 'row' }]}>
              <Button testID="sellers.start" title={cta} onPress={start} />
              <Button testID="sellers.help" title="Me faire aider" kind="secondary" onPress={help} />
            </View>
          </View>
          {cfg ? <Receipt rate={cfg.commissionRate} wide={wide} /> : wide ? <View style={{ flex: 1 }} /> : null}
        </View>

        <Block title="Comment ça se passe" items={steps} numbered wide={wide} />
        <Block title="Ce que ça change pour toi" items={gains} wide={wide} />
        <Block title="Tes questions" items={questions} wide={wide} />

        <View style={{ gap: space.md, alignItems: 'flex-start' }}>
          <Text variant="title">Prêt à vendre ton premier article ?</Text>
          <View style={[styles.ctas, wide && { flexDirection: 'row' }]}>
            <Button testID="sellers.start2" title={cta} onPress={start} />
            <Button title="Me faire aider" kind="secondary" onPress={help} />
          </View>
        </View>
      </View>
      <WebFooter />
    </Screen>
  );
}

/** Le calcul d'une vente, comme un reçu : c'est la réponse à « combien il me reste ? ». */
function Receipt({ rate, wide }: { rate: number; wide: boolean }) {
  const { c } = useTheme();
  const { commission, net } = sellerNet(EXAMPLE, rate);
  const line = (label: string, value: string) => (
    <View style={styles.line}>
      <Text variant="body" tone="dim" style={{ flex: 1 }}>{label}</Text>
      <Text variant="body" style={styles.num}>{value}</Text>
    </View>
  );
  return (
    <View testID="sellers.receipt" style={[styles.receipt, { backgroundColor: c.paperDim }, wide && { flex: 1 }]}>
      <Text variant="footnote" tone="dim">Exemple : une robe à {fcfa(EXAMPLE)}</Text>
      {line('Prix de vente', fcfa(EXAMPLE))}
      {line(`Commission ReFripe, ${pct(rate)}`, commission ? `− ${fcfa(commission)}` : fcfa(0))}
      <View style={[styles.line, styles.total, { borderTopColor: c.lineStrong }]}>
        <Text variant="headline" style={{ flex: 1 }}>Tu reçois</Text>
        <Text testID="sellers.net" variant="priceLarge" tone="money">{fcfa(net)}</Text>
      </View>
    </View>
  );
}

function Block({ title, items, numbered, wide }: { title: string; items: { title: string; text: string }[]; numbered?: boolean; wide: boolean }) {
  const { c } = useTheme();
  return (
    <View style={wide ? { flexDirection: 'row', gap: 64 } : { gap: space.sm }}>
      <Text variant="title" accessibilityRole="header" style={wide ? { width: 260 } : undefined}>{title}</Text>
      <View style={wide ? { flex: 1 } : undefined}>
        {items.map((x, i) => (
          <View key={x.title} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }, i === 0 && wide && { paddingTop: 4 }]}>
            {numbered ? <Text variant="title" tone="accent" style={{ width: 24 }}>{i + 1}</Text> : null}
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="title3">{x.title}</Text>
              <Text variant="body" tone="dim" style={{ lineHeight: 23, maxWidth: 620 }}>{x.text}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
  lead: { gap: space.xxl },
  ctas: { gap: 10, alignSelf: 'stretch' },
  receipt: { borderRadius: radius.lg, padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  total: { borderTopWidth: 1, paddingTop: space.md },
  num: { fontVariant: ['tabular-nums'] },
  item: { flexDirection: 'row', gap: space.lg, paddingVertical: space.lg },
});
