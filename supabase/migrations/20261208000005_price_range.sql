-- ReFripe v4.5 (suite) : budget en plages (« 2 000 à 5 000 F »…)
-- Ajoute un prix minimum facultatif, p_price_min, en DERNIER paramètre (défaut null) de
-- private.search_base, public.search_listings et public.search_facets : les appels existants
-- restent valides. Les corps actuels sont repris tels quels (pg_get_functiondef) puis modifiés.
do $mig$
declare
  base_sig constant text := 'private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text)';
  list_sig constant text := 'public.search_listings(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer, integer)';
  facet_sig constant text := 'public.search_facets(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean)';
  d_base text;
  d_list text;
  d_facet text;
  n int;
begin
  d_base := pg_get_functiondef(base_sig::regprocedure);
  d_list := pg_get_functiondef(list_sig::regprocedure);
  d_facet := pg_get_functiondef(facet_sig::regprocedure);

  -- search_base : nouveau paramètre + condition
  d_base := regexp_replace(d_base, 'p_skip text DEFAULT NULL::text\)', 'p_skip text DEFAULT NULL::text, p_price_min integer DEFAULT NULL::integer)');
  d_base := replace(d_base, 'and (p_price_max is null or lp.price <= p_price_max)',
    'and (p_price_max is null or lp.price <= p_price_max)
     and (p_price_min is null or lp.price >= p_price_min)');
  if d_base !~ 'p_price_min integer DEFAULT' or d_base !~ 'lp.price >= p_price_min' then
    raise exception 'search_base: texte attendu introuvable';
  end if;

  -- search_listings : nouveau paramètre, transmis à search_base
  d_list := regexp_replace(d_list, 'p_offset integer DEFAULT 0\)', 'p_offset integer DEFAULT 0, p_price_min integer DEFAULT NULL::integer)');
  d_list := replace(d_list, 'p_price_max, p_conditions, p_negotiable_only)',
    'p_price_max, p_conditions, p_negotiable_only, p_price_min => p_price_min)');
  if d_list !~ 'p_price_min integer DEFAULT' or d_list !~ 'p_price_min => p_price_min' then
    raise exception 'search_listings: texte attendu introuvable';
  end if;

  -- search_facets : nouveau paramètre, transmis aux 5 appels
  d_facet := regexp_replace(d_facet, 'p_negotiable_only boolean DEFAULT NULL::boolean\)', 'p_negotiable_only boolean DEFAULT NULL::boolean, p_price_min integer DEFAULT NULL::integer)');
  d_facet := replace(d_facet, 'p_price_max, p_conditions, p_negotiable_only)',
    'p_price_max, p_conditions, p_negotiable_only, p_price_min => p_price_min)');
  d_facet := regexp_replace(d_facet, 'p_price_max, p_conditions, p_negotiable_only, (''[a-z_]+'')\)',
    'p_price_max, p_conditions, p_negotiable_only, \1, p_price_min => p_price_min)', 'g');
  select count(*) into n from regexp_matches(d_facet, 'p_price_min => p_price_min', 'g');
  if n <> 5 then
    raise exception 'search_facets: % appels modifiés au lieu de 5', n;
  end if;

  execute format('drop function %s', list_sig);
  execute format('drop function %s', facet_sig);
  execute format('drop function %s', base_sig);
  execute d_base;
  execute d_list;
  execute d_facet;
end
$mig$;

revoke all on function private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer) from public, anon, authenticated;
grant execute on function public.search_listings(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer, integer, integer) to anon, authenticated, service_role;
grant execute on function public.search_facets(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, integer) to anon, authenticated, service_role;

comment on function private.search_base(text, public.gender, public.item_type[], text[], text[], integer, public.item_condition[], boolean, text, integer) is
  'Annonces visibles (en vente, ou payées en attente de réception) correspondant aux filtres, sauf la dimension p_skip : sert aux facettes. Budget: p_price_min ≤ prix ≤ p_price_max.';
