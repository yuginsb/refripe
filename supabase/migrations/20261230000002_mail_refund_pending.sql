-- E-mail à l'acheteur dès qu'un remboursement est décidé (ligne « refund » créée dans settlements),
-- avant l'envoi de l'argent : il sait qu'il sera remboursé, même sans ouvrir l'app.
create or replace function private.mail_on_refund_pending()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare o public.orders;
begin
  if new.kind <> 'refund' then return null; end if;
  select * into o from public.orders where id = new.order_id;
  perform private.enqueue_email('refund_pending', private.user_email(new.user_id),
    private.order_mail_payload(o) || jsonb_build_object('amount', new.amount,
      'phone_end', right(coalesce((select phone from public.profiles where id = new.user_id), ''), 4)),
    'refund_pending:' || new.id);
  perform private.kick_email_sender();
  return null;
end;
$$;
revoke all on function private.mail_on_refund_pending() from public, anon, authenticated;

drop trigger if exists settlements_mail_refund_pending on public.settlements;
create trigger settlements_mail_refund_pending after insert on public.settlements
  for each row execute function private.mail_on_refund_pending();
