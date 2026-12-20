-- Reações individuais às mensagens do chat.
create table public.message_reactions (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references public.conversations(id) on delete cascade,
    message_id uuid not null references public.messages(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    emoji text not null check (char_length(emoji) between 1 and 8),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint message_reactions_message_user_unique unique (message_id, user_id)
);

create index message_reactions_conversation_idx
    on public.message_reactions (conversation_id, message_id);

alter table public.message_reactions enable row level security;
alter table public.message_reactions replica identity full;

grant select, insert, update, delete on public.message_reactions to authenticated;

create policy "Conversation participants can read message reactions"
on public.message_reactions
for select
to authenticated
using (
    exists (
        select 1
        from public.conversations c
        where c.id = message_reactions.conversation_id
          and (c.expires_at is null or c.expires_at > now())
          and ((select auth.uid()) = c.user_low or (select auth.uid()) = c.user_high)
          and (select private.chat_pair_can_read(c.user_low, c.user_high))
    )
);

create policy "Participants can add message reactions"
on public.message_reactions
for insert
to authenticated
with check (
    user_id = (select auth.uid())
    and exists (
        select 1
        from public.conversations c
        join public.messages m
          on m.id = message_reactions.message_id
         and m.conversation_id = c.id
        where c.id = message_reactions.conversation_id
          and c.expires_at is null
          and m.deleted_at is null
          and ((select auth.uid()) = c.user_low or (select auth.uid()) = c.user_high)
          and (select private.chat_pair_is_allowed(c.user_low, c.user_high))
    )
);

create policy "Users can update their own message reactions"
on public.message_reactions
for update
to authenticated
using (
    user_id = (select auth.uid())
    and exists (
        select 1
        from public.conversations c
        where c.id = message_reactions.conversation_id
          and c.expires_at is null
          and ((select auth.uid()) = c.user_low or (select auth.uid()) = c.user_high)
          and (select private.chat_pair_is_allowed(c.user_low, c.user_high))
    )
)
with check (
    user_id = (select auth.uid())
    and exists (
        select 1
        from public.conversations c
        join public.messages m
          on m.id = message_reactions.message_id
         and m.conversation_id = c.id
        where c.id = message_reactions.conversation_id
          and c.expires_at is null
          and m.deleted_at is null
          and ((select auth.uid()) = c.user_low or (select auth.uid()) = c.user_high)
          and (select private.chat_pair_is_allowed(c.user_low, c.user_high))
    )
);

create policy "Users can remove their own message reactions"
on public.message_reactions
for delete
to authenticated
using (
    user_id = (select auth.uid())
    and exists (
        select 1
        from public.conversations c
        where c.id = message_reactions.conversation_id
          and (c.expires_at is null or c.expires_at > now())
          and ((select auth.uid()) = c.user_low or (select auth.uid()) = c.user_high)
          and (select private.chat_pair_can_read(c.user_low, c.user_high))
    )
);

alter publication supabase_realtime add table public.message_reactions;
