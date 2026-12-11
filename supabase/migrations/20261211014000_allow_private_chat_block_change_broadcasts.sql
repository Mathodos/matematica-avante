-- Allow only participants of a readable conversation to send the block-state
-- refresh event to the other participant. Other client broadcasts remain denied.
create policy "Chat participants can broadcast block changes"
on realtime.messages
for insert
to authenticated
with check (
    extension = 'broadcast'
    and event = 'chat_block_changed'
    and topic like 'conversation:%'
    and exists (
        select 1
        from public.conversations c
        where topic = 'conversation:' || c.id::text
          and (select auth.uid()) in (c.user_low, c.user_high)
          and (c.expires_at is null or c.expires_at > now())
          and (select private.chat_pair_can_read(c.user_low, c.user_high))
          and payload ->> 'target_user_id' = case
              when (select auth.uid()) = c.user_low then c.user_high::text
              else c.user_low::text
          end
    )
);
