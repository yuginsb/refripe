// Public page: conditions générales d'utilisation.
import { LEGAL_UPDATED, TERMS_MD } from '@/content/legal';
import { LegalPage } from '@/features/legal/LegalPage';

export default function Route() {
  return <LegalPage title="Conditions générales d'utilisation" updated={LEGAL_UPDATED} md={TERMS_MD}
    description="Les règles de ReFripe : compte, vente, achat protégé, livraison, litiges." />;
}
