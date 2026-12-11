create or replace function public.block_chat_user(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
    v_user_id uuid := (select auth.uid());
    v_contact_tipo text;
    v_original_expiry timestamptz;
    v_conversation_expiry timestamptz;
    v_friendship_status text;
    v_blocked_at timestamptz := now();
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

    select p.tipo_usuario
      into v_contact_tipo
    from public.profiles p
    where p.id = p_contact_id
    for key share;

    if not found then
        raise exception 'Usuário não encontrado.';
    end if;

    if v_contact_tipo = 'dev' then
        raise exception 'Contas DEV não podem ser bloqueadas.' using errcode = '42501';
    end if;

    select f.status
      into v_friendship_status
    from public.friendships f
    where f.user_low = least(v_user_id, p_contact_id)
      and f.user_high = greatest(v_user_id, p_contact_id)
    for update;

    select c.expires_at
      into v_conversation_expiry
    from public.conversations c
    where c.user_low = least(v_user_id, p_contact_id)
      and c.user_high = greatest(v_user_id, p_contact_id)
      and (c.expires_at is null or c.expires_at > now())
      and private.chat_pair_can_read(c.user_low, c.user_high)
    limit 1;

    if not found then
        raise exception 'Não existe uma conversa disponível com este usuário.';
    end if;

    if v_friendship_status = 'accepted' then
        v_original_expiry := v_blocked_at + interval '15 days';
    else
        select coalesce(
            v_conversation_expiry,
            (
                select min(b.conversation_expires_at)
                from private.chat_user_blocks b
                where (b.blocker_id = v_user_id and b.blocked_id = p_contact_id)
                   or (b.blocker_id = p_contact_id and b.blocked_id = v_user_id)
            )
        )
        into v_original_expiry;
    end if;

    insert into private.chat_user_blocks(blocker_id, blocked_id, conversation_expires_at)
    values(v_user_id, p_contact_id, v_original_expiry)
    on conflict (blocker_id, blocked_id) do nothing;

    update public.friendships f
       set status = case
               when f.status = 'accepted' then 'ended'
               when f.status = 'pending' then 'rejected'
               else f.status
           end,
           friendship_ended_at = case
               when f.status = 'accepted' then v_blocked_at
               else f.friendship_ended_at
           end,
           updated_at = v_blocked_at
     where f.user_low = least(v_user_id, p_contact_id)
       and f.user_high = greatest(v_user_id, p_contact_id)
       and f.status in ('accepted', 'pending');

    update public.conversations
       set expires_at = null,
           updated_at = v_blocked_at
     where user_low = least(v_user_id, p_contact_id)
       and user_high = greatest(v_user_id, p_contact_id);

    return true;
end;
$function$;