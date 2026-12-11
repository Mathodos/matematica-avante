-- Ensure the read-only status RPC can call private block-state helpers safely.
alter function public.get_chat_conversation_read_only(uuid) security definer;
