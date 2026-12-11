create or replace function public.block_chat_user(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
    v_user_id uuid := (select auth.uid());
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

create or replace function public.send_friend_request(p_recipient_id uuid)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_low uuid;
  v_high uuid;
  v_status text;
  v_ended_at timestamptz;
  v_sender_type text;
  v_request_allowed boolean;
begin
  if not private.ma_check_current_account_access() then
    raise exception 'Conta sem permissão de acesso.' using errcode = '42501';
  end if;
  if v_user_id is null then
    raise exception 'Você precisa entrar na sua conta para adicionar amigos.';
  end if;
  if p_recipient_id is null or p_recipient_id = v_user_id then
    raise exception 'Não é possível enviar uma solicitação para essa conta.';
  end if;

  v_low := least(v_user_id, p_recipient_id);
  v_high := greatest(v_user_id, p_recipient_id);

  perform pg_advisory_xact_lock(
    hashtextextended(v_low::text || ':' || v_high::text, 0)
  );

  if private.ma_pair_is_blocked(v_user_id, p_recipient_id) then
    raise exception 'Não é possível enviar solicitação enquanto existir bloqueio entre vocês.';
  end if;

  select p.tipo_usuario into v_sender_type
  from public.profiles p where p.id = v_user_id;

  if not exists (select 1 from public.profiles p where p.id = p_recipient_id) then
    raise exception 'Perfil não encontrado.';
  end if;

  select
    case v_sender_type
      when 'aluno' then coalesce(s.allow_friend_requests_from_student, true)
      when 'professor' then coalesce(s.allow_friend_requests_from_teacher, true)
      when 'dev' then coalesce(s.allow_friend_requests_from_dev, true)
      else false
    end
  into v_request_allowed
  from public.profiles recipient
  left join public.user_settings s on s.user_id = recipient.id
  where recipient.id = p_recipient_id;

  if not coalesce(v_request_allowed, false) then
    raise exception 'Este usuário não está aceitando solicitações de amizade deste tipo de conta.';
  end if;

  select f.status, f.friendship_ended_at
    into v_status, v_ended_at
  from public.friendships f
  where f.user_low = v_low and f.user_high = v_high
  for update;

  if v_status = 'accepted' then
    raise exception 'Vocês já são amigos.';
  elsif v_status = 'pending' then
    raise exception 'Já existe uma solicitação de amizade entre vocês.';
  end if;

  if v_status = 'ended'
     and v_ended_at is not null
     and v_ended_at <= now() - interval '15 days' then
    delete from public.conversations c
    where c.user_low = v_low and c.user_high = v_high;
  end if;

  insert into public.friendships (user_low, user_high, requested_by, status, friendship_ended_at)
  values (
    v_low, v_high, v_user_id, 'pending',
    case
      when v_status = 'ended' and v_ended_at > now() - interval '15 days' then v_ended_at
      else null
    end
  )
  on conflict (user_low, user_high)
  do update set
    requested_by = excluded.requested_by,
    status = 'pending',
    friendship_ended_at = excluded.friendship_ended_at,
    updated_at = now()
  where public.friendships.status in ('rejected', 'ended')
  returning status into v_status;

  if v_status = 'pending' then
    return 'pending';
  end if;
  raise exception 'Não foi possível enviar a solicitação.';
end;
$function$;

create or replace function public.respond_friend_request(p_request_id uuid, p_accept boolean)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_new_status text;
  v_low uuid;
  v_high uuid;
  v_ended_at timestamptz;
begin
  if not private.ma_check_current_account_access() then
    raise exception 'Conta sem permissão de acesso.' using errcode = '42501';
  end if;
  if v_user_id is null then
    raise exception 'Você precisa entrar na sua conta.';
  end if;

  select f.user_low, f.user_high
    into v_low, v_high
  from public.friendships f
  where f.id = p_request_id
    and f.status = 'pending'
    and f.requested_by <> v_user_id
    and (f.user_low = v_user_id or f.user_high = v_user_id);

  if v_low is null then
    raise exception 'Solicitação não encontrada ou já respondida.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_low::text || ':' || v_high::text, 0)
  );

  select f.friendship_ended_at
    into v_ended_at
  from public.friendships f
  where f.id = p_request_id
    and f.status = 'pending'
    and f.requested_by <> v_user_id
    and (f.user_low = v_user_id or f.user_high = v_user_id)
  for update;

  if not found then
    raise exception 'Solicitação não encontrada ou já respondida.';
  end if;

  if private.ma_pair_is_blocked(v_low, v_high) then
    raise exception 'Não é possível responder à solicitação enquanto existir bloqueio entre vocês.';
  end if;

  if p_accept and v_ended_at is not null
     and v_ended_at <= now() - interval '15 days' then
    delete from public.conversations c
    where c.user_low = v_low and c.user_high = v_high;
  end if;

  update public.friendships f
     set status = case when p_accept then 'accepted' else 'rejected' end,
         friendship_ended_at = case when p_accept then null else f.friendship_ended_at end,
         updated_at = now()
   where f.id = p_request_id
   returning f.status into v_new_status;

  if p_accept then
    insert into public.conversations (user_low, user_high, expires_at, updated_at)
    values (v_low, v_high, null, now())
    on conflict (user_low, user_high)
    do update set expires_at = null, updated_at = now();
  end if;

  return v_new_status;
end;
$function$;