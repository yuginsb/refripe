// OWNER: COMPTE (docs/APP-AGENTS.md). Vendre: 3-step sell flow with a saved draft.
import { withAccount } from '@/features/guest/GuestGate';
import { SellFlow } from '@/features/selling/SellFlow';

export default withAccount('vendre', SellFlow);
