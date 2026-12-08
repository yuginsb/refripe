-- ReFripe v4.4 (suite) : fil d'annonces
-- 1. Un article en cours de vente (commande payée, statut « reserved ») ou vendu ne s'affiche plus
--    dans les recherches : seulement les annonces « active ».
-- 2. Mes propres annonces apparaissent aussi dans mon fil (l'app les marque « Ton article »).
do $mig$
declare
  def text;
begin
  def := pg_get_functiondef('private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text)'::regprocedure);
  def := replace(def, $s$where lp.status in ('active', 'reserved')
     and lp.seller_id is distinct from (select auth.uid())$s$, $s$where lp.status = 'active'$s$);
  if def !~ $s$where lp.status = 'active'$s$ then
    raise exception 'search_base: texte attendu introuvable';
  end if;
  execute def;
end
$mig$;

comment on function private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text) is
  'Annonces actives correspondant aux filtres (mes annonces comprises), sauf la dimension p_skip : sert aux facettes.';
