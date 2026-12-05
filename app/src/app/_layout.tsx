import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Newsreader_600SemiBold } from '@expo-google-fonts/newsreader';
import { Unbounded_900Black } from '@expo-google-fonts/unbounded';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useSession } from '@/auth/AuthProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { ToastProvider, TopNav, useWideWeb } from '@/ui';
import { View } from 'react-native';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded] = useFonts({
    DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold, Newsreader_600SemiBold, Unbounded_900Black,
  });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <RootStack />
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootStack() {
  const { c, dark } = useTheme();
  const { status } = useSession();
  const wide = useWideWeb();
  useEffect(() => { if (status !== 'loading') SplashScreen.hideAsync().catch(() => {}); }, [status]);
  if (status === 'loading') return null;

  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: c.paper, card: c.paper, text: c.text, border: c.line, primary: c.accent } };
  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: c.paper }}>
      {wide && status !== 'needsProfile' ? <TopNav /> : null}
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.paper },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 16, color: c.text },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.paper },
        }}>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)/connexion" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsProfile'}>
          <Stack.Screen name="(auth)/profil" options={{ title: 'Ton profil', headerBackVisible: false }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="filtres" options={{ presentation: 'modal', title: 'Filtres' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="conversation/[id]" options={{ title: '' }} />
          <Stack.Screen name="offre/[listingId]" options={{ presentation: 'modal', title: 'Faire une offre' }} />
          <Stack.Screen name="paiement/[listingId]" options={{ title: 'Paiement' }} />
          <Stack.Screen name="commande/[id]" options={{ title: 'Commande' }} />
          <Stack.Screen name="litige/[orderId]" options={{ presentation: 'modal', title: 'Un problème ?' }} />
          <Stack.Screen name="avis/[orderId]" options={{ presentation: 'modal', title: 'Ton avis' }} />
          <Stack.Screen name="achats" options={{ title: 'Mes achats' }} />
          <Stack.Screen name="ventes" options={{ title: 'Mes ventes' }} />
          <Stack.Screen name="stats" options={{ title: 'Statistiques' }} />
          <Stack.Screen name="reglages" options={{ title: 'Réglages' }} />
          <Stack.Screen name="modifier-profil" options={{ title: 'Modifier le profil' }} />
          <Stack.Screen name="bloques" options={{ title: 'Membres bloqués' }} />
          <Stack.Screen name="mes-annonces" options={{ title: 'Mon dressing' }} />
        </Stack.Protected>
        {/* Public pages (shared on WhatsApp): readable without an account; actions ask to sign in. */}
        <Stack.Protected guard={status === 'ready' || status === 'signedOut'}>
          <Stack.Screen name="annonce/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="membre/[id]" options={{ title: '' }} />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ title: 'Introuvable' }} />
      </Stack>
      </View>
    </NavThemeProvider>
  );
}
