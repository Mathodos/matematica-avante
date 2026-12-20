insert into private.ma_auto_reply_welcome_queue
  (conversation_id, due_at, last_sent_at)
select
  m.conversation_id,
  null,
  pg_catalog.max(m.created_at)
from public.messages m
where m.sender_id = '3e738962-1b4a-4380-a998-8e6fdbf9b291'::uuid
  and pg_catalog.left(m.body, pg_catalog.length('[[MA_BOT_WELCOME_V1]]')) = '[[MA_BOT_WELCOME_V1]]'
group by m.conversation_id
on conflict (conversation_id) do update
set last_sent_at = greatest(
  coalesce(private.ma_auto_reply_welcome_queue.last_sent_at, '-infinity'::timestamptz),
  excluded.last_sent_at
);
