create or replace function private.ma_process_auto_reply_welcome_queue()
returns integer
language plpgsql
security definer
set search_path to ''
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
        select q.conversation_id
          into v_conversation_id
          from private.ma_auto_reply_welcome_queue q
         where q.due_at <= pg_catalog.now()
         order by q.due_at
         for update skip locked
         limit 1;

        if not found then
            exit;
        end if;

        select c.user_low, c.user_high, c.expires_at
          into v_user_low, v_user_high, v_expires_at
          from public.conversations c
         where c.id = v_conversation_id;

        if not found
           or (v_user_low <> v_bot_id and v_user_high <> v_bot_id)
           or (v_expires_at is not null and v_expires_at <= pg_catalog.now()) then
            delete from private.ma_auto_reply_welcome_queue
             where conversation_id = v_conversation_id;
            v_processed := v_processed + 1;
            continue;
        end if;

        if not exists (
            select 1
              from public.messages m
             where m.conversation_id = v_conversation_id
               and m.sender_id = v_bot_id
               and pg_catalog.left(m.body, pg_catalog.length(v_marker)) = v_marker
        ) then
            insert into public.messages (conversation_id, sender_id, body)
            values (
                v_conversation_id,
                v_bot_id,
                v_marker
                || pg_catalog.chr(10)
                || 'Olá! Seja bem-vindo(a) ao atendimento do Matemática Avante.'
                || pg_catalog.chr(10)
                || 'Escolha uma das opções abaixo para encontrar ajuda.'
            );
        end if;

        delete from private.ma_auto_reply_welcome_queue
         where conversation_id = v_conversation_id;

        v_processed := v_processed + 1;
    end loop;

    return v_processed;
end;
$function$;

revoke all on function private.ma_process_auto_reply_welcome_queue()
    from public, anon, authenticated;
