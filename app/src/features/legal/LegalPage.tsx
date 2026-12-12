// Legal pages (CGU, confidentialité): a small markdown reader for the texts of content/legal.ts.
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, space } from '@/theme/tokens';
import { Screen, Text, WebFooter, useWideWeb } from '@/ui';

type Block =
  | { kind: 'h'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'table'; rows: string[][] };

function parse(md: string): Block[] {
  const out: Block[] = [];
  for (const chunk of md.split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines[0].startsWith('## ')) out.push({ kind: 'h', text: lines[0].slice(3) });
    else if (lines[0].startsWith('|')) {
      const rows = lines.filter((l) => !/^\|\s*-/.test(l)).map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      out.push({ kind: 'table', rows });
    } else if (lines[0].startsWith('- ')) out.push({ kind: 'ul', items: lines.map((l) => l.replace(/^- /, '')) });
    else if (/^\d+\. /.test(lines[0])) out.push({ kind: 'ol', items: lines.map((l) => l.replace(/^\d+\. /, '')) });
    else out.push({ kind: 'p', text: lines.join(' ') });
  }
  return out;
}

/** **bold** and [text](url) inside a line. */
function Inline({ text }: { text: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const parts: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1]) parts.push(<Text key={k++} style={{ fontFamily: fonts.semibold, color: c.text }}>{m[1]}</Text>);
    else {
      const href = m[3];
      parts.push(
        <Text key={k++} style={{ color: c.accentText, textDecorationLine: 'underline' }}
          onPress={() => (href.startsWith('/') ? router.push(href as never) : void Linking.openURL(href))}>{m[2]}</Text>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/** « Confiance et sécurité » → « confiance-et-securite » (anchor of a heading). */
export const slug = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function LegalPage({ title, updated, md, description, children }: { title: string; updated?: string; md: string; description: string; children?: ReactNode }) {
  const { c } = useTheme();
  // Web: open on the section named in the address (#acheter, #parametres…).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location.hash) return undefined;
    const id = decodeURIComponent(window.location.hash.slice(1));
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 300);
    return () => clearTimeout(t);
  }, []);
  const wide = useWideWeb();
  const blocks = parse(md);
  return (
    <Screen edges={['bottom']} wide>
      <Head>
        <title>{`${title} | ReFripe`}</title>
        <meta name="description" content={description} />
      </Head>
      <View style={{ gap: space.lg, paddingVertical: space.lg, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: wide ? 30 : 24, lineHeight: wide ? 38 : 31, color: c.text }}>{title}</Text>
          {updated ? <Text variant="footnote" tone="dim">Mis à jour le {updated}</Text> : null}
        </View>
        {blocks.map((b, i) => {
          switch (b.kind) {
            case 'h':
              return <Text key={i} nativeID={slug(b.text)} variant="title3" style={{ marginTop: space.md }}>{b.text}</Text>;
            case 'p':
              return <Text key={i} variant="body" style={styles.p}><Inline text={b.text} /></Text>;
            case 'ul':
            case 'ol':
              return (
                <View key={i} style={{ gap: 8 }}>
                  {b.items.map((it, j) => (
                    <View key={j} style={{ flexDirection: 'row', gap: 10 }}>
                      <Text variant="body" tone="dim" style={{ width: 18 }}>{b.kind === 'ol' ? `${j + 1}.` : '–'}</Text>
                      <Text variant="body" style={[styles.p, { flex: 1 }]}><Inline text={it} /></Text>
                    </View>
                  ))}
                </View>
              );
            case 'table': {
              const [head, ...rows] = b.rows;
              // Large screens: a real table. Phones: one block per row, each value under its column name.
              return wide ? (
                <View key={i} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
                  {b.rows.map((r, j) => (
                    <View key={j} style={[styles.tr, { borderBottomColor: c.line, flexDirection: 'row' }]}>
                      {r.map((cell, k) => (
                        <Text key={k} variant={j === 0 ? 'subheadline' : 'callout'} tone={j === 0 ? 'dim' : 'default'}
                          style={[{ flex: k === 0 ? 0.8 : 1.2 }, j === 0 && { fontFamily: fonts.medium }]}>
                          <Inline text={cell} />
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              ) : (
                <View key={i} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
                  {rows.map((r, j) => (
                    <View key={j} style={[styles.tr, { borderBottomColor: c.line, gap: 6 }]}>
                      <Text variant="headline"><Inline text={r[0]} /></Text>
                      {r.slice(1).map((cell, k) => (
                        <Text key={k} variant="callout" style={{ lineHeight: 21 }}>
                          <Text variant="callout" tone="dim">{head[k + 1]} : </Text><Inline text={cell} />
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              );
            }
          }
        })}
        {children}
      </View>
      <WebFooter />
    </Screen>
  );
}

const styles = StyleSheet.create({
  p: { lineHeight: 23 },
  tr: { gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
