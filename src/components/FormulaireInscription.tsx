// Formulaire d'inscription à un concours (création ou modification).
//
// Deux formulaires selon le type d'événement :
//   - ÉQUIPE (secteurs, fédéraux) : liste des joueurs. Chaque coéquipier est soit
//     choisi dans la liste des membres du club, soit saisi (joueur d'un autre club).
//   - SOCIÉTAIRES : case « Je joue » + nombre de repas.
//
// Mode « admin » : l'administrateur inscrit n'importe qui (il n'est pas ajouté d'office).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import type { Evenement, TypeEvenement } from '../lib/evenements'
import {
  chargerMembres, enregistrerInscription, joueursTries, nomComplet, texteNbJoueurs, verifierEquipe,
  type Inscription, type JoueurSaisi, type MembreClub,
} from '../lib/inscriptions'
import { CATEGORIES, LIBELLE_CATEGORIE, type Categorie } from '../lib/types'
import { Bouton, CaseACocher, Carte, Champ, Liste, Message } from './ui'

type Props = {
  evenement: Evenement
  type: TypeEvenement           // règles de l'équipe (pour un fédéral : celles de la catégorie choisie)
  formule?: string | null       // fédéraux : catégorie choisie (ex. 'fed_simple_f4')
  existante?: Inscription
  admin?: boolean
  apresEnregistrement: () => void
  annuler: () => void
}

export function FormulaireInscription({ evenement, type, formule = null, existante, admin = false, apresEnregistrement, annuler }: Props) {
  const { profil } = useAuth()
  const equipe = type.format === 'equipe'
  const max = type.joueurs_max ?? 1

  // ---------- Valeurs de départ ----------
  const depart = (): JoueurSaisi[] => {
    if (existante) {
      return joueursTries(existante).map((j) => ({
        profile_id: j.profile_id, nom: j.nom, prenom: j.prenom ?? '', n_licence: j.n_licence ?? '', categorie: j.categorie ?? '',
      }))
    }
    if (!admin && profil) {
      return [{ profile_id: profil.id, nom: profil.nom, prenom: profil.prenom, n_licence: profil.n_licence ?? '', categorie: profil.categorie ?? '' }]
    }
    return []
  }
  const [joueurs, setJoueurs] = useState<JoueurSaisi[]>(depart)
  const [joue, setJoue] = useState(existante ? existante.joue : true)
  const [nbRepas, setNbRepas] = useState(existante ? existante.nb_repas : 0)
  const [membres, setMembres] = useState<MembreClub[] | null>(null)
  const [ajout, setAjout] = useState<'club' | 'autre' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => { void chargerMembres().then(setMembres) }, [])

  const maj = (i: number, champs: Partial<JoueurSaisi>) =>
    setJoueurs((l) => l.map((j, k) => (k === i ? { ...j, ...champs } : j)))
  const retirer = (i: number) => setJoueurs((l) => l.filter((_, k) => k !== i))
  const ajouter = (j: JoueurSaisi) => { setJoueurs((l) => [...l, j]); setAjout(null); setErreur(null) }

  // Un non-admin ne peut pas se retirer de sa propre équipe.
  const estMoi = (j: JoueurSaisi) => !admin && j.profile_id === profil?.id

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (equipe) {
      const probleme = verifierEquipe(joueurs, type)
      if (probleme) { setErreur(probleme); return }
    } else {
      if (joueurs.length !== 1) { setErreur('Choisissez la personne à inscrire.'); return }
      if (!joue && nbRepas < 1) { setErreur('Cochez « Je joue » ou indiquez au moins un repas.'); return }
    }
    setEnvoi(true)
    try {
      await enregistrerInscription({ id: existante?.id, eventId: evenement.id, joueurs, joue, nbRepas: equipe ? 0 : nbRepas, formule })
      apresEnregistrement()
    } catch (err) {
      setErreur((err as Error).message)
      setEnvoi(false)
    }
  }

  return (
    <form onSubmit={valider} className="flex flex-col gap-4" noValidate>
      {equipe ? (
        <>
          <Message type="info">
            Il faut <strong>{texteNbJoueurs(type)}</strong>{admin ? '' : ' (vous compris)'}. Actuellement : {joueurs.length}.
          </Message>

          <ol className="flex flex-col gap-3">
            {joueurs.map((j, i) => (
              <li key={i}>
                <Carte className="flex flex-col gap-3">
                  <p className="font-bold text-base">
                    {i + 1}. {nomComplet(j)} {estMoi(j) && <span className="text-mauve">(vous)</span>}
                  </p>
                  <p className="text-gray-700">
                    {j.profile_id ? 'Membre du club' : 'Autre club'}
                    {j.n_licence && ` · Licence ${j.n_licence}`}
                  </p>
                  {type.demande_categorie && (
                    <Liste libelle="Catégorie" value={j.categorie}
                      onChange={(e) => maj(i, { categorie: e.target.value as Categorie | '' })}>
                      <option value="">— Choisir —</option>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{LIBELLE_CATEGORIE[c]}</option>)}
                    </Liste>
                  )}
                  {!estMoi(j) && (
                    <Bouton variante="danger" className="self-start" onClick={() => retirer(i)}>Retirer ce joueur</Bouton>
                  )}
                </Carte>
              </li>
            ))}
          </ol>

          {joueurs.length < max && !ajout && (
            <div className="flex flex-col sm:flex-row gap-2">
              <Bouton variante="secondaire" onClick={() => setAjout('club')}>+ Joueur du club</Bouton>
              <Bouton variante="secondaire" onClick={() => setAjout('autre')}>+ Joueur d'un autre club</Bouton>
            </div>
          )}
          {ajout === 'club' && (
            <ChoixMembre membres={membres} dejaChoisis={joueurs} onChoisir={ajouter} onFermer={() => setAjout(null)} licenciesSeulement />
          )}
          {ajout === 'autre' && (
            <SaisieAutreClub demandeCategorie={type.demande_categorie} onAjouter={ajouter} onFermer={() => setAjout(null)} />
          )}
        </>
      ) : (
        <>
          {/* Concours sociétaires */}
          {admin && (
            joueurs.length === 0
              ? <ChoixMembre membres={membres} dejaChoisis={joueurs} onChoisir={(j) => setJoueurs([j])} />
              : (
                <Carte className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="font-bold text-base">{nomComplet(joueurs[0])}</p>
                  {!existante && <Bouton variante="secondaire" onClick={() => setJoueurs([])}>Changer</Bouton>}
                </Carte>
              )
          )}
          <CaseACocher libelle={admin ? 'Joue au concours' : 'Je joue'} coche={joue} onChange={setJoue}
            aide="Décochez pour réserver uniquement le repas." />
          <div className="flex flex-col gap-1">
            <p className="font-semibold">Nombre de repas</p>
            <div className="flex items-center gap-3">
              <Bouton variante="secondaire" className="w-12 !text-xl" aria-label="Un repas de moins"
                disabled={nbRepas <= 0} onClick={() => setNbRepas(nbRepas - 1)}>−</Bouton>
              <span className="text-2xl font-extrabold w-10 text-center" aria-live="polite">{nbRepas}</span>
              <Bouton variante="secondaire" className="w-12 !text-xl" aria-label="Un repas de plus"
                disabled={nbRepas >= 50} onClick={() => setNbRepas(nbRepas + 1)}>+</Bouton>
            </div>
          </div>
        </>
      )}

      {erreur && <Message type="erreur">{erreur}</Message>}
      <Bouton type="submit" pleineLargeur disabled={envoi}>
        {envoi ? 'Enregistrement…' : existante ? 'Enregistrer les modifications' : 'Valider l\'inscription'}
      </Bouton>
      <Bouton variante="secondaire" pleineLargeur onClick={annuler}>Annuler</Bouton>
    </form>
  )
}

// ---------- Choix d'un membre du club (avec recherche) ----------
function ChoixMembre({ membres, dejaChoisis, onChoisir, onFermer, licenciesSeulement = false }: {
  membres: MembreClub[] | null
  dejaChoisis: JoueurSaisi[]
  onChoisir: (j: JoueurSaisi) => void
  onFermer?: () => void
  licenciesSeulement?: boolean
}) {
  const [recherche, setRecherche] = useState('')
  const proposes = useMemo(() => {
    const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const r = simple(recherche.trim())
    return (membres ?? [])
      .filter((m) => !dejaChoisis.some((j) => j.profile_id === m.id))
      // Pour une équipe : les membres qui ont un n° de licence.
      .filter((m) => !licenciesSeulement || m.n_licence)
      .filter((m) => !r || simple(`${m.nom} ${m.prenom}`).includes(r))
  }, [membres, dejaChoisis, recherche, licenciesSeulement])

  return (
    <Carte className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-mauve">Choisir un membre du club</h3>
      <Champ libelle="Rechercher un nom" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      {!membres && <p>Chargement…</p>}
      {membres && proposes.length === 0 && <p>Aucun membre trouvé.</p>}
      <ul className="flex flex-col gap-2 max-h-80 overflow-y-auto">
        {proposes.map((m) => (
          <li key={m.id}>
            <button type="button"
              onClick={() => onChoisir({ profile_id: m.id, nom: m.nom, prenom: m.prenom, n_licence: m.n_licence ?? '', categorie: m.categorie ?? '' })}
              className="w-full text-left min-h-11 px-4 py-2 rounded-xl bg-white ring-1 ring-mauve/15 hover:ring-mauve/40">
              <span className="font-semibold">{m.nom} {m.prenom}</span>
              {m.categorie && <span className="text-gray-700"> · {LIBELLE_CATEGORIE[m.categorie]}</span>}
            </button>
          </li>
        ))}
      </ul>
      {onFermer && <Bouton variante="secondaire" className="self-start" onClick={onFermer}>Fermer</Bouton>}
    </Carte>
  )
}

// ---------- Saisie d'un joueur d'un autre club ----------
function SaisieAutreClub({ demandeCategorie, onAjouter, onFermer }: {
  demandeCategorie: boolean; onAjouter: (j: JoueurSaisi) => void; onFermer: () => void
}) {
  const [j, setJ] = useState<JoueurSaisi>({ profile_id: null, nom: '', prenom: '', n_licence: '', categorie: '' })
  const [erreur, setErreur] = useState<string | null>(null)
  const ok = () => {
    if (!j.nom.trim() || !j.prenom.trim() || !j.n_licence.trim()) { setErreur('Indiquez le nom, le prénom et le n° de licence.'); return }
    if (demandeCategorie && !j.categorie) { setErreur('Indiquez la catégorie.'); return }
    onAjouter({ ...j, nom: j.nom.trim().toUpperCase(), prenom: j.prenom.trim() })
  }
  return (
    <Carte className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-mauve">Joueur d'un autre club</h3>
      <Champ libelle="N° de licence" required value={j.n_licence} onChange={(e) => setJ({ ...j, n_licence: e.target.value })} />
      <Champ libelle="Nom" required value={j.nom} onChange={(e) => setJ({ ...j, nom: e.target.value })} />
      <Champ libelle="Prénom" required value={j.prenom} onChange={(e) => setJ({ ...j, prenom: e.target.value })} />
      <Liste libelle="Catégorie" required={demandeCategorie} value={j.categorie}
        onChange={(e) => setJ({ ...j, categorie: e.target.value as Categorie | '' })}>
        <option value="">— Choisir —</option>
        {CATEGORIES.map((c) => <option key={c} value={c}>{LIBELLE_CATEGORIE[c]}</option>)}
      </Liste>
      {erreur && <Message type="erreur">{erreur}</Message>}
      <div className="flex flex-wrap gap-2">
        <Bouton onClick={ok}>Ajouter ce joueur</Bouton>
        <Bouton variante="secondaire" onClick={onFermer}>Fermer</Bouton>
      </div>
    </Carte>
  )
}
