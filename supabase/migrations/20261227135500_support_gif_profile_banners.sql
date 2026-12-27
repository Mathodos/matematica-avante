update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'profile-banners';

drop policy if exists "Usuário pode enviar seu próprio banner" on storage.objects;
create policy "Usuário pode enviar seu próprio banner"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-banners'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and storage.filename(name) ~ '^banner-[0-9a-f-]{36}[.](webp|png|jpeg|gif)$'
);

drop policy if exists "Usuário pode excluir seu próprio banner" on storage.objects;
create policy "Usuário pode excluir seu próprio banner"
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-banners'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and storage.filename(name) ~ '^banner-[0-9a-f-]{36}[.](webp|png|jpeg|gif)$'
);

alter table private.user_profile_banners
drop constraint if exists user_profile_banners_path_format;

alter table private.user_profile_banners
add constraint user_profile_banners_path_format
check (
  banner_path ~ ('^' || user_id::text || '/banner-[0-9a-f-]{36}[.](webp|png|jpeg|gif)$')
);

create or replace function private.ma_set_my_profile_banner(p_banner_path text)
returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_path text := nullif(trim(coalesce(p_banner_path, '')), '');
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not private.ma_check_current_account_access() then
    raise exception 'Conta sem permissão de acesso.' using errcode = '42501';
  end if;
  if not private.ma_user_has_active_premium(v_user_id) then
    raise exception 'A personalização de perfil exige acesso Premium.' using errcode = '42501';
  end if;
  if v_path is null then
    delete from private.user_profile_banners where user_id = v_user_id;
    return null;
  end if;
  if v_path !~ ('^' || v_user_id::text || '/banner-[0-9a-f-]{36}[.](webp|png|jpeg|gif)$') then
    raise exception 'Caminho de banner inválido.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'profile-banners' and o.name = v_path and o.owner_id = v_user_id::text
  ) then
    raise exception 'O arquivo do banner não pertence à conta autenticada.' using errcode = '42501';
  end if;
  insert into private.user_profile_banners(user_id, banner_path, updated_at)
  values (v_user_id, v_path, now())
  on conflict (user_id) do update set banner_path = excluded.banner_path, updated_at = now();
  return v_path;
end;
$function$;
