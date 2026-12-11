-- Hide blocked accounts from the public teacher directory.
create or replace function public.get_public_teacher_profiles()
returns table(id uuid,display_name text,username text,avatar_path text,bio text,formation text,specialties text[])
language sql stable security definer set search_path=''
as $$
 select * from (
  select p.id,p.display_name,p.username,p.avatar_path,p.bio,tr.formation,
   coalesce(tr.specialties,array[]::text[]) ||
   case when nullif(btrim(tr.other_specialty),'') is not null then array[btrim(tr.other_specialty)] else array[]::text[] end as specialties
  from public.profiles p
  left join lateral (
   select r.formation,r.specialties,r.other_specialty
   from public.teacher_requests r
   where r.user_id=p.id and r.status in ('aprovada','aprovado')
   order by coalesce(r.decided_at,r.updated_at,r.created_at) desc
   limit 1
  ) tr on true
  where auth.uid() is not null
   and p.tipo_usuario='professor'
   and not private.ma_profile_hidden_from(auth.uid(),p.id)
   and not exists(select 1 from public.account_restrictions ar where ar.user_id=p.id and ar.restriction_type='pending_deletion')
  order by lower(p.display_name),lower(p.username)
 ) ma_guarded
 where (select private.ma_check_current_account_access());
$$;
