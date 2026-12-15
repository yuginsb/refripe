// OWNER: TRANSACTIONS (docs/APP-AGENTS.md).
import { PaymentScreen } from '@/features/transactions/PaymentScreen';
import { withRouteRef } from '@/lib/routeRef';

export default withRouteRef('listing', 'listingId', PaymentScreen);
