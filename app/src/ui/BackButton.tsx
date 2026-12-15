// Web header back arrow, always shown (the default one disappears after a reload or when a page is
// opened from a link, because the history is empty). No history: goes to the home page.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from './Icon';
import { useWebLayout } from './TopNav';

export function BackButton({ testID = 'header.back' }: { testID?: string }) {
  const router = useRouter();
  // Aligné sur le logo de la barre du haut (grand écran), un peu détaché du bord sur téléphone.
  const { wide, gutter } = useWebLayout();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel="Retour" hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={[styles.btn, { marginLeft: wide ? Math.max(0, gutter - 26) : 2 }]}>
      <Icon name="arrow-back" size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
});
