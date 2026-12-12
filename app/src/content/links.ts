// Links shown in the web footer. Leave `url` empty until the account or the store page exists:
// the item then shows as « bientôt » and is not clickable.
import type { IconName } from '@/ui/Icon';

export const APP_LINKS: { key: string; store: string; line1: string; icon: IconName; url: string }[] = [
  { key: 'ios', store: 'App Store', line1: 'Télécharger dans', icon: 'logo-apple', url: '' },
  { key: 'android', store: 'Google Play', line1: 'Disponible sur', icon: 'logo-google-playstore', url: '' },
];

export const SOCIAL_LINKS: { key: string; label: string; icon: IconName; url: string }[] = [
  { key: 'instagram', label: 'Instagram', icon: 'logo-instagram', url: '' },
  { key: 'tiktok', label: 'TikTok', icon: 'logo-tiktok', url: '' },
  { key: 'facebook', label: 'Facebook', icon: 'logo-facebook', url: '' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'logo-whatsapp', url: '' },
];
