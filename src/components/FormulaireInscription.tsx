// Formulaire d'inscription à un concours (création ou modification).
//
// Deux formulaires selon le type d'événement :
//   - ÉQUIPE (secteurs, fédéraux) : liste des joueurs. Chaque coéquipier est soit
//     choisi dans la liste des membres du club, soit saisi (joueur d'un autre club).
//     La division (et la qualité de vétéran) d'un membre du club vient de sa fiche : elle
//     n'est pas modifiable. Pour un joueur d'un autre club, on choisit parmi les divisions
//     autorisées dans ce concours. Capitaine obligatoire dès 2 joueurs.
//     Repas du midi de l'équipe si l'admin l'a activé sur l'événement (secteurs).
//   - SOCIÉTAIRES : case « Je joue » + nombre de repas.
//
// Mode « admin » : l'administrateur inscrit n'importe qui (il n'est pas ajouté d'office).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { peutJouer, texteDivisions, type Evenement, type TypeEvenement } from '../lib/evenements'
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

// Compteur − / + (repas)
function Compteur({ valeur, changer, libelle }: { valeur: number; changer: (n: number) => void; libelle: string }) {
  return (
    <div className="flex items-center gap-3">
      <Bouton variante="secondaire" className="w-12 !text-xl" aria-label={`${libelle} : un de moins`}
        disabled={valeur <= 0} onClick={() => changer(valeur - 1)}>−</Bouton>
      <span className="text-2xl font-extrabold w-10 text-center" aria-live="polite">{valeur}</span>
      <Bouton variante="secondaire" className="w-12 !text-xl" aria-label={`${libelle} : un de plus`}
        disabled={valeur >= 50} onClick={() => changer(valeur + 1)}>+</Bouton>
    </div>
  )
}

export function FormulaireInscription({ evenement, type, formule = null, existante, admin = false, apresEnregistrement, annuler }: Props) {
  const { profil } = useAuth()
  const equipe = type.format === 'equipe'
  const max = type.joueurs_max ?? 1
  const regle = texteDivisions(type)
  // Divisions proposées pour un joueur d'un autre club : celles du concours (sinon toutes).
  const divisionsPossibles = type.categories_autorisees.length ? type.categories_autorisees : CATEGORIES

  // ---------- Valeurs de départ ----------
  const depart = (): JoueurSaisi[] => {
    if (existante) {
      return joueursTries(existante).map((j) => ({
        profile_id: j.profile_id, nom: j.nom, prenom: j.prenom ?? '', n_licence: j.n_licence ?? '', categorie: j.categorie ?? '',
        veteran: j.veteran, capitaine: j.capitaine, club: j.club ?? '',
      }))
    }
    if (!admin && profil) {
      return [{
        profile_id: profil.id, nom: profil.nom, prenom: profil.prenom, n_licence: profil.n_licence ?? '',
        categorie: profil.categorie ?? '', veteran: profil.veteran, capitaine: true, club: '',
      }]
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

  const retirer = (i: number) => setJoueurs((l) => {
    const reste = l.filter((_, k) => k !== i)
    // Le capitaine retiré : le premier joueur restant devient capitaine.
    if (l[i]?.capitaine && reste.length) reste[0] = { ...reste[0], capitaine: true }
    return reste
  })
  const ajouter = (j: JoueurSaisi) => {
    setJoueurs((l) => [...l, { ...j, capitaine: l.length === 0 }])
    setAjout(null); setErreur(null)
  }
  const choisirCapitaine = (i: number) => setJoueurs((l) => l.map((j, k) => ({ ...j, capitaine: k === i })))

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
      await enregistrerInscription({
        id: existante?.id, eventId: evenement.id, joueurs, joue,
        nbRepas: equipe ? (evenement.repas_midi ? nbRepas : 0) : nbRepas, formule,
      })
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
            {regle && <><br />Divisions : <strong>{regle}</strong>.</>}
          </Message>

          <ol className="flex flex-col gap-3">
            {joueurs.map((j, i) => (
              <li key={i}>
                <Carte className={`flex flex-col gap-3 ${j.capitaine && joueurs.length > 1 ? '!ring-2 !ring-mauve' : ''}`}>
                  <p className="font-bold text-base">
                    {i + 1}. {nomComplet(j)} {estMoi(j) && <span className="text-mauve">(vous)</span>}
                  </p>
                  <p className="text-gray-700">
                    {j.profile_id ? 'Membre du club' : (j.club || 'Autre club')}
                    {j.n_licence && ` · Licence ${j.n_licence}`}
                    {j.categorie && <> · <strong>{LIBELLE_CATEGORIE[j.categorie]}</strong></>}
                    {j.veteran && ' · Vétéran'}
                  </p>
                  {max > 1 && (
                    <label className="flex items-center gap-3 min-h-11 cursor-pointer font-semibold">
                      <input type="radio" name="capitaine" className="size-5 accent-mauve" checked={j.capitaine}
                        onChange={() => choisirCapitaine(i)} />
                      Capitaine de l'équipe
                    </label>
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
            <ChoixMembre membres={membres} dejaChoisis={joueurs} onChoisir={ajouter} onFermer={() => setAjout(null)}
              licenciesSeulement type={type} />
          )}
          {ajout === 'autre' && (
            <SaisieAutreClub divisions={divisionsPossibles} veteransSeulement={type.veterans_seulement}
              onAjouter={ajouter} onFermer={() => setAjout(null)} />
          )}

          {evenement.repas_midi && (
            <Carte className="flex flex-col gap-2">
              <p className="font-bold text-base">Repas du midi pour l'équipe</p>
              <Compteur valeur={nbRepas} changer={setNbRepas} libelle="Repas du midi" />
              <p className="text-sm text-gray-700">
                Le repas n'est remboursé que si le joueur a joué le matin.
              </p>
            </Carte>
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
            <Compteur valeur={nbRepas} changer={setNbRepas} libelle="Repas" />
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
// Pour une équipe : seulement les membres qui ont le droit de jouer dans ce concours (division, vétéran).
function ChoixMembre({ membres, dejaChoisis, onChoisir, onFermer, licenciesSeulement = false, type }: {
  membres: MembreClub[] | null
  dejaChoisis: JoueurSaisi[]
  onChoisir: (j: JoueurSaisi) => void
  onFermer?: () => void
  licenciesSeulement?: boolean
  type?: TypeEvenement
}) {
  const [recherche, setRecherche] = useState('')
  const proposes = useMemo(() => {
    const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const r = simple(recherche.trim())
    return (membres ?? [])
      .filter((m) => !dejaChoisis.some((j) => j.profile_id === m.id))
      // Pour une équipe : les membres qui ont un n° de licence.
      .filter((m) => !licenciesSeulement || m.n_licence)
      .filter((m) => !type || peutJouer(type, m))
      .filter((m) => !r || simple(`${m.nom} ${m.prenom}`).includes(r))
  }, [membres, dejaChoisis, recherche, licenciesSeulement, type])

  return (
    <Carte className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-mauve">Choisir un membre du club</h3>
      {type && texteDivisions(type) && (
        <p className="text-sm text-gray-700">Seuls les membres qui peuvent jouer dans ce concours sont proposés ({texteDivisions(type)}).</p>
      )}
      <Champ libelle="Rechercher un nom" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      {!membres && <p>Chargement…</p>}
      {membres && proposes.length === 0 && <p>Aucun membre trouvé.</p>}
      <ul className="flex flex-col gap-2 max-h-80 overflow-y-auto">
        {proposes.map((m) => (
          <li key={m.id}>
            <button type="button"
              onClick={() => onChoisir({
                profile_id: m.id, nom: m.nom, prenom: m.prenom, n_licence: m.n_licence ?? '', categorie: m.categorie ?? '',
                veteran: m.veteran, capitaine: false, club: '',
              })}
              className="w-full text-left min-h-11 px-4 py-2 rounded-xl bg-white ring-1 ring-mauve/15 hover:ring-mauve/40">
              <span className="font-semibold">{m.nom} {m.prenom}</span>
              {m.categorie && <span className="text-gray-700"> · {LIBELLE_CATEGORIE[m.categorie]}</span>}
              {m.veteran && <span className="text-gray-700"> · Vétéran</span>}
            </button>
          </li>
        ))}
      </ul>
      {onFermer && <Bouton variante="secondaire" className="self-start" onClick={onFermer}>Fermer</Bouton>}
    </Carte>
  )
}

// ---------- Saisie d'un joueur d'un autre club ----------
function SaisieAutreClub({ divisions, veteransSeulement, onAjouter, onFermer }: {
  divisions: Categorie[]; veteransSeulement: boolean; onAjouter: (j: JoueurSaisi) => void; onFermer: () => void
}) {
  const [j, setJ] = useState<JoueurSaisi>({
    profile_id: null, nom: '', prenom: '', n_licence: '', categorie: divisions.length === 1 ? divisions[0] : '',
    veteran: false, capitaine: false, club: '',
  })
  const [erreur, setErreur] = useState<string | null>(null)
  const ok = () => {
    if (!j.nom.trim() || !j.prenom.trim() || !j.n_licence.trim() || !j.club.trim()) { setErreur('Indiquez le nom, le prénom, le n° de licence et le club.'); return }
    if (!j.categorie) { setErreur('Indiquez la division.'); return }
    if (veteransSeulement && !j.veteran) { setErreur('Ce concours est réservé aux vétérans.'); return }
    onAjouter({ ...j, nom: j.nom.trim().toUpperCase(), prenom: j.prenom.trim(), club: j.club.trim() })
  }
  return (
    <Carte className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-mauve">Joueur d'un autre club</h3>
      <Champ libelle="N° de licence" required value={j.n_licence} onChange={(e) => setJ({ ...j, n_licence: e.target.value })} />
      <Champ libelle="Nom" required value={j.nom} onChange={(e) => setJ({ ...j, nom: e.target.value })} />
      <Champ libelle="Prénom" required value={j.prenom} onChange={(e) => setJ({ ...j, prenom: e.target.value })} />
      <Champ libelle="Club" required maxLength={100} value={j.club} onChange={(e) => setJ({ ...j, club: e.target.value })} />
      <Liste libelle="Division" required value={j.categorie}
        onChange={(e) => setJ({ ...j, categorie: e.target.value as Categorie | '' })}>
        {divisions.length > 1 && <option value="">— Choisir —</option>}
        {divisions.map((c) => <option key={c} value={c}>{LIBELLE_CATEGORIE[c]}</option>)}
      </Liste>
      <CaseACocher libelle="Vétéran" coche={j.veteran} onChange={(v) => setJ({ ...j, veteran: v })}
        aide={veteransSeulement ? 'Obligatoire : ce concours est réservé aux vétérans.' : undefined} />
      {erreur && <Message type="erreur">{erreur}</Message>}
      <div className="flex flex-wrap gap-2">
        <Bouton onClick={ok}>Ajouter ce joueur</Bouton>
        <Bouton variante="secondaire" onClick={onFermer}>Fermer</Bouton>
      </div>
    </Carte>
  )
}
