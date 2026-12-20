-- E-mails : reçus (paiement, versement, remboursement) et alertes pour l'équipe.
-- Les déclencheurs déposent un message dans private.email_outbox ; l'Edge Function `send-emails`
-- (Brevo) les met en forme et les envoie. Elle est appelée tout de suite après chaque dépôt
-- (pg_net) et toutes les 5 minutes (reprise des échecs). Sans clé Brevo, les messages attendent.

create extension if not exists pg_net with schema extensions;

create table if not exists private.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,              -- receipt_payment, receipt_payout, receipt_refund, admin_alert
  to_email    text not null,
  payload     jsonb not null default '{}',
  dedupe_key  text unique,                -- un seul reçu par commande et par type
  created_at  timestamptz not null default now(),
  attempts    integer not null default 0,
  last_try_at timestamptz,
  sent_at     timestamptz,
  last_error  text
);
create index if not exists email_outbox_pending_idx on private.email_outbox (created_at) where sent_at is null;

-- Adresse de l'Edge Function (posée par le déploiement, voir backend.yml).
create table if not exists private.runtime (
  key   text primary key,
  value text not null
);

insert into public.app_settings (key, value, description) values
  ('admin_alert_email', '"support@refripe.ci"', 'Adresse qui reçoit les alertes de l’équipe (litige, signalement, versement à faire, photo signalée)')
on conflict (key) do nothing;

-- Appelle send-emails sans attendre la réponse.
create or replace function private.kick_email_sender()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_url text;
begin
  select value into v_url from private.runtime where key = 'functions_url';
  if v_url is null then return; end if;
  if not exists (select 1 from private.email_outbox where sent_at is null and attempts < 6) then return; end if;
  perform net.http_post(url := v_url || '/send-emails', body := '{}'::jsonb,
                        headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000);
exception when others then
  raise warning 'kick_email_sender: %', sqlerrm;  -- l'envoi ne doit jamais bloquer une commande
end;
$$;

create or replace function private.enqueue_email(p_kind text, p_to text, p_payload jsonb, p_dedupe text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_to, '') !~ '@' then return; end if;
  insert into private.email_outbox (kind, to_email, payload, dedupe_key)
  values (p_kind, p_to, p_payload, p_dedupe)
  on conflict (dedupe_key) do nothing;
end;
$$;

create or replace function private.admin_alert_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value #>> '{}' from public.app_settings where key = 'admin_alert_email'), 'support@refripe.ci');
$$;

create or replace function private.user_email(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select email from auth.users where id = p_user;
$$;

-- Détail d'une commande pour les reçus.
create or replace function private.order_mail_payload(o public.orders)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'order_ref', 'RF-' || upper(o.ref), 'order_path', '/commande/' || o.ref,
    'title', o.listing_title, 'item_price', o.item_price, 'delivery_fee', o.delivery_fee,
    'delivery', o.delivery, 'delivery_pay_on_arrival', o.delivery_pay_on_arrival,
    'buyer_fee', o.buyer_fee, 'buyer_fee_waived', o.buyer_fee_waived,
    'total', o.item_price + o.delivery_fee + o.buyer_fee,
    'payment', o.payment, 'payment_reference', coalesce(o.payment_reference, ''),
    'commission_rate', o.commission_rate, 'commission_amount', o.commission_amount,
    'commission_waived', o.commission_waived, 'seller_net', o.seller_net,
    'buyer', (select username from public.profiles where id = o.buyer_id),
    'seller', (select username from public.profiles where id = o.seller_id),
    'created_at', o.created_at);
$$;

-- 1. Paiement confirmé : reçu pour l'acheteur.
create or replace function private.mail_on_order_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'PAYMENT_PENDING' and new.status not in ('PAYMENT_PENDING', 'CANCELLED') then
    perform private.enqueue_email('receipt_payment', private.user_email(new.buyer_id),
      private.order_mail_payload(new) || jsonb_build_object('paid_at', now()), 'receipt_payment:' || new.id);
    perform private.kick_email_sender();
  end if;
  return null;
end;
$$;
drop trigger if exists orders_mail_paid on public.orders;
create trigger orders_mail_paid after update of status on public.orders
  for each row execute function private.mail_on_order_paid();

-- 2. Versement ou remboursement à faire : alerte équipe. 3. Envoyé (« Fait ») : reçu pour le membre.
create or replace function private.mail_on_settlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare o public.orders;
begin
  select * into o from public.orders where id = new.order_id;
  if tg_op = 'INSERT' then
    perform private.enqueue_email('admin_alert', private.admin_alert_email(),
      jsonb_build_object('alert', case when new.kind = 'payout' then 'payout_due' else 'refund_due' end,
        'amount', new.amount, 'order_ref', 'RF-' || upper(o.ref), 'title', o.listing_title,
        'member', (select username from public.profiles where id = new.user_id), 'path', '/admin/versements'),
      'alert:settlement:' || new.id);
    perform private.kick_email_sender();
  elsif old.done_at is null and new.done_at is not null then
    perform private.enqueue_email(case when new.kind = 'payout' then 'receipt_payout' else 'receipt_refund' end,
      private.user_email(new.user_id),
      private.order_mail_payload(o) || jsonb_build_object('amount', new.amount, 'transfer_reference', coalesce(new.reference, ''),
        'sent_at', new.done_at, 'phone_end', right(coalesce((select phone from public.profiles where id = new.user_id), ''), 4)),
      'receipt_' || new.kind || ':' || new.id);
    perform private.kick_email_sender();
  end if;
  return null;
end;
$$;
drop trigger if exists settlements_mail on public.settlements;
create trigger settlements_mail after insert or update of done_at on public.settlements
  for each row execute function private.mail_on_settlement();

-- 4. Litige ouvert, 5. signalement, 6. photo signalée : alerte équipe.
create or replace function private.mail_on_dispute()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare o public.orders;
begin
  select * into o from public.orders where id = new.order_id;
  perform private.enqueue_email('admin_alert', private.admin_alert_email(),
    jsonb_build_object('alert', 'dispute', 'order_ref', 'RF-' || upper(o.ref), 'title', o.listing_title,
      'reason', new.reason, 'details', left(new.details, 300), 'path', '/admin/litiges'),
    'alert:dispute:' || new.order_id || ':' || extract(epoch from new.opened_at)::bigint);
  perform private.kick_email_sender();
  return null;
end;
$$;
drop trigger if exists disputes_mail on public.disputes;
create trigger disputes_mail after insert on public.disputes
  for each row execute function private.mail_on_dispute();

create or replace function private.mail_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_email('admin_alert', private.admin_alert_email(),
    jsonb_build_object('alert', 'report', 'reason', new.reason, 'details', left(new.details, 300),
      'title', (select title from public.listings where id = new.listing_id),
      'member', (select username from public.profiles where id = new.reported_user_id), 'path', '/admin/moderation'),
    'alert:report:' || new.id);
  perform private.kick_email_sender();
  return null;
end;
$$;
drop trigger if exists reports_mail on public.reports;
create trigger reports_mail after insert on public.reports
  for each row execute function private.mail_on_report();

create or replace function private.mail_on_photo_flag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.photo_scan = 'flagged' and old.photo_scan is distinct from 'flagged' then
    perform private.enqueue_email('admin_alert', private.admin_alert_email(),
      jsonb_build_object('alert', 'photo', 'title', new.title, 'labels', new.photo_scan_labels, 'path', '/admin/moderation'),
      'alert:photo:' || new.id || ':' || extract(epoch from now())::bigint);
    perform private.kick_email_sender();
  end if;
  return null;
end;
$$;
drop trigger if exists listings_mail_photo on public.listings;
create trigger listings_mail_photo after update of photo_scan on public.listings
  for each row execute function private.mail_on_photo_flag();

-- Pour l'Edge Function (service_role seulement) : prendre des messages à envoyer, noter le résultat.
create or replace function public.email_outbox_claim(p_limit integer default 20)
returns table (id uuid, kind text, to_email text, payload jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update private.email_outbox e
     set attempts = e.attempts + 1, last_try_at = now()
   where e.id in (
     select x.id from private.email_outbox x
      where x.sent_at is null and x.attempts < 6
        and (x.last_try_at is null or x.last_try_at < now() - (interval '1 minute' * power(2, x.attempts)))
      order by x.created_at
      limit greatest(1, least(p_limit, 50))
      for update skip locked)
  returning e.id, e.kind, e.to_email, e.payload;
end;
$$;

create or replace function public.email_outbox_result(p_id uuid, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.email_outbox
     set sent_at = case when p_error is null then now() else null end, last_error = p_error
   where id = p_id;
$$;

revoke all on function public.email_outbox_claim(integer) from public, anon, authenticated;
revoke all on function public.email_outbox_result(uuid, text) from public, anon, authenticated;
grant execute on function public.email_outbox_claim(integer) to service_role;
grant execute on function public.email_outbox_result(uuid, text) to service_role;
revoke all on function private.kick_email_sender() from public, anon, authenticated;

-- Reprise toutes les 5 minutes (échecs, ou dépôt fait avant que l'adresse de la fonction soit connue).
select cron.schedule('refripe-send-emails', '*/5 * * * *', $$select private.kick_email_sender()$$);
