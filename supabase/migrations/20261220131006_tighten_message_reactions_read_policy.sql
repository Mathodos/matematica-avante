-- Limita a leitura de reações a mensagens que ainda não foram apagadas.
drop policy "Conversation participants can read message reactions" on public.message_reactions;

create policy "Conversation participants can read message reactions"
on public.message_reactions
for select
to authenticated
using (
    exists (
        select 1
        from public.conversations c
        join public.messages m
          on m.id = message_reactions.message_id
         and m.conversation_id = c.id
        where c.id = message_reactions.conversation_id
          and m.deleted_at is null
          and (c.expires_at is null or c.expires_at > now())
          and ((select auth.uid()) = c.user_low or (select auth.uid()) = c.user_high)
          and (select private.chat_pair_can_read(c.user_low, c.user_high))
    )
);

create index if not exists message_reactions_user_id_idx
    on public.message_reactions (user_id);
