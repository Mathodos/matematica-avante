create or replace function public.get_my_blocked_chat_users()
returns table (
    user_id uuid,
    display_name text,
    username text,
    avatar_path text,
    tipo_usuario text,
    blocked_at timestamptz
)
language sql
stable
security definer
set search_path to ''
as $function$
    select
        p.id,
        p.display_name,
        p.username,
        p.avatar_path,
        p.tipo_usuario,
        b.created_at
    from private.chat_user_blocks b
    join public.profiles p on p.id = b.blocked_id
    where b.blocker_id = (select auth.uid())
      and (select auth.uid()) is not null
      and private.ma_check_current_account_access();
$function$;

revoke all on function public.get_my_blocked_chat_users() from public, anon;
grant execute on function public.get_my_blocked_chat_users() to authenticated;
