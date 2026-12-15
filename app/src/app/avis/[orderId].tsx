// OWNER: TRANSACTIONS (docs/APP-AGENTS.md).
import { ReviewScreen } from '@/features/transactions/ReviewScreen';
import { withRouteRef } from '@/lib/routeRef';

export default withRouteRef('order', 'orderId', ReviewScreen);
