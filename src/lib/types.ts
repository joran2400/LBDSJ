// Types de données partagés dans l'application.

export type Role = 'societaire' | 'licencie' | 'admin'
// « Veteran » : ancienne valeur (avant la case Vétéran) ; elle n'est plus proposée.
export type Categorie = 'M3' | 'M4' | 'F3' | 'F4' | 'Veteran'

// Fiche d'un membre (table "profiles").
export type Profil = {
  id: string
  auth_user_id: string | null
  email: string | null
  nom: string
  prenom: string
  n_licence: string | null
  categorie: Categorie | null
  veteran: boolean
  date_naissance: string | null   // "AAAA-MM-JJ" (licenciés) : la case vétéran est alors automatique
  telephone: string | null
  role: Role
  peut_se_connecter: boolean
  actif: boolean
  doit_changer_mdp: boolean
  // Alerte « cotisation à mettre à jour » envoyée par l'admin (vide = pas d'alerte)
  alerte_cotisation?: string | null
}

// Divisions proposées (la qualité de vétéran est une case à part, cumulable).
export const CATEGORIES: Categorie[] = ['M3', 'M4', 'F3', 'F4']

export const LIBELLE_CATEGORIE: Record<Categorie, string> = {
  M3: 'M3', M4: 'M4', F3: 'F3', F4: 'F4', Veteran: 'À préciser',
}

export const LIBELLE_ROLE: Record<Role, string> = {
  societaire: 'Sociétaire',
  licencie: 'Licencié',
  admin: 'Administrateur',
}
