// OWNER: TRANSACTIONS (docs/APP-AGENTS.md).
import { withAccount } from '@/features/guest/GuestGate';
import { MessagesScreen } from '@/features/messages/MessagesScreen';

export default withAccount('messages', MessagesScreen);
