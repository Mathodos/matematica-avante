create table if not exists private.ma_auto_reply_welcome_queue (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  due_at timestamptz not null,
  created_at timestamptz not null default pg_catalog.now()
);
create index if not exists ma_auto_reply_welcome_queue_due_at_idx
  on private.ma_auto_reply_welcome_queue (due_at);
revoke all on table private.ma_auto_reply_welcome_queue from public, anon, authenticated;

create or replace function private.ma_auto_reply_mat_avante_welcome()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
  v_bot_id constant uuid := '3e738962-1b4a-4380-a998-8e6fdbf9b291';
  v_marker constant text := '[[MA_BOT_WELCOME_V1]]';
  v_user_low uuid;
  v_user_high uuid;
  v_expires_at timestamptz;
begin
  if new.sender_id = v_bot_id or new.deleted_at is not null then return new; end if;
  select c.user_low, c.user_high, c.expires_at
    into v_user_low, v_user_high, v_expires_at
    from public.conversations c where c.id = new.conversation_id;
  if not found
     or (v_user_low <> v_bot_id and v_user_high <> v_bot_id)
     or (v_expires_at is not null and v_expires_at <= pg_catalog.now()) then
    return new;
  end if;
  if exists (
    select 1 from public.messages m
    where m.conversation_id = new.conversation_id
      and m.sender_id = v_bot_id
      and pg_catalog.left(m.body, pg_catalog.length(v_marker)) = v_marker
  ) then return new; end if;
  insert into private.ma_auto_reply_welcome_queue (conversation_id, due_at)
  values (new.conversation_id, pg_catalog.now() + interval '2 seconds')
  on conflict (conversation_id) do nothing;
  return new;
end;
$function$;
revoke all on function private.ma_auto_reply_mat_avante_welcome()
  from public, anon, authenticated;

create or replace function private.ma_process_auto_reply_welcome_queue()
returns integer language plpgsql security definer set search_path to ''
as $function$
declare
  v_bot_id constant uuid := '3e738962-1b4a-4380-a998-8e6fdbf9b291';
  v_marker constant text := '[[MA_BOT_WELCOME_V1]]';
  v_conversation_id uuid;
  v_user_low uuid;
  v_user_high uuid;
  v_expires_at timestamptz;
  v_processed integer := 0;
begin
  loop
    select q.conversation_id into v_conversation_id
    from private.ma_auto_reply_welcome_queue q
    where q.due_at <= pg_catalog.now()
    order by q.due_at
    for update skip locked limit 1;
    if not found then exit; end if;

    select c.user_low, c.user_high, c.expires_at
      into v_user_low, v_user_high, v_expires_at
      from public.conversations c where c.id = v_conversation_id;

    if not found
       or (v_user_low <> v_bot_id and v_user_high <> v_bot_id)
       or (v_expires_at is not null and v_expires_at <= pg_catalog.now()) then
      delete from private.ma_auto_reply_welcome_queue where conversation_id = v_conversation_id;
      v_processed := v_processed + 1;
      continue;
    end if;

    if not exists (
      select 1 from public.messages m
      where m.conversation_id = v_conversation_id
        and m.sender_id = v_bot_id
        and pg_catalog.left(m.body, pg_catalog.length(v_marker)) = v_marker
    ) then
      insert into public.messages (conversation_id, sender_id, body)
      values (
        v_conversation_id, v_bot_id,
        v_marker || E'\\n'
        || 'Olá! Seja bem-vindo(a) ao atendimento do Matemática Avante.'
        || E'\\n'
        || 'Escolha uma das opções abaixo para encontrar ajuda.'
      );
    end if;
    delete from private.ma_auto_reply_welcome_queue where conversation_id = v_conversation_id;
    v_processed := v_processed + 1;
  end loop;
  return v_processed;
end;
$function$;
revoke all on function private.ma_process_auto_reply_welcome_queue()
  from public, anon, authenticated;

select cron.schedule(
  'ma-auto-reply-welcome-worker',
  '1 second',
  'select private.ma_process_auto_reply_welcome_queue();'
);
