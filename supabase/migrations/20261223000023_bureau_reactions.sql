-- =====================================================================
-- Discussion du bureau : réactions aux messages avec une émoticône
-- (une réaction par personne et par message, comme sur WhatsApp).
-- Effacées avec le message (au bout de 30 jours ou à sa suppression).
-- =====================================================================

create table public.bureau_reactions (
  message_id  uuid not null references public.bureau_messages (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  emoji       text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  created_at  timestamptz not null default now(),
  primary key (message_id, profile_id)
);
comment on table public.bureau_reactions is 'Réactions (émoticônes) aux messages du bureau.';

-- La réaction est toujours au nom de la personne connectée.
create function public.bureau_reactions_auteur() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.est_bureau() then raise exception 'Vous n''avez pas accès à la discussion du bureau.'; end if;
  new.profile_id := public.mon_profil_id();
  new.created_at := now();
  return new;
end $$;
create trigger bureau_reactions_auteur before insert or update on public.bureau_reactions
  for each row execute function public.bureau_reactions_auteur();

alter table public.bureau_reactions enable row level security;
create policy "réactions : lecture par le groupe" on public.bureau_reactions for select to authenticated
  using (public.est_bureau());
create policy "réactions : je réagis" on public.bureau_reactions for insert to authenticated
  with check (public.est_bureau());
create policy "réactions : je change la mienne" on public.bureau_reactions for update to authenticated
  using (profile_id = public.mon_profil_id()) with check (public.est_bureau());
create policy "réactions : je retire la mienne" on public.bureau_reactions for delete to authenticated
  using (profile_id = public.mon_profil_id());
revoke all on public.bureau_reactions from anon, authenticated;
grant select, insert, update, delete on public.bureau_reactions to authenticated;
grant select, insert, update, delete on public.bureau_reactions to service_role;
alter publication supabase_realtime add table public.bureau_reactions;
