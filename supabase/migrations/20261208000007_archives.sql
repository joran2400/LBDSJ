-- =====================================================================
-- Archives du club : les articles de l'ancien blog (2013 → 2026) et les
-- nouveaux articles écrits par l'administrateur.
-- Lecture : tout le monde, même sans compte (comme l'ancien blog).
-- Ajout / modification / suppression : l'administrateur seulement.
-- =====================================================================

create table public.archives (
  id           uuid primary key default gen_random_uuid(),
  titre        text not null check (length(trim(titre)) > 0),
  categorie    text not null default 'actualites' check (categorie in (
                 'actualites', 'championnats_france', 'championnat_as', 'douze_heures',
                 'revue_presse', 'programmes', 'photos')),
  publie_le    date not null default public.aujourdhui_paris(),
  texte        text not null default '',          -- paragraphes séparés par une ligne vide, **gras**, [lien](adresse)
  photos       text[] not null default '{}',      -- chemins dans le stockage « archives » (la 1re = couverture)
  documents    jsonb not null default '[]',       -- [{ "nom": "...", "chemin": "..." }] (PDF)
  videos       text[] not null default '{}',      -- adresses YouTube / Dailymotion
  ancien_lien  text unique,                       -- adresse sur l'ancien blog (articles importés)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.archives is 'Articles des archives du club (ancien blog importé + nouveaux articles).';
create index archives_par_date on public.archives (publie_le desc);

create trigger archives_updated_at before update on public.archives
  for each row execute function public.maj_updated_at();

alter table public.archives enable row level security;
create policy "archives : lecture pour tous" on public.archives
  for select to anon, authenticated using (true);
create policy "archives : admin ajoute" on public.archives
  for insert to authenticated with check (public.est_admin());
create policy "archives : admin modifie" on public.archives
  for update to authenticated using (public.est_admin()) with check (public.est_admin());
create policy "archives : admin supprime" on public.archives
  for delete to authenticated using (public.est_admin());

revoke all on public.archives from anon, authenticated;
grant select on public.archives to anon;
grant select, insert, update, delete on public.archives to authenticated;
grant select, insert, update, delete on public.archives to service_role;

-- ---------- Photos et PDF des archives (stockage public) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('archives', 'archives', true, 15728640,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "archives : admin ajoute un fichier" on storage.objects for insert to authenticated
  with check (bucket_id = 'archives' and public.est_admin());
create policy "archives : admin modifie un fichier" on storage.objects for update to authenticated
  using (bucket_id = 'archives' and public.est_admin());
create policy "archives : admin supprime un fichier" on storage.objects for delete to authenticated
  using (bucket_id = 'archives' and public.est_admin());
create policy "archives : admin liste les fichiers" on storage.objects for select to authenticated
  using (bucket_id = 'archives' and public.est_admin());
