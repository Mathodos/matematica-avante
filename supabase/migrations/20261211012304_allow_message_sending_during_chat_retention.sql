-- Allow sending messages in conversations that remain within their retention window.
-- The pair authorization helper continues to reject blocked users and inactive non-DEV pairs.

create or replace function public.send_chat_message(p_contact_id uuid, p_body text)
returns uuid
language plpgsql
set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_message_id uuid;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_user_id is null then
    raise exception 'Você precisa entrar na sua conta.';
  end if;

  if p_contact_id is null or p_contact_id = v_user_id then
    raise exception 'Destinatário inválido.';
  end if;

  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'A mensagem deve ter entre 1 e 4000 caracteres.';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  select c.id, v_user_id, v_body
  from public.conversations c
  where c.user_low = least(v_user_id, p_contact_id)
    and c.user_high = greatest(v_user_id, p_contact_id)
    and (c.expires_at is null or c.expires_at > now())
    and (select private.chat_pair_is_allowed(c.user_low, c.user_high))
  returning id into v_message_id;

  if v_message_id is null then
    raise exception 'Só é possível enviar mensagens para amizades ativas ou para a conta DEV.';
  end if;

  return v_message_id;
end;
$function$;

drop policy if exists "Friends can send messages" on public.messages;

create policy "Friends can send messages"
on public.messages
for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1
    from public.conversations c
    where c.id = messages.conversation_id
      and (c.expires_at is null or c.expires_at > now())
      and (select auth.uid()) in (c.user_low, c.user_high)
      and (select private.chat_pair_is_allowed(c.user_low, c.user_high))
  )
);
