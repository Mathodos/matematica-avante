-- Aplica a mesma proteção de acesso de conta usada nas mensagens.
create policy "ma_account_access_guard"
on public.message_reactions
for all
to authenticated
using (private.ma_check_current_account_access())
with check (private.ma_check_current_account_access());
