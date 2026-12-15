-- Nouvelle rubrique du calendrier : « Club » (réunions, repas, assemblée générale…).
-- Seule dans son fichier : une nouvelle valeur de liste n'est utilisable qu'une fois enregistrée.
alter type public.rubrique_cal add value if not exists 'club';
