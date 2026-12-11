-- Applied migration: chat_user_blocking_privacy
-- Private directional block records. Messages are intentionally retained.
create table if not exists private.chat_user_blocks (
 blocker_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key (blocker_id, blocked_id),
 check (blocker_id <> blocked_id)
);
create index if not exists chat_user_blocks_blocked_id_idx on private.chat_user_blocks(blocked_id, blocker_id);
alter table private.chat_user_blocks enable row level security;
revoke all on private.chat_user_blocks from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.ma_pair_is_blocked(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from private.chat_user_blocks x where (x.blocker_id=a and x.blocked_id=b) or (x.blocker_id=b and x.blocked_id=a)); $function$


CREATE OR REPLACE FUNCTION private.ma_profile_hidden_from(viewer_id uuid, target_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select viewer_id is not null and target_id is not null and exists(select 1 from private.chat_user_blocks x where x.blocker_id=target_id and x.blocked_id=viewer_id); $function$


CREATE OR REPLACE FUNCTION private.chat_pair_is_allowed(p_user_low uuid, p_user_high uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select (select auth.uid()) is not null
 and (select auth.uid()) in (p_user_low,p_user_high)
 and not private.ma_pair_is_blocked(p_user_low,p_user_high)
 and (
   exists(select 1 from public.friendships f where f.user_low=p_user_low and f.user_high=p_user_high and f.status='accepted')
   or exists(select 1 from public.profiles p where p.id in (p_user_low,p_user_high) and p.tipo_usuario='dev')
 );
$function$


CREATE OR REPLACE FUNCTION private.chat_pair_can_read(p_user_low uuid, p_user_high uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select (select auth.uid()) is not null
 and (select auth.uid()) in (p_user_low,p_user_high)
 and (
   private.chat_pair_is_allowed(p_user_low,p_user_high)
   or exists(
     select 1 from public.friendships f join public.conversations c on c.user_low=f.user_low and c.user_high=f.user_high
     where f.user_low=p_user_low and f.user_high=p_user_high and f.status='ended' and c.expires_at>now()
   )
   or (private.ma_pair_is_blocked(p_user_low,p_user_high) and exists(
     select 1 from public.conversations c where c.user_low=p_user_low and c.user_high=p_user_high
     and (c.expires_at is null or c.expires_at>now())
   ))
 );
$function$


CREATE OR REPLACE FUNCTION public.get_public_profile(p_username text)
 RETURNS TABLE(id uuid, display_name text, username text, bio text, link text, avatar_path text, tipo_usuario text, featured_title text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select p.id,p.display_name,p.username,p.bio,p.link,p.avatar_path,p.tipo_usuario,p.featured_title
  from public.profiles p
  where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
    and not private.ma_profile_hidden_from(auth.uid(),p.id)
    and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
      or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
  limit 1
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.search_public_profiles(p_query text)
 RETURNS TABLE(id uuid, display_name text, username text, bio text, link text, avatar_path text, tipo_usuario text, featured_title text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  with s as (select lower(regexp_replace(btrim(coalesce(p_query,'')),'^@','')) term)
  select p.id,p.display_name,p.username,p.bio,p.link,p.avatar_path,p.tipo_usuario,p.featured_title
  from public.profiles p cross join s
  where auth.uid() is not null and p.id<>auth.uid()
    and not private.ma_profile_hidden_from(auth.uid(),p.id)
    and length(s.term) between 1 and 40
    and (left(lower(coalesce(p.username,'')),length(s.term))=s.term or left(lower(coalesce(p.display_name,'')),length(s.term))=s.term)
    and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
      or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
  order by case when left(lower(coalesce(p.username,'')),length(s.term))=s.term then 0 else 1 end,lower(coalesce(p.display_name,'')),lower(p.username)
  limit 20
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.count_public_profiles(p_query text)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  with s as (select lower(regexp_replace(btrim(coalesce(p_query,'')),'^@','')) term)
  select count(*) from public.profiles p cross join s
  where auth.uid() is not null and p.id<>auth.uid()
    and not private.ma_profile_hidden_from(auth.uid(),p.id)
    and length(s.term) between 1 and 40
    and (left(lower(coalesce(p.username,'')),length(s.term))=s.term or left(lower(coalesce(p.display_name,'')),length(s.term))=s.term)
    and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
      or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION private.ma_get_public_profile_banner(p_username text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select b.banner_path from public.profiles p join private.user_profile_banners b on b.user_id=p.id
 where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
 and not private.ma_profile_hidden_from(auth.uid(),p.id) and private.ma_user_has_active_premium(p.id)
 and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
   or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
 and (select private.ma_check_current_account_access()) limit 1;
$function$


CREATE OR REPLACE FUNCTION private.ma_get_public_profile_frame(p_username text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select f.frame_id from public.profiles p join private.user_profile_frame_preferences f on f.user_id=p.id
 where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
 and not private.ma_profile_hidden_from(auth.uid(),p.id)
 and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
   or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
 and (select private.ma_check_current_account_access()) limit 1;
$function$


CREATE OR REPLACE FUNCTION private.ma_get_public_profile_premium(p_username text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce((select private.ma_user_has_active_premium(p.id) from public.profiles p
 where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
 and not private.ma_profile_hidden_from(auth.uid(),p.id)
 and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
   or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and lower(viewer.tipo_usuario)='dev'))
 and (select private.ma_check_current_account_access()) limit 1),false);
$function$


CREATE OR REPLACE FUNCTION private.ma_get_public_profile_share_card(p_username text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select c.share_card_path from public.profiles p join private.user_profile_share_cards c on c.user_id=p.id
 where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
 and not private.ma_profile_hidden_from(auth.uid(),p.id) and private.ma_user_has_active_premium(p.id)
 and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
   or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
 and (select private.ma_check_current_account_access()) limit 1;
$function$


CREATE OR REPLACE FUNCTION private.ma_get_public_profile_theme(p_username text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when private.ma_user_has_active_premium(p.id) then coalesce(t.accent_color,'blue') else 'blue' end
 from public.profiles p left join private.user_profile_themes t on t.user_id=p.id
 where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
 and not private.ma_profile_hidden_from(auth.uid(),p.id)
 and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
   or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
 and (select private.ma_check_current_account_access()) limit 1;
$function$


CREATE OR REPLACE FUNCTION public.get_public_profile_achievements(p_username text)
 RETURNS TABLE(achievement_key text, unlocked_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select ua.achievement_key,ua.unlocked_at from public.user_achievements ua
  join public.profiles p on p.id=ua.user_id
  where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
   and not private.ma_profile_hidden_from(auth.uid(),p.id)
   and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
    or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
  order by ua.unlocked_at asc
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.get_public_profile_level(p_username text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select least(floor(coalesce(up.total_xp,0)::numeric/500)::integer+1,case when p.tipo_usuario='dev' then 100 else 10 end)
  from public.profiles p left join public.user_progress up on up.user_id=p.id
  where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
   and not private.ma_profile_hidden_from(auth.uid(),p.id)
   and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
    or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
  limit 1
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.get_public_profile_has_level5_title(p_username text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select exists(select 1 from public.profiles p where auth.uid() is not null
   and lower(p.username)=lower(trim(p_username)) and not private.ma_profile_hidden_from(auth.uid(),p.id)
   and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
    or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
   and (select count(distinct ulp.phase_number) from public.user_level_progress ulp
    where ulp.user_id=p.id and ulp.level_number=5 and ulp.completed=true)>=10)
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.get_public_profile_trophies(p_username text)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select greatest(count(*)::bigint+coalesce((select sum(a.delta)::bigint from private.friend_challenge_trophy_adjustments a where a.target_user_id=p.id),0),0)::bigint
  from public.profiles p join private.friend_challenges fc on fc.winner_id=p.id
  where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
   and not private.ma_profile_hidden_from(auth.uid(),p.id) and fc.status='completed'
   and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
    or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
   and private.ma_check_current_account_access()
  group by p.id
  union all
  select greatest(coalesce((select sum(a.delta)::bigint from private.friend_challenge_trophy_adjustments a where a.target_user_id=p.id),0),0)::bigint
  from public.profiles p where auth.uid() is not null and lower(p.username)=lower(trim(p_username))
   and not private.ma_profile_hidden_from(auth.uid(),p.id)
   and not exists(select 1 from private.friend_challenges fc where fc.winner_id=p.id and fc.status='completed')
   and (not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
    or exists(select 1 from public.profiles viewer where viewer.id=auth.uid() and viewer.tipo_usuario='dev'))
   and private.ma_check_current_account_access()
 ) q limit 1;
$function$


CREATE OR REPLACE FUNCTION public.get_chat_contacts()
 RETURNS TABLE(request_id uuid, contact_id uuid, display_name text, username text, avatar_path text, tipo_usuario text, friendship_status text, request_direction text, requested_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select f.id,p.id,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then 'user' else p.display_name end,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.username end,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.avatar_path end,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.tipo_usuario end,
   f.status,case when f.status='accepted' then 'friend' when f.requested_by=(select auth.uid()) then 'sent' else 'received' end,
   f.created_at
  from public.friendships f join public.profiles p on p.id=case when f.user_low=(select auth.uid()) then f.user_high else f.user_low end
  where (select auth.uid()) is not null and (f.user_low=(select auth.uid()) or f.user_high=(select auth.uid()))
   and f.status in ('pending','accepted') order by f.updated_at desc
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.get_chat_conversations()
 RETURNS TABLE(conversation_id uuid, contact_id uuid, last_message text, last_message_at timestamp with time zone, has_unread boolean, display_name text, username text, avatar_path text, tipo_usuario text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select * from (
  select c.id,case when c.user_low=(select auth.uid()) then c.user_high else c.user_low end,
   case when left(ultima.body,18)='[[TEACHER_REQUEST:' then
    case when ultima.sender_id=(select auth.uid()) then 'Você: Nova solicitação para professor' else 'Nova solicitação para professor' end
    else case when ultima.sender_id=(select auth.uid()) then 'Você: '||ultima.body else ultima.body end end,
   ultima.created_at,
   exists(select 1 from public.messages m where m.conversation_id=c.id and m.sender_id<>(select auth.uid())
    and m.deleted_at is null and m.created_at>coalesce(leitura.last_read_at,'-infinity'::timestamptz)
    and not exists(select 1 from public.message_hidden h where h.message_id=m.id and h.user_id=(select auth.uid()))),
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then 'user' else p.display_name end,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.username end,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.avatar_path end,
   case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.tipo_usuario end
  from public.conversations c
  join public.profiles p on p.id=case when c.user_low=(select auth.uid()) then c.user_high else c.user_low end
  join lateral (
   select m.body,m.sender_id,m.created_at from public.messages m
   where m.conversation_id=c.id and m.deleted_at is null
    and not exists(select 1 from public.message_hidden h where h.message_id=m.id and h.user_id=(select auth.uid()))
   order by m.created_at desc limit 1
  ) ultima on true
  left join public.conversation_reads leitura on leitura.conversation_id=c.id and leitura.user_id=(select auth.uid())
  where (select auth.uid()) in (c.user_low,c.user_high) and (c.expires_at is null or c.expires_at>now())
   and (select private.chat_pair_can_read(c.user_low,c.user_high))
  order by ultima.created_at desc
 ) q where (select private.ma_check_current_account_access());
$function$


CREATE OR REPLACE FUNCTION public.get_friend_conversation_id(p_contact_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user_id uuid:=(select auth.uid()); v_low uuid; v_high uuid; v_conversation_id uuid;
begin
 if not private.ma_check_current_account_access() then raise exception 'Conta sem permissão de acesso.' using errcode='42501'; end if;
 if v_user_id is null or p_contact_id is null or p_contact_id=v_user_id then raise exception 'Destinatário inválido.'; end if;
 v_low:=least(v_user_id,p_contact_id); v_high:=greatest(v_user_id,p_contact_id);
 select c.id into v_conversation_id from public.conversations c
 where c.user_low=v_low and c.user_high=v_high and (c.expires_at is null or c.expires_at>now())
 and private.chat_pair_can_read(v_low,v_high) limit 1;
 if v_conversation_id is not null then return v_conversation_id; end if;
 if not private.chat_pair_is_allowed(v_low,v_high) then raise exception 'Só é possível conversar com amizades ativas ou com a conta DEV.'; end if;
 delete from public.conversations where user_low=v_low and user_high=v_high and expires_at is not null and expires_at<=now();
 insert into public.conversations(user_low,user_high,expires_at,updated_at) values(v_low,v_high,null,now())
 on conflict(user_low,user_high) do update set expires_at=null,updated_at=now() returning id into v_conversation_id;
 return v_conversation_id;
end;
$function$


CREATE OR REPLACE FUNCTION public.get_chat_contact_profile(p_contact_id uuid)
 RETURNS TABLE(id uuid, display_name text, username text, avatar_path text, tipo_usuario text, is_blocked boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select p.id,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then 'user' else p.display_name end,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then 'user' else p.username end,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.avatar_path end,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.tipo_usuario end,
  private.ma_profile_hidden_from(auth.uid(),p.id)
 from public.profiles p
 where auth.uid() is not null and p.id=p_contact_id and p.id<>auth.uid()
 and exists(select 1 from public.conversations c where c.user_low=least(auth.uid(),p.id)
  and c.user_high=greatest(auth.uid(),p.id) and (c.expires_at is null or c.expires_at>now())
  and private.chat_pair_can_read(c.user_low,c.user_high))
 and private.ma_check_current_account_access() limit 1;
$function$


CREATE OR REPLACE FUNCTION public.get_chat_block_status(p_contact_id uuid)
 RETURNS TABLE(blocked_by_me boolean, blocked_me boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select
  exists(select 1 from private.chat_user_blocks b where b.blocker_id=auth.uid() and b.blocked_id=p_contact_id),
  exists(select 1 from private.chat_user_blocks b where b.blocker_id=p_contact_id and b.blocked_id=auth.uid())
 where auth.uid() is not null and p_contact_id is not null and p_contact_id<>auth.uid()
 and exists(select 1 from public.conversations c where c.user_low=least(auth.uid(),p_contact_id)
  and c.user_high=greatest(auth.uid(),p_contact_id) and (c.expires_at is null or c.expires_at>now())
  and private.chat_pair_can_read(c.user_low,c.user_high))
 and private.ma_check_current_account_access();
$function$


CREATE OR REPLACE FUNCTION public.block_chat_user(p_contact_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user_id uuid:=(select auth.uid());
begin
 if not private.ma_check_current_account_access() then raise exception 'Conta sem permissão de acesso.' using errcode='42501'; end if;
 if v_user_id is null or p_contact_id is null or p_contact_id=v_user_id then raise exception 'Usuário inválido.'; end if;
 if not exists(select 1 from public.conversations c where c.user_low=least(v_user_id,p_contact_id)
  and c.user_high=greatest(v_user_id,p_contact_id) and (c.expires_at is null or c.expires_at>now())
  and private.chat_pair_can_read(c.user_low,c.user_high)) then raise exception 'Não existe uma conversa disponível com este usuário.'; end if;
 insert into private.chat_user_blocks(blocker_id,blocked_id) values(v_user_id,p_contact_id) on conflict do nothing;
 return true;
end;
$function$


CREATE OR REPLACE FUNCTION public.unblock_chat_user(p_contact_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user_id uuid:=(select auth.uid()); v_removed integer;
begin
 if not private.ma_check_current_account_access() then raise exception 'Conta sem permissão de acesso.' using errcode='42501'; end if;
 if v_user_id is null or p_contact_id is null or p_contact_id=v_user_id then raise exception 'Usuário inválido.'; end if;
 delete from private.chat_user_blocks where blocker_id=v_user_id and blocked_id=p_contact_id;
 get diagnostics v_removed=row_count;
 return v_removed>0;
end;
$function$


revoke execute on function public.get_chat_contact_profile(uuid) from public, anon;
revoke execute on function public.get_chat_block_status(uuid) from public, anon;
revoke execute on function public.block_chat_user(uuid) from public, anon;
revoke execute on function public.unblock_chat_user(uuid) from public, anon;
grant execute on function public.get_chat_contact_profile(uuid) to authenticated;
grant execute on function public.get_chat_block_status(uuid) to authenticated;
grant execute on function public.block_chat_user(uuid) to authenticated;
grant execute on function public.unblock_chat_user(uuid) to authenticated;
revoke execute on function private.ma_pair_is_blocked(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.ma_profile_hidden_from(uuid, uuid) from public, anon, authenticated;
