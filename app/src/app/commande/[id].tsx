// OWNER: TRANSACTIONS (docs/APP-AGENTS.md).
import { OrderScreen } from '@/features/transactions/OrderScreen';
import { withRouteRef } from '@/lib/routeRef';

export default withRouteRef('order', 'id', OrderScreen);
