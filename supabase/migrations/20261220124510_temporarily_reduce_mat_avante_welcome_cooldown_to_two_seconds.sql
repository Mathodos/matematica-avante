-- Temporariamente reduz o intervalo de recorrência da saudação para testes.
-- O atraso de envio continua em aproximadamente 2 segundos.

create or replace function private.ma_auto_reply_mat_avante_welcome()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_bot_id constant uuid := '3e738962-1b4a-4380-a998-8e6fdbf9b291';
  v_user_low uuid;
  v_user_high uuid;
  v_expires_at timestamptz;
begin
  if new.sender_id = v_bot_id
     or new.deleted_at is not null
     or pg_catalog.starts_with(new.body, '[[MA_BOT_SUPPORT_CHOICE_V1:') then
    return new;
  end if;

  select c.user_low, c.user_high, c.expires_at
    into v_user_low, v_user_high, v_expires_at
    from public.conversations c
   where c.id = new.conversation_id;

  if not found
     or (v_user_low <> v_bot_id and v_user_high <> v_bot_id)
     or (v_expires_at is not null and v_expires_at <= pg_catalog.now()) then
    return new;
  end if;

  insert into private.ma_auto_reply_welcome_queue
    (conversation_id, due_at, last_sent_at)
  values
    (new.conversation_id, pg_catalog.now() + interval '2 seconds', null)
  on conflict (conversation_id) do update
    set due_at = pg_catalog.now() + interval '2 seconds'
    where private.ma_auto_reply_welcome_queue.due_at is null
      and (
        private.ma_auto_reply_welcome_queue.last_sent_at is null
        or private.ma_auto_reply_welcome_queue.last_sent_at <= pg_catalog.now() - interval '2 seconds'
      );

  return new;
end;
$function$;