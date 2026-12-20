// Notifications push (appli iPhone/Android) : à la connexion, on demande l'autorisation et on
// enregistre le jeton Expo de l'appareil ; la base envoie ensuite chaque notification ReFripe
// (vente, message, paiement…) à Expo, même appli fermée. Un appui ouvre l'écran concerné.
// Rien sur le site (les notifications restent dans l'onglet Notifications).
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { repo } from '@/api';

const NATIVE = Platform.OS === 'ios' || Platform.OS === 'android';
let currentToken: string | null = null;

async function deviceToken(): Promise<string | null> {
  if (Platform.OS === 'android') {
    // Sans canal, Android n'affiche pas la demande d'autorisation.
    await Notifications.setNotificationChannelAsync('default', {
      // eslint-disable-next-line import/namespace -- enum ré-exporté par expo-notifications (faux positif)
      name: 'ReFripe', importance: Notifications.AndroidImportance.HIGH, lightColor: '#7FA384',
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** Enregistre l'appareil pour le membre connecté (une fois par session). */
export function usePushRegistration(userId: string | null) {
  useEffect(() => {
    if (!NATIVE || !userId) return;
    let live = true;
    deviceToken()
      .then(async (token) => {
        if (!live || !token) return;
        currentToken = token;
        await repo.registerPushToken(token, Platform.OS as 'ios' | 'android');
      })
      .catch(() => { /* pas de push : l'onglet Notifications reste là */ });
    return () => { live = false; };
  }, [userId]);
}

/** À la déconnexion : cet appareil ne reçoit plus les notifications du compte. */
export async function forgetPushToken() {
  if (!NATIVE || !currentToken) return;
  const t = currentToken;
  currentToken = null;
  await repo.unregisterPushToken(t).catch(() => {});
}

/** Appui sur une notification (appli ouverte, en fond, ou lancée par l'appui) : ouvrir l'écran. */
export function usePushTapRouting(ready: boolean) {
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!NATIVE || !ready || !last) return;
    if (last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const path = last.notification.request.content.data?.path;
    if (typeof path === 'string' && path.startsWith('/')) router.push(path as Href);
  }, [last, ready]);
}
