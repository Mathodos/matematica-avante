create or replace function public.unblock_chat_user(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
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

    perform pg_advisory_xact_lock(
        hashtextextended(
            least(v_user_id, p_contact_id)::text || ':' ||
            greatest(v_user_id, p_contact_id)::text,
            0
        )
    );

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