// OWNER: TRANSACTIONS (docs/APP-AGENTS.md).
import { DisputeScreen } from '@/features/transactions/DisputeScreen';
import { withRouteRef } from '@/lib/routeRef';

export default withRouteRef('order', 'orderId', DisputeScreen);
