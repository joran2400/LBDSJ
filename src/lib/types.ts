// Types de données partagés dans l'application.

export type Role = 'societaire' | 'licencie' | 'admin'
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
  telephone: string | null
  role: Role
  peut_se_connecter: boolean
  actif: boolean
  doit_changer_mdp: boolean
}

export const CATEGORIES: Categorie[] = ['M3', 'M4', 'F3', 'F4', 'Veteran']

export const LIBELLE_CATEGORIE: Record<Categorie, string> = {
  M3: 'M3', M4: 'M4', F3: 'F3', F4: 'F4', Veteran: 'Vétéran',
}

export const LIBELLE_ROLE: Record<Role, string> = {
  societaire: 'Sociétaire',
  licencie: 'Licencié',
  admin: 'Administrateur',
}
