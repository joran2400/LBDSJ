-- =====================================================================
-- Alertes de l'administrateur : nouvelles inscriptions en liste d'attente
-- (12 Heures) pas encore vues, et mise à jour en direct des compteurs rouges
-- (messages non lus, demandes de compte, liste d'attente).
-- =====================================================================
alter table public.twelve_hours_waitlist
  add column vue boolean not null default false;  -- l'admin a-t-il vu cette inscription ?
update public.twelve_hours_waitlist set vue = true;  -- les inscriptions déjà là sont considérées comme vues

create policy "admin marque vue" on public.twelve_hours_waitlist for update to authenticated
  using (public.est_admin()) with check (public.est_admin());
grant update (vue) on public.twelve_hours_waitlist to authenticated;

-- Temps réel : les compteurs de l'admin changent dès qu'une demande arrive
-- (seul l'admin reçoit ces changements : ils suivent les droits de lecture).
do $$
declare t text;
begin
  foreach t in array array['contact_messages', 'demandes_compte', 'twelve_hours_waitlist'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
