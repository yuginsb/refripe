import { Tabs, usePathname } from 'expo-router';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { useUnreadCounts } from '@/features/messages/unread';
import { BackButton, Icon, type IconName, PIN_ORANGE, useWideWeb } from '@/ui';

/** Accueil · Favoris · Vendre (+) · Messages · Profil — same bar on iOS, Android and web. */
export default function TabLayout() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWideWeb();
  const pathname = usePathname();
  const unread = useUnreadCounts();
  const icon = (on: IconName, off: IconName) =>
    function TabIcon({ focused, color }: { focused: boolean; color: unknown }) {
      return <Icon name={focused ? on : off} size={24} color={String(color)} />;
    };
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accentText,
        tabBarInactiveTintColor: c.textDim,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 10 },
        tabBarStyle: wide ? { display: 'none' } : {
          backgroundColor: c.paper,
          borderTopColor: c.line,
          height: 56 + (Platform.OS === 'web' ? 8 : insets.bottom),
          paddingTop: 6,
        },
        sceneStyle: { backgroundColor: c.paper },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icon('home', 'home-outline'), tabBarButtonTestID: 'tab.accueil' }} />
      <Tabs.Screen name="favoris" options={{ title: 'Favoris', tabBarIcon: icon('heart', 'heart-outline'), tabBarButtonTestID: 'tab.favoris' }} />
      <Tabs.Screen
        name="vendre"
        options={{
          title: 'Vendre',
          tabBarButtonTestID: 'tab.vendre',
          tabBarIcon: () => (
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="add" size={20} color={c.onAccent} />
            </View>
          ),
        }}
      />
      <Tabs.Screen name="messages" options={{ title: 'Messages', tabBarIcon: icon('chatbubble', 'chatbubble-outline'), tabBarButtonTestID: 'tab.messages',
        tabBarBadge: unread.messages > 0 ? (unread.messages > 9 ? '9+' : unread.messages) : undefined,
        tabBarBadgeStyle: { backgroundColor: PIN_ORANGE, color: '#FFFFFF', fontFamily: fonts.medium, fontSize: 10 } }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icon('person', 'person-outline'), tabBarButtonTestID: 'tab.profil' }} />
    </Tabs>
    {/* Large web screens have no tab bar: Favoris, Vendre, Messages and Profil get the same back
        arrow as the other pages (Réglages…), at the same place. */}
    {wide && pathname !== '/' && pathname !== '/favoris' ? <View style={{ position: 'absolute', left: 20, top: 10 }}><BackButton testID="tabs.back" /></View> : null}
    </View>
  );
}
