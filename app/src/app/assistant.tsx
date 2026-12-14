// Assistant ReFripe en plein écran (téléphone ; sur grand écran, il s'ouvre aussi en panneau).
import Head from 'expo-router/head';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { AssistantChat } from '@/features/assistant/AssistantChat';
import { useTheme } from '@/theme/ThemeProvider';
import { useWideWeb } from '@/ui';

export default function Route() {
  const { c } = useTheme();
  const wide = useWideWeb();
  return (
    <>
      <Head><title>Assistant ReFripe</title></Head>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <View style={{ flex: 1, width: '100%', maxWidth: wide ? 640 : undefined, alignSelf: 'center' }}>
          <AssistantChat />
        </View>
      </KeyboardAvoidingView>
    </>
  );
}
