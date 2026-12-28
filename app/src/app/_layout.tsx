import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Inter_400Regular, Inter_500Medium } from '@expo-google-fonts/inter';
import { Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { Unbounded_900Black } from '@expo-google-fonts/unbounded';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavThemeProvider, useRouter, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useSession } from '@/auth/AuthProvider';
import { usePushRegistration, usePushTapRouting } from '@/features/notifications/push';
import { AssistantLauncher } from '@/features/assistant/AssistantLauncher';
import { GUEST_BROWSING, takeReturnPath } from '@/auth/guest';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { BackButton, DialogHost, ToastProvider, TopNav, useWideWeb } from '@/ui';
import { Platform, View } from 'react-native';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded] = useFonts({
    DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold, Unbounded_900Black,
    Inter_400Regular, Inter_500Medium, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold,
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
  const { status, userId } = useSession();
  const wide = useWideWeb();
  // Push (appli) : enregistrer l'appareil du membre connecté, ouvrir l'écran d'une notification touchée.
  usePushRegistration(status === 'ready' ? userId : null);
  usePushTapRouting(status === 'ready');
  useEffect(() => { if (status !== 'loading') SplashScreen.hideAsync().catch(() => {}); }, [status]);
  // After a sign-in started from a page (guest on the web), go back to that page.
  const router = useRouter();
  useEffect(() => {
    if (status !== 'ready') return undefined;
    const back = takeReturnPath();
    if (!back) return undefined;
    const t = setTimeout(() => router.navigate(back as Href), 0);
    return () => clearTimeout(t);
  }, [status, router]);
  if (status === 'loading') return null;

  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: c.paper, card: c.paper, text: c.text, border: c.line, primary: c.accent } };
  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {Platform.OS === 'web' ? <DialogHost /> : null}
      <View style={{ flex: 1, backgroundColor: c.paper }}>
      {wide && status !== 'needsProfile' ? <TopNav /> : null}
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.paper },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 16, color: c.text },
          headerBackButtonDisplayMode: 'minimal',
          // Web: a back arrow on every page, even with no history (reload, shared link).
          ...(Platform.OS === 'web' ? { headerLeft: () => <BackButton /> } : null),
          contentStyle: { backgroundColor: c.paper },
        }}>
        <Stack.Protected guard={status === 'needsProfile'}>
          <Stack.Screen name="(auth)/profil" options={{ title: 'Votre profil', headerBackVisible: false, headerLeft: () => null }} />
        </Stack.Protected>
        {/* Web: the catalogue is the home page, with or without an account (see auth/guest.ts). */}
        <Stack.Protected guard={status === 'ready' || (GUEST_BROWSING && status === 'signedOut')}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="filtres" options={{ presentation: 'modal', title: 'Filtres' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)/connexion" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'}>
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="conversation/[id]" options={{ title: '' }} />
          <Stack.Screen name="offre/[listingId]" options={{ presentation: 'modal', title: 'Faire une offre' }} />
          <Stack.Screen name="offres/[listingId]" options={{ title: 'Offres reçues' }} />
          <Stack.Screen name="paiement/[listingId]" options={{ title: 'Paiement' }} />
          <Stack.Screen name="commande/[id]" options={{ title: 'Commande' }} />
          <Stack.Screen name="litige/[orderId]" options={{ presentation: 'modal', title: 'Un problème ?' }} />
          <Stack.Screen name="avis/[orderId]" options={{ presentation: 'modal', title: 'Votre avis' }} />
          <Stack.Screen name="achats" options={{ title: 'Mes achats' }} />
          <Stack.Screen name="ventes" options={{ title: 'Mes ventes' }} />
          <Stack.Screen name="stats" options={{ title: 'Statistiques' }} />
          <Stack.Screen name="reglages" options={{ title: 'Réglages' }} />
          <Stack.Screen name="modifier-profil" options={{ title: 'Modifier le profil' }} />
          <Stack.Screen name="bloques" options={{ title: 'Membres bloqués' }} />
          <Stack.Screen name="mes-annonces" options={{ title: 'Mon dressing' }} />
          <Stack.Screen name="parrainage" options={{ title: 'Parrainage' }} />
          <Stack.Screen name="sanctions" options={{ title: 'Avertissements et sanctions' }} />
          {/* Back-office: every screen checks the staff role, and every admin_* call is checked server-side. */}
          <Stack.Screen name="admin/index" options={{ title: 'Espace équipe' }} />
          <Stack.Screen name="admin/moderation" options={{ title: 'Modération' }} />
          <Stack.Screen name="admin/membres" options={{ title: 'Membres' }} />
          <Stack.Screen name="admin/contestations" options={{ title: 'Contestations' }} />
          <Stack.Screen name="admin/litiges" options={{ title: 'Litiges' }} />
          <Stack.Screen name="admin/versements" options={{ title: 'Versements' }} />
          <Stack.Screen name="admin/reglages" options={{ title: 'Réglages' }} />
          <Stack.Screen name="admin/journal" options={{ title: 'Journal' }} />
        </Stack.Protected>
        {/* Public pages (shared on WhatsApp): readable without an account; actions ask to sign in. */}
        <Stack.Protected guard={status === 'ready' || status === 'signedOut'}>
          <Stack.Screen name="annonce/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="membre/[id]" options={{ title: '' }} />
          <Stack.Screen name="vendeurs" options={{ title: 'Vendre sur ReFripe' }} />
          <Stack.Screen name="comment-ca-marche" options={{ title: 'Comment ça marche' }} />
          <Stack.Screen name="cgu" options={{ title: 'Conditions d’utilisation' }} />
          <Stack.Screen name="cookies" options={{ title: 'Cookies' }} />
          <Stack.Screen name="aide" options={{ title: 'Aide' }} />
          <Stack.Screen name="assistant" options={{ title: 'Assistant' }} />
          <Stack.Screen name="a-propos" options={{ title: 'À propos' }} />
          <Stack.Screen name="confidentialite" options={{ title: 'Confidentialité' }} />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ title: 'Introuvable' }} />
      </Stack>
      {Platform.OS === 'web' && status !== 'needsProfile' ? <AssistantLauncher /> : null}
      </View>
    </NavThemeProvider>
  );
}
