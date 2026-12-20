create or replace function private.ma_auto_reply_mat_avante_welcome()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
    v_bot_id constant uuid := '3e738962-1b4a-4380-a998-8e6fdbf9b291';
    v_marker constant text := '[[MA_BOT_WELCOME_V1]]';
    v_user_low uuid;
    v_user_high uuid;
    v_expires_at timestamptz;
begin
    if new.sender_id = v_bot_id or new.deleted_at is not null then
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

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(new.conversation_id::text, 0)
    );

    if exists (
        select 1
          from public.messages m
         where m.conversation_id = new.conversation_id
           and m.sender_id = v_bot_id
           and pg_catalog.left(m.body, pg_catalog.length(v_marker)) = v_marker
    ) then
        return new;
    end if;

    insert into public.messages (conversation_id, sender_id, body)
    values (
        new.conversation_id,
        v_bot_id,
        v_marker
        || E'\\n'
        || 'Olá! Seja bem-vindo(a) ao atendimento do Matemática Avante.'
        || E'\\n'
        || 'Escolha uma das opções abaixo para encontrar ajuda.'
    );

    return new;
end;
$function$;

revoke all on function private.ma_auto_reply_mat_avante_welcome() from public, anon, authenticated;

drop trigger if exists ma_auto_reply_mat_avante_welcome on public.messages;

create trigger ma_auto_reply_mat_avante_welcome
after insert on public.messages
for each row
execute function private.ma_auto_reply_mat_avante_welcome();
