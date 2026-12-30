// Liens vers une rubrique de l'application, écrits par l'admin dans ses textes avec « @ » :
// en tapant « @arch », l'application propose « Archives du club » et écrit @[Archives du club].
// À l'affichage, @[Archives du club] devient un bouton qui ouvre la rubrique.
import { CATEGORIES_ARCHIVES } from './archives'
import { RUBRIQUES } from './evenements'

export type LienRubrique = { libelle: string; vers: string; groupe: string }

// Page Facebook du club (s'ouvre dans l'application Facebook ou un nouvel onglet).
export const FACEBOOK_CLUB = 'https://www.facebook.com/profile.php?id=61557577928880'

// Lien vers un autre site (et non une rubrique de l'application).
export const estExterne = (vers: string) => /^https?:\/\//.test(vers)

export const LIENS_RUBRIQUES: LienRubrique[] = [
  { libelle: 'Accueil', vers: '/', groupe: 'Rubriques' },
  { libelle: 'Calendrier', vers: '/calendrier', groupe: 'Rubriques' },
  { libelle: '12 Heures Boulistes', vers: '/12-heures', groupe: 'Rubriques' },
  { libelle: 'Archives du club', vers: '/archives', groupe: 'Rubriques' },
  { libelle: 'Photos des archives', vers: '/archives?vue=photos', groupe: 'Rubriques' },
  { libelle: 'Mur des photos', vers: '/mur', groupe: 'Rubriques' },
  { libelle: 'Mes inscriptions', vers: '/mes-inscriptions', groupe: 'Rubriques' },
  { libelle: 'Boulodrome', vers: '/boulodrome', groupe: 'Rubriques' },
  { libelle: 'Documents', vers: '/documents', groupe: 'Rubriques' },
  { libelle: 'Contact', vers: '/contact', groupe: 'Rubriques' },
  { libelle: 'Facebook LBDSJ', vers: FACEBOOK_CLUB, groupe: 'Rubriques' },
  { libelle: 'Mon compte', vers: '/compte', groupe: 'Rubriques' },
  { libelle: "Installer l'application", vers: '/installer', groupe: 'Rubriques' },
  { libelle: 'Demander un compte', vers: '/demande-compte', groupe: 'Rubriques' },
  ...RUBRIQUES.map((r) => ({ libelle: `Calendrier : ${r.libelle}`, vers: `/calendrier?r=${r.code}`, groupe: 'Calendrier' })),
  ...CATEGORIES_ARCHIVES.map((c) => ({ libelle: `Archives : ${c.libelle}`, vers: `/archives?c=${c.code}`, groupe: 'Archives' })),
]

// Sans accents ni majuscules, pour comparer.
export function simplifier(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

// Rubrique d'un lien @[...] (null si le nom n'existe plus : le texte reste affiché tel quel).
export function trouverRubrique(libelle: string): LienRubrique | null {
  const cle = simplifier(libelle) === 'page facebook du club' ? 'facebook lbdsj' : simplifier(libelle) // ancien nom
  return LIENS_RUBRIQUES.find((r) => simplifier(r.libelle) === cle) ?? null
}

// Suggestions pour ce qui est tapé après « @ » : chaque mot tapé doit commencer un mot du nom.
export function suggestionsRubriques(tape: string, max = 8): LienRubrique[] {
  const mots = simplifier(tape).split(/[\s:]+/).filter(Boolean)
  if (mots.length === 0) return LIENS_RUBRIQUES.filter((r) => r.groupe === 'Rubriques').slice(0, max)
  return LIENS_RUBRIQUES.filter((r) => {
    const motsNom = simplifier(r.libelle).split(/[\s:'’()–-]+/).filter(Boolean)
    return mots.every((m) => motsNom.some((n) => n.startsWith(m)))
  }).slice(0, max)
}

// Ce qui est en train d'être tapé après un « @ », juste avant le curseur (null : pas de @ en cours).
export function arobaseEnCours(texte: string, curseur: number): { debut: number; tape: string } | null {
  const avant = texte.slice(0, curseur)
  const m = avant.match(/(^|\s)@([^\s@[\]][^\n@[\]]{0,30})?$/)
  if (!m) return null
  const tape = m[2] ?? ''
  return { debut: curseur - tape.length - 1, tape }
}
