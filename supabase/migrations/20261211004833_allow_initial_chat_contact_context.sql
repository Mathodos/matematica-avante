-- Allow opening a first conversation with an authorized contact (accepted friend or DEV).
-- Existing blocked conversations remain readable but their profile identity stays masked.
create or replace function public.get_chat_contact_profile(p_contact_id uuid)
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
 where auth.uid() is not null and p.id=p_contact_id and p.id<>auth.uid()
 and (
   private.chat_pair_is_allowed(least(auth.uid(),p.id),greatest(auth.uid(),p.id))
   or exists(select 1 from public.conversations c
     where c.user_low=least(auth.uid(),p.id)
       and c.user_high=greatest(auth.uid(),p.id)
       and (c.expires_at is null or c.expires_at>now())
       and private.chat_pair_can_read(c.user_low,c.user_high))
 )
 and private.ma_check_current_account_access() limit 1;
$$;
