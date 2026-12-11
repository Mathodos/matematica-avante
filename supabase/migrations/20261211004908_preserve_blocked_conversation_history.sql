-- Preserve the conversation while a block is active, even if the friendship
-- recovery window would otherwise expire. Restore its original expiry on unblock.
alter table private.chat_user_blocks
    add column if not exists conversation_expires_at timestamptz;

create or replace function public.block_chat_user(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_user_id uuid := (select auth.uid());
    v_original_expiry timestamptz;
begin
    if not private.ma_check_current_account_access() then
        raise exception 'Conta sem permissão de acesso.' using errcode = '42501';
    end if;
    if v_user_id is null or p_contact_id is null or p_contact_id = v_user_id then
        raise exception 'Usuário inválido.';
    end if;

    select coalesce(
        c.expires_at,
        (
            select min(b.conversation_expires_at)
            from private.chat_user_blocks b
            where (b.blocker_id = v_user_id and b.blocked_id = p_contact_id)
               or (b.blocker_id = p_contact_id and b.blocked_id = v_user_id)
        )
    )
    into v_original_expiry
    from public.conversations c
    where c.user_low = least(v_user_id, p_contact_id)
      and c.user_high = greatest(v_user_id, p_contact_id)
      and (c.expires_at is null or c.expires_at > now())
      and private.chat_pair_can_read(c.user_low, c.user_high)
    limit 1;

    if not found then
        raise exception 'Não existe uma conversa disponível com este usuário.';
    end if;

    insert into private.chat_user_blocks(blocker_id, blocked_id, conversation_expires_at)
    values(v_user_id, p_contact_id, v_original_expiry)
    on conflict (blocker_id, blocked_id) do nothing;

    update public.conversations
    set expires_at = null, updated_at = now()
    where user_low = least(v_user_id, p_contact_id)
      and user_high = greatest(v_user_id, p_contact_id);

    return true;
end;
$function$;

create or replace function public.unblock_chat_user(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
    v_user_id uuid := (select auth.uid());
    v_original_expiry timestamptz;
    v_removed integer;
begin
    if not private.ma_check_current_account_access() then
        raise exception 'Conta sem permissão de acesso.' using errcode = '42501';
    end if;
    if v_user_id is null or p_contact_id is null or p_contact_id = v_user_id then
        raise exception 'Usuário inválido.';
    end if;

    select b.conversation_expires_at
      into v_original_expiry
    from private.chat_user_blocks b
    where b.blocker_id = v_user_id
      and b.blocked_id = p_contact_id
    for update;

    if not found then
        return false;
    end if;

    delete from private.chat_user_blocks
    where blocker_id = v_user_id
      and blocked_id = p_contact_id;

    get diagnostics v_removed = row_count;

    if v_removed > 0
       and not private.ma_pair_is_blocked(v_user_id, p_contact_id) then
        update public.conversations
        set expires_at = v_original_expiry, updated_at = now()
        where user_low = least(v_user_id, p_contact_id)
          and user_high = greatest(v_user_id, p_contact_id);
    end if;

    return v_removed > 0;
end;
$function$;
