-- =====================================================================
-- Discussion du bureau (remplace le groupe WhatsApp) :
--  - un seul groupe ; l'admin choisit qui y a accès (il en fait toujours partie) ;
--  - messages texte et photos, mis à jour en direct chez tout le monde ;
--  - chaque nouveau message déclenche, depuis la base elle-même, une notification
--    à tous les membres du groupe (sauf l'auteur) ; une tâche de rattrapage renvoie
--    toutes les 5 minutes celles qui n'auraient pas pu partir ;
--  - messages (et photos) effacés automatiquement après 30 jours.
-- =====================================================================

create table public.bureau_membres (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  ajoute_le  timestamptz not null default now()
);
comment on table public.bureau_membres is 'Personnes qui ont accès à la discussion du bureau (l''admin y a toujours accès).';

-- Ai-je accès à la discussion du bureau ?
create function public.est_bureau() returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_admin()
      or exists (select 1 from public.bureau_membres b where b.profile_id = public.mon_profil_id())
$$;
revoke execute on function public.est_bureau() from public, anon;
grant execute on function public.est_bureau() to authenticated;

alter table public.bureau_membres enable row level security;
create policy "bureau : les membres voient le groupe" on public.bureau_membres for select to authenticated
  using (public.est_bureau());
create policy "bureau : l'admin ajoute" on public.bureau_membres for insert to authenticated with check (public.est_admin());
create policy "bureau : l'admin retire" on public.bureau_membres for delete to authenticated using (public.est_admin());
revoke all on public.bureau_membres from anon;
grant select, insert, delete on public.bureau_membres to authenticated;
grant select, insert, update, delete on public.bureau_membres to service_role;

-- Liste du groupe (prénom et nom), pour l'en-tête de la discussion.
create function public.bureau_liste()
returns table (profile_id uuid, prenom text, nom text, admin boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.prenom, p.nom, p.role = 'admin'
  from public.profiles p
  where public.est_bureau() and p.actif
    and (p.role = 'admin' or exists (select 1 from public.bureau_membres b where b.profile_id = p.id))
  order by p.prenom, p.nom
$$;
revoke execute on function public.bureau_liste() from public, anon;
grant execute on function public.bureau_liste() to authenticated;

-- ---------- Messages ----------
create table public.bureau_messages (
  id          uuid primary key default gen_random_uuid(),
  auteur_id   uuid references public.profiles (id) on delete set null,
  auteur_nom  text not null,
  texte       text check (texte is null or length(texte) <= 4000),
  photo       text,                               -- chemin dans le stockage « bureau »
  created_at  timestamptz not null default now(),
  notifie     boolean not null default false,     -- la notification est partie
  constraint message_non_vide check (length(trim(coalesce(texte, ''))) > 0 or photo is not null)
);
comment on table public.bureau_messages is 'Discussion du bureau (effacée au bout de 30 jours).';
create index bureau_messages_recents on public.bureau_messages (created_at desc);
create index bureau_messages_a_notifier on public.bureau_messages (created_at) where not notifie;

create function public.bureau_messages_envoi() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p public.profiles;
begin
  if not public.est_bureau() then raise exception 'Vous n''avez pas accès à la discussion du bureau.'; end if;
  select * into p from public.profiles where id = public.mon_profil_id();
  new.auteur_id := p.id;
  new.auteur_nom := p.prenom || ' ' || p.nom;
  new.texte := nullif(trim(new.texte), '');
  new.created_at := now();
  new.notifie := false;
  if new.photo is not null and new.photo not like auth.uid()::text || '/%' then
    raise exception 'Photo invalide.';
  end if;
  return new;
end $$;
create trigger bureau_messages_envoi before insert on public.bureau_messages
  for each row execute function public.bureau_messages_envoi();

alter table public.bureau_messages enable row level security;
create policy "bureau : lecture par le groupe" on public.bureau_messages for select to authenticated
  using (public.est_bureau());
create policy "bureau : envoi par le groupe" on public.bureau_messages for insert to authenticated
  with check (public.est_bureau());
create policy "bureau : l'auteur ou l'admin efface" on public.bureau_messages for delete to authenticated
  using (public.est_admin() or (public.est_bureau() and auteur_id = public.mon_profil_id()));
revoke all on public.bureau_messages from anon, authenticated;
grant select, insert, delete on public.bureau_messages to authenticated;
grant select, insert, update, delete on public.bureau_messages to service_role;
alter publication supabase_realtime add table public.bureau_messages;

-- ---------- Messages non lus ----------
create table public.bureau_lectures (
  profile_id  uuid primary key references public.profiles (id) on delete cascade,
  lu_jusqu_a  timestamptz not null default now()
);
alter table public.bureau_lectures enable row level security;   -- accès par les fonctions seulement
revoke all on public.bureau_lectures from anon, authenticated;
grant select, insert, update, delete on public.bureau_lectures to service_role;

create function public.bureau_non_lus() returns int
language sql stable security definer set search_path = public as $$
  select case when not public.est_bureau() then 0 else (
    select count(*)::int from public.bureau_messages m
    where m.auteur_id is distinct from public.mon_profil_id()
      and m.created_at > coalesce((select l.lu_jusqu_a from public.bureau_lectures l where l.profile_id = public.mon_profil_id()),
                                  '-infinity'::timestamptz))
  end
$$;
revoke execute on function public.bureau_non_lus() from public, anon;
grant execute on function public.bureau_non_lus() to authenticated;

create function public.bureau_marquer_lu() returns void
language sql security definer set search_path = public as $$
  insert into public.bureau_lectures (profile_id, lu_jusqu_a)
  select public.mon_profil_id(), now() where public.est_bureau()
  on conflict (profile_id) do update set lu_jusqu_a = now()
$$;
revoke execute on function public.bureau_marquer_lu() from public, anon;
grant execute on function public.bureau_marquer_lu() to authenticated;

-- ---------- Photos : stockage privé, compressées par l'application ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bureau', 'bureau', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "bureau : le groupe voit les photos" on storage.objects for select to authenticated
  using (bucket_id = 'bureau' and public.est_bureau());
create policy "bureau : envoi dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'bureau' and public.est_bureau() and (storage.foldername(name))[1] = auth.uid()::text);
create policy "bureau : l'auteur ou l'admin efface une photo" on storage.objects for delete to authenticated
  using (bucket_id = 'bureau' and (public.est_admin() or (storage.foldername(name))[1] = auth.uid()::text));

-- Mur des photos : les photos sont compressées par l'application ; on refuse les fichiers lourds.
update storage.buckets set file_size_limit = 2097152 where id = 'mur';

-- ---------- Notification de chaque nouveau message ----------
-- Envoyée par la base elle-même (et non par le téléphone de l'auteur) : elle part même si
-- l'auteur ferme l'application juste après avoir envoyé.
create function public.bureau_prevenir() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://ketnvrsflepdfddximws.supabase.co/functions/v1/bureau',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('action', 'nouveau', 'id', new.id),
    timeout_milliseconds := 30000);
  return new;
exception when others then
  return new;   -- jamais bloquer l'envoi du message : la tâche de rattrapage s'en chargera
end $$;
create trigger bureau_prevenir after insert on public.bureau_messages
  for each row execute function public.bureau_prevenir();

-- Toutes les 5 minutes : notifications en retard (s'il y en a) et effacement des messages de plus de 30 jours.
do $$
begin
  perform cron.unschedule(jobname) from cron.job where jobname = 'lbdsj-bureau';
  perform cron.schedule('lbdsj-bureau', '*/5 * * * *', $job$
    select net.http_post(
      url := 'https://ketnvrsflepdfddximws.supabase.co/functions/v1/bureau',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{"action": "entretien"}'::jsonb,
      timeout_milliseconds := 30000)
  $job$);
end $$;
