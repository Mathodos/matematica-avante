-- Desativa e remove o chatbot automático do perfil @matematicaavante.
-- O histórico de mensagens já enviado é preservado; o chat comum continua disponível.

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
    from cron.job
   where jobname = 'ma-auto-reply-welcome-worker';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end;
$$;

drop trigger if exists ma_auto_reply_mat_avante_welcome on public.messages;

revoke all on function public.ma_select_mat_avante_support_topic(text) from public, anon, authenticated;
drop function if exists public.ma_select_mat_avante_support_topic(text);

revoke all on function private.ma_select_mat_avante_support_topic(text) from public, anon, authenticated;
drop function if exists private.ma_select_mat_avante_support_topic(text);

drop function if exists private.ma_auto_reply_mat_avante_welcome();
drop function if exists private.ma_process_auto_reply_welcome_queue();
drop table if exists private.ma_auto_reply_welcome_queue;
