create or replace function private.ma_auto_reply_mat_avante_welcome()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_bot_id constant uuid := '3e738962-1b4a-4380-a998-8e6fdbf9b291';
  v_user_low uuid;
  v_user_high uuid;
  v_expires_at timestamptz;
begin
  if new.sender_id = v_bot_id
     or new.deleted_at is not null
     or pg_catalog.starts_with(new.body, '[[MA_BOT_SUPPORT_CHOICE_V1:') then
    return new;
  end if;

  select c.user_low, c.user_high, c.expires_at
    into v_user_low, v_user_high, v_expires_at
    from public.conversations c
   where c.id = new.conversation_id;

  if not found
     or (v_user_low <> v_bot_id and v_user_high <> v_bot_id)
     or (v_expires_at is not null and v_expires_at <= pg_catalog.now()) then
    return new;
  end if;

  insert into private.ma_auto_reply_welcome_queue
    (conversation_id, due_at, last_sent_at)
  values
    (new.conversation_id, pg_catalog.now() + interval '2 seconds', null)
  on conflict (conversation_id) do update
    set due_at = pg_catalog.now() + interval '2 seconds'
    where private.ma_auto_reply_welcome_queue.due_at is null
      and (
        private.ma_auto_reply_welcome_queue.last_sent_at is null
        or private.ma_auto_reply_welcome_queue.last_sent_at <= pg_catalog.now() - interval '2 hours'
      );

  return new;
end;
$function$;

create or replace function public.ma_select_mat_avante_support_topic(p_topic text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_bot_id constant uuid := '3e738962-1b4a-4380-a998-8e6fdbf9b291';
  v_topic text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_topic, '')));
  v_conversation_id uuid;
  v_bot_message_id uuid;
  v_label text;
  v_response text;
begin
  if v_user_id is null or v_user_id = v_bot_id then
    raise exception 'Sua sessão não permite esta operação.';
  end if;

  if v_topic not in ('platform', 'account', 'premium', 'teacher', 'admin') then
    raise exception 'Opção de atendimento inválida.';
  end if;

  select c.id
    into v_conversation_id
    from public.conversations c
   where c.user_low = least(v_user_id, v_bot_id)
     and c.user_high = greatest(v_user_id, v_bot_id)
     and (c.expires_at is null or c.expires_at > pg_catalog.now())
   limit 1;

  if v_conversation_id is null then
    raise exception 'Não foi encontrada uma conversa ativa com o atendimento.';
  end if;

  v_label := case v_topic
    when 'platform' then 'Dúvidas sobre a plataforma'
    when 'account' then 'Problemas com minha conta'
    when 'premium' then 'Dúvidas sobre Premium'
    when 'teacher' then 'Quero ser professor'
    when 'admin' then 'Falar com um administrador'
  end;

  v_response := case v_topic
    when 'platform' then
      'Você selecionou dúvidas sobre a plataforma.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Podemos orientar sobre navegação, matérias, conteúdos, níveis, fases, atividades, questões, progresso, XP, conquistas, perfil, amizades, mensagens e desafios.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Escolha abaixo o assunto que mais se aproxima da sua dúvida.'
    when 'account' then
      'Você selecionou problemas com sua conta.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Podemos orientar sobre cadastro, login, recuperação de senha, acesso à conta, nome de usuário, dados do perfil, foto, notificações, segurança e problemas de funcionamento.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Escolha abaixo o assunto que mais se aproxima do problema.'
    when 'premium' then
      'Você selecionou dúvidas sobre o Premium.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Podemos orientar sobre planos, valores, benefícios, pagamento, liberação do acesso, níveis Premium, temas e dificuldades relacionadas à assinatura.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Escolha abaixo o assunto que mais se aproxima da sua dúvida.'
    when 'teacher' then
      'Você selecionou o cadastro para professor.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Podemos orientar sobre requisitos, envio da solicitação, apresentação profissional, dados de contato, análise, aprovação, reprovação e acesso ao painel do professor.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Escolha abaixo a etapa em que você precisa de ajuda.'
    when 'admin' then
      'Você selecionou o contato com um administrador.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Este canal pode ser usado para relatar bugs, falhas técnicas, problemas que impedem o acesso, denúncias, questões de segurança ou privacidade, sugestões, solicitações especiais e assuntos não resolvidos pelas outras categorias.' || pg_catalog.chr(10) || pg_catalog.chr(10) ||
      'Escolha abaixo o motivo do contato.'
  end;

  insert into public.messages (conversation_id, sender_id, body)
  values (
    v_conversation_id,
    v_user_id,
    '[[MA_BOT_SUPPORT_CHOICE_V1:' || v_topic || ']]' || pg_catalog.chr(10) || v_label
  );

  insert into public.messages (conversation_id, sender_id, body)
  values (
    v_conversation_id,
    v_bot_id,
    '[[MA_BOT_SUPPORT_V1:' || v_topic || ']]' || pg_catalog.chr(10) || v_response
  )
  returning id into v_bot_message_id;

  return v_bot_message_id;
end;
$function$;

revoke all on function public.ma_select_mat_avante_support_topic(text) from public;
revoke all on function public.ma_select_mat_avante_support_topic(text) from anon;
grant execute on function public.ma_select_mat_avante_support_topic(text) to authenticated;