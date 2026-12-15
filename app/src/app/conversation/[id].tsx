// OWNER: TRANSACTIONS (docs/APP-AGENTS.md).
import { ConversationScreen } from '@/features/messages/ConversationScreen';
import { withRouteRef } from '@/lib/routeRef';

export default withRouteRef('conversation', 'id', ConversationScreen);
