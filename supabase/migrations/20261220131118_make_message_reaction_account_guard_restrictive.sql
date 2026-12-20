-- Garante que o bloqueio global de contas seja aplicado como política restritiva.
drop policy "ma_account_access_guard" on public.message_reactions;

create policy "ma_account_access_guard"
on public.message_reactions
as restrictive
for all
to authenticated
using (private.ma_check_current_account_access())
with check (private.ma_check_current_account_access());
