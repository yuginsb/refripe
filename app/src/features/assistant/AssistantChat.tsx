// Assistant ReFripe : la discussion (panneau du site et écran /assistant).
// 1. La base locale (engine.ts) répond tout de suite, sans réseau.
// 2. Sinon, pour une membre connectée : l'Edge Function `assistant` (quota par jour).
// 3. Sinon : questions proches + l'équipe (WhatsApp, ou e-mail tant qu'aucun numéro n'est renseigné).
import { useRouter, type Href } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';

import { repo } from '@/api';
import { RepoError } from '@/api/repository';
import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { HELP_BY_WHATSAPP, HELP_URL } from '@/features/profile/constants';
import { DEMO } from '@/lib/config';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Icon, Text } from '@/ui';

import { reply } from './engine';
import { ANSWERS, STARTERS, fillFees, type Answer, type FeeValues } from './knowledge';

type MeMsg = { from: 'me'; text: string };
type BotMsg = { from: 'bot'; text: string; link?: Answer['link']; chips?: Answer[]; whatsapp?: boolean; login?: boolean };
type Msg = (MeMsg | BotMsg) & { id: number };

const pct = (x: number) => `${String(Math.round(x * 1000) / 10).replace('.', ',')} %`;

let nextId = 1;

export function AssistantChat({ onNavigate }: { onNavigate?: () => void }) {
  const { c, dark } = useTheme();
  const router = useRouter();
  const { status, config } = useSession();
  const signedIn = status === 'ready';
  const askSignIn = useAskSignIn();
  const fees: FeeValues = useMemo(() => ({
    commission: pct(config?.commissionRate ?? 0.05), fee: pct(config?.buyerFeeRate ?? 0.03),
    feeMin: `${config?.buyerFeeMin ?? 150} FCFA`, escrow: `${config?.escrowHours ?? 72} h`,
  }), [config]);

  const starters = STARTERS.map((id) => ANSWERS.find((a) => a.id === id)).filter((a): a is Answer => !!a);
  const [msgs, setMsgs] = useState<Msg[]>([{
    id: 0, from: 'bot', chips: starters,
    text: "Bonjour ! Je suis l'assistant ReFripe. Posez-moi votre question sur l'achat, la vente, le paiement ou la livraison.",
  }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const push = (m: MeMsg | BotMsg) => setMsgs((xs) => [...xs, { ...m, id: nextId++ }]);

  const go = (href: string) => {
    onNavigate?.();
    router.push(href as Href);
  };

  const ask = async (raw: string, picked?: Answer) => {
    const text = raw.trim();
    if (!text || busy) return;
    setDraft('');
    const history = msgs.slice(1).slice(-6).map((m) => ({ role: m.from === 'me' ? 'user' as const : 'assistant' as const, text: m.text }));
    push({ from: 'me', text });
    const r = picked ? { kind: 'answer' as const, answer: picked, related: [] } : reply(text);
    if (r.kind === 'answer') {
      if (r.answer.id === 'parrainage' && config && !config.referral.enabled) {
        push({ from: 'bot', text: 'Le parrainage est fermé pour le moment.' });
        return;
      }
      push({ from: 'bot', text: fillFees(r.answer.a, fees), link: r.answer.link, chips: r.related.length ? r.related : undefined });
      return;
    }
    if (r.kind === 'smalltalk') {
      push({ from: 'bot', text: r.text });
      return;
    }
    const suggestions = r.suggestions.length ? r.suggestions : starters.slice(0, 3);
    if (!signedIn || DEMO) {
      push({
        from: 'bot', chips: suggestions, whatsapp: true, login: !signedIn && !DEMO,
        text: signedIn || DEMO
          ? "Je n'ai pas trouvé de réponse à cette question. Regardez si l'une de celles-ci vous aide, ou écrivez à l'équipe."
          : "Je n'ai pas trouvé de réponse toute prête. Connectez-vous pour que je cherche plus loin, ou écrivez à l'équipe.",
      });
      return;
    }
    setBusy(true);
    try {
      const { answer } = await repo.askAssistant(text, history);
      push({ from: 'bot', text: answer, whatsapp: true });
    } catch (e) {
      const msg = e instanceof RepoError && e.code !== 'assistant_failed' ? e.message : "Je n'arrive pas à répondre pour l'instant.";
      push({ from: 'bot', text: `${msg} Regardez si l'une de ces questions vous aide, ou écrivez à l'équipe.`, chips: suggestions, whatsapp: true });
    } finally {
      setBusy(false);
    }
  };

  const bubbleBot = { backgroundColor: dark ? c.paperDim : '#F1EFE9' };
  return (
    <View style={{ flex: 1, backgroundColor: c.card }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.list}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled">
        {msgs.map((m) => m.from === 'me' ? (
          <View key={m.id} style={[styles.bubble, styles.me, { backgroundColor: c.accent }]}>
            <Text variant="callout" style={{ color: c.onAccent, lineHeight: 21 }}>{m.text}</Text>
          </View>
        ) : (
          <View key={m.id} style={{ gap: 8, alignSelf: 'stretch' }}>
            <View style={[styles.bubble, styles.bot, bubbleBot]}>
              <Text variant="callout" style={{ lineHeight: 21 }}><Inline text={m.text} onLink={go} /></Text>
            </View>
            {m.link || m.whatsapp || m.login ? (
              <View style={styles.actions}>
                {m.link ? <Action icon="arrow-forward" label={m.link.label} onPress={() => go(m.link!.href)} /> : null}
                {m.login ? <Action icon="person-outline" label="Me connecter" onPress={() => { onNavigate?.(); askSignIn('login'); }} /> : null}
                {m.whatsapp ? <Action icon={HELP_BY_WHATSAPP ? 'logo-whatsapp' : 'mail-outline'} label="Écrire à l'équipe" onPress={() => void Linking.openURL(HELP_URL)} /> : null}
              </View>
            ) : null}
            {m.chips?.length ? (
              <View style={styles.chips}>
                {m.chips.map((a) => (
                  <Pressable key={a.id} accessibilityRole="button" onPress={() => void ask(a.q, a)} disabled={busy}
                    style={({ pressed }) => [styles.chip, { borderColor: c.lineStrong, opacity: pressed ? 0.6 : 1 }]}>
                    <Text variant="footnote" style={{ color: c.accentText }}>{a.q}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ))}
        {busy ? (
          <View style={[styles.bubble, styles.bot, bubbleBot, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
            <ActivityIndicator size="small" color={c.textDim} />
            <Text variant="footnote" tone="dim">Je cherche…</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.composer, { borderTopColor: c.line }]}>
        <TextInput
          value={draft} onChangeText={setDraft} placeholder="Votre question…" placeholderTextColor={c.textDim}
          style={[styles.input, { color: c.text, backgroundColor: c.paperDim, fontFamily: fonts.regular }]}
          onSubmitEditing={() => void ask(draft)} returnKeyType="send" submitBehavior="submit" maxLength={500}
          accessibilityLabel="Votre question" testID="assistant.input"
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Envoyer" onPress={() => void ask(draft)} disabled={!draft.trim() || busy}
          style={[styles.send, { backgroundColor: c.accent, opacity: draft.trim() && !busy ? 1 : 0.4 }]} testID="assistant.send">
          <Icon name="arrow-up" size={18} color={c.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: 'arrow-forward' | 'logo-whatsapp' | 'mail-outline' | 'person-outline'; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.action, { backgroundColor: c.accentTint, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={15} color={c.accentText} />
      <Text variant="footnote" style={{ color: c.accentText, fontFamily: fonts.medium }}>{label}</Text>
    </Pressable>
  );
}

/** **gras** et [lien](/page) dans une réponse. */
function Inline({ text, onLink }: { text: string; onLink: (href: string) => void }) {
  const { c } = useTheme();
  const parts: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1]) parts.push(<Text key={k++} variant="callout" style={{ fontFamily: fonts.semibold }}>{m[1]}</Text>);
    else {
      const href = m[3];
      parts.push(<Text key={k++} variant="callout" style={{ color: c.accentText, textDecorationLine: 'underline' }}
        onPress={() => (href.startsWith('/') ? onLink(href) : void Linking.openURL(href))}>{m[2]}</Text>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

const styles = StyleSheet.create({
  list: { padding: 14, gap: 12, flexGrow: 1 },
  bubble: { maxWidth: '88%', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 14 },
  me: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bot: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.control },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minWidth: 0, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, outlineStyle: 'none' } as object,
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
