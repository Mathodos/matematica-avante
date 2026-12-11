-- Permite limpar todas as mensagens da conversa apenas para o usuário atual,
-- incluindo mensagens especiais e conversas em retenção ainda legíveis.
-- O histórico do outro participante permanece intacto.

DROP POLICY IF EXISTS "Users can hide messages in their conversations"
ON public.message_hidden;

CREATE POLICY "Users can hide messages in their conversations"
ON public.message_hidden
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.messages m
    JOIN public.conversations c ON c.id = m.conversation_id
    WHERE m.id = message_hidden.message_id
      AND m.deleted_at IS NULL
      AND (c.expires_at IS NULL OR c.expires_at > now())
      AND (SELECT auth.uid()) IN (c.user_low, c.user_high)
      AND (SELECT private.chat_pair_can_read(c.user_low, c.user_high))
  )
);

CREATE OR REPLACE FUNCTION public.hide_all_chat_messages_for_me(p_contact_id uuid)
RETURNS TABLE(message_id uuid)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL OR p_contact_id IS NULL OR p_contact_id = v_user_id THEN
    RAISE EXCEPTION 'Conversa inválida.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.user_low = LEAST(v_user_id, p_contact_id)
      AND c.user_high = GREATEST(v_user_id, p_contact_id)
      AND (c.expires_at IS NULL OR c.expires_at > now())
      AND (SELECT private.chat_pair_can_read(c.user_low, c.user_high))
  ) THEN
    RAISE EXCEPTION 'Esta conversa não está disponível para limpeza.';
  END IF;

  RETURN QUERY
  INSERT INTO public.message_hidden AS hidden (message_id, user_id)
  SELECT m.id, v_user_id
  FROM public.messages m
  JOIN public.conversations c ON c.id = m.conversation_id
  WHERE c.user_low = LEAST(v_user_id, p_contact_id)
    AND c.user_high = GREATEST(v_user_id, p_contact_id)
    AND (c.expires_at IS NULL OR c.expires_at > now())
    AND m.deleted_at IS NULL
    AND (SELECT private.chat_pair_can_read(c.user_low, c.user_high))
  ON CONFLICT (message_id, user_id) DO NOTHING
  RETURNING hidden.message_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.hide_all_chat_messages_for_me(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_all_chat_messages_for_me(uuid) TO authenticated;
