-- Preserve old conversation URLs that identify the contact by username.
-- This RPC only returns a masked identity when the viewer is blocked and an
-- existing readable conversation still exists.
create or replace function public.get_chat_contact_profile_by_username(p_username text)
returns table(id uuid,display_name text,username text,avatar_path text,tipo_usuario text,is_blocked boolean)
language sql stable security definer set search_path=''
as $$
 select p.id,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then 'user' else p.display_name end,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then 'user' else p.username end,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.avatar_path end,
  case when private.ma_profile_hidden_from(auth.uid(),p.id) then null else p.tipo_usuario end,
  private.ma_profile_hidden_from(auth.uid(),p.id)
 from public.profiles p
 where auth.uid() is not null
  and lower(p.username)=lower(trim(p_username))
  and p.id<>auth.uid()
  and (
   private.chat_pair_is_allowed(least(auth.uid(),p.id),greatest(auth.uid(),p.id))
   or exists(select 1 from public.conversations c
    where c.user_low=least(auth.uid(),p.id)
     and c.user_high=greatest(auth.uid(),p.id)
     and (c.expires_at is null or c.expires_at>now())
     and private.chat_pair_can_read(c.user_low,c.user_high))
  )
  and (
   not exists(select 1 from public.account_restrictions ar
    where ar.user_id=p.id and ar.restriction_type='pending_deletion')
   or exists(select 1 from public.profiles viewer
    where viewer.id=auth.uid() and viewer.tipo_usuario='dev')
  )
  and private.ma_check_current_account_access()
 limit 1;
$$;
revoke execute on function public.get_chat_contact_profile_by_username(text) from public,anon;
grant execute on function public.get_chat_contact_profile_by_username(text) to authenticated;
