// Public page: centre d'aide (acheter, vendre, paiement et livraison, confiance et sécurité).
import { HELP_MD } from '@/content/pages';
import { LegalPage } from '@/features/legal/LegalPage';

export default function Route() {
  return <LegalPage title="Centre d'aide" md={HELP_MD}
    description="Acheter, vendre, payer avec Wave, se faire livrer et rester en sécurité sur ReFripe." />;
}
