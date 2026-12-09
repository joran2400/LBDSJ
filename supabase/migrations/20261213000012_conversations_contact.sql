-- =====================================================================
-- Contact : une vraie conversation. Après la réponse de l'administrateur,
-- la personne peut répondre à son tour, autant de fois que nécessaire.
-- Chaque ligne de reponses_messages est un échange du fil, écrit soit par
-- l'administrateur (de_admin = true), soit par l'auteur du message.
-- Les réponses de l'auteur passent par le serveur (fonction formulaire-public).
-- =====================================================================
alter table public.reponses_messages
  add column de_admin boolean not null default true;
comment on column public.reponses_messages.de_admin is
  'true = écrit par l''administrateur ; false = réponse de l''auteur du message.';

-- Date du dernier échange, pour classer les conversations (la plus active en haut).
alter table public.contact_messages
  add column dernier_echange timestamptz not null default now();
update public.contact_messages m
  set dernier_echange = greatest(m.created_at, coalesce((select max(created_at) from public.reponses_messages r where r.message_id = m.id), m.created_at));

create function public.maj_dernier_echange() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.contact_messages set dernier_echange = new.created_at where id = new.message_id;
  return new;
end $$;
revoke execute on function public.maj_dernier_echange() from public, anon, authenticated;
create trigger dernier_echange after insert on public.reponses_messages
  for each row execute function public.maj_dernier_echange();
