// Public page: conditions générales d'utilisation.
import { TERMS_MD, TERMS_UPDATED } from '@/content/legal';
import { LegalPage } from '@/features/legal/LegalPage';

export default function Route() {
  return <LegalPage title="Conditions générales d'utilisation" updated={TERMS_UPDATED} md={TERMS_MD}
    description="Les règles de ReFripe : compte, vente, achat protégé, livraison, litiges." />;
}
