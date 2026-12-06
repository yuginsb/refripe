// OWNER: COMPTE (docs/APP-AGENTS.md).
import { withAccount } from '@/features/guest/GuestGate';
import { ProfileScreen } from '@/features/profile/ProfileScreen';

export default withAccount('profil', ProfileScreen);
