// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Seller: offers received on one listing.
import { SellerOffersScreen } from '@/features/transactions/SellerOffersScreen';
import { withRouteRef } from '@/lib/routeRef';

export default withRouteRef('listing', 'listingId', SellerOffersScreen);
