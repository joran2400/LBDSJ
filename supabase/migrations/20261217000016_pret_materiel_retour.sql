-- =====================================================================
-- Prêt de matériel :
--  - le club de l'emprunteur devient facultatif (seul « Prêté à » est obligatoire) ;
--  - date de retour prévue (facultative) ;
--  - le matériel rendu est supprimé (pas d'historique) : on efface ceux déjà marqués « rendu ».
-- =====================================================================
alter table public.prets_materiel drop constraint pret_emprunteur;
alter table public.prets_materiel add constraint pret_emprunteur check (
  pour_nous or length(trim(coalesce(emprunteur_prenom, ''))) > 0
);
comment on column public.prets_materiel.emprunteur_prenom is '« Prêté à » : nom de la personne (obligatoire sauf pour soi-même).';
comment on column public.prets_materiel.emprunteur_nom is 'Club de la personne (facultatif).';

alter table public.prets_materiel
  add column date_retour_prevue date check (date_retour_prevue is null or date_retour_prevue >= date_pret);
comment on column public.prets_materiel.date_retour_prevue is 'Date de retour prévue (facultative).';

delete from public.prets_materiel where rendu;
