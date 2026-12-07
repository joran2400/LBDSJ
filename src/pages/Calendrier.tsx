// Calendrier : 5 onglets (rubriques), vue Liste ou vue Mois. Lecture pour tous.
// L'onglet et la vue choisis sont dans l'adresse (ex. /calendrier?r=federaux&vue=mois)
// pour que le bouton « retour » du téléphone ramène au bon endroit.
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement } from '../components/CarteEvenement'
import { Bouton, BoutonLien, Chargement, ChoixBoutons, Message, Titre } from '../components/ui'
import { aujourdhui } from '../lib/dates'
import {
  RUBRIQUES, aLieuLe, casesDuMois, estPasse, nomDuMois, trierParDate, useEvenements, useTypesEvenements,
  type Evenement, type Rubrique, type TypeEvenement,
} from '../lib/evenements'

export function Calendrier() {
  const { role } = useAuth()
  const [params, setParams] = useSearchParams()
  const rubrique = (RUBRIQUES.find((r) => r.code === params.get('r'))?.code ?? 'secteurs') as Rubrique
  const vue = params.get('vue') === 'mois' ? 'mois' : 'liste'
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  const [voirPasses, setVoirPasses] = useState(false)

  const changer = (r: Rubrique, v: string) => setParams({ r, vue: v }, { replace: true })

  // Événements de l'onglet choisi.
  const duOnglet = useMemo(
    () => trierParDate((evenements ?? []).filter((e) => e.rubrique === rubrique)),
    [evenements, rubrique],
  )
  const typeDe = (e: Evenement) => types?.find((t) => t.code === e.type_code)

  return (
    <div className="flex flex-col gap-4">
      <Titre>Calendrier</Titre>

      {/* Onglets des rubriques : gros boutons qui passent à la ligne si besoin */}
      <nav aria-label="Rubriques du calendrier" className="flex flex-wrap gap-2">
        {RUBRIQUES.map((r) => (
          <button
            key={r.code}
            type="button"
            aria-pressed={r.code === rubrique}
            onClick={() => changer(r.code, vue)}
            className={`min-h-12 px-4 rounded-xl border-2 border-mauve font-semibold ${
              r.code === rubrique ? 'bg-mauve text-white' : 'bg-white text-mauve'
            }`}
          >
            {r.libelle}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <ChoixBoutons
          libelle="Affichage"
          valeur={vue}
          options={[{ valeur: 'liste', libelle: 'Liste' }, { valeur: 'mois', libelle: 'Mois' }]}
          onChange={(v) => changer(rubrique, v)}
        />
        {role === 'admin' && (
          <BoutonLien to={`/admin/evenements/nouveau?rubrique=${rubrique}`}>+ Nouvel événement</BoutonLien>
        )}
      </div>

      {erreur && <Message type="erreur">{erreur}</Message>}
      {!evenements && !erreur && <Chargement />}

      {evenements && vue === 'liste' && (
        <VueListe liste={duOnglet} typeDe={typeDe} voirPasses={voirPasses} setVoirPasses={setVoirPasses} />
      )}
      {evenements && vue === 'mois' && <VueMois liste={duOnglet} typeDe={typeDe} />}
    </div>
  )
}

type PropsVue = { liste: Evenement[]; typeDe: (e: Evenement) => TypeEvenement | undefined }

// ---------- Vue liste chronologique ----------
function VueListe({ liste, typeDe, voirPasses, setVoirPasses }: PropsVue & { voirPasses: boolean; setVoirPasses: (v: boolean) => void }) {
  const aVenir = liste.filter((e) => !estPasse(e))
  const passes = liste.filter((e) => estPasse(e)).reverse() // les plus récents d'abord

  return (
    <div className="flex flex-col gap-3">
      {aVenir.length === 0 && (
        <Message type="info">Aucun événement à venir dans cette rubrique pour le moment.</Message>
      )}
      {aVenir.map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} />)}

      {passes.length > 0 && (
        <Bouton variante="secondaire" className="self-start" onClick={() => setVoirPasses(!voirPasses)}>
          {voirPasses ? 'Cacher les événements passés' : `Voir les événements passés (${passes.length})`}
        </Bouton>
      )}
      {voirPasses && passes.map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} />)}
    </div>
  )
}

// ---------- Vue mois ----------
// La grille sert de repère visuel (jours marqués en mauve) ; la liste du mois
// est affichée en dessous avec de grandes cartes faciles à toucher.
function VueMois({ liste, typeDe }: PropsVue) {
  const [a, m] = aujourdhui().split('-').map(Number)
  const [mois, setMois] = useState({ annee: a, mois: m })
  const cases = casesDuMois(mois.annee, mois.mois)
  const jourJ = aujourdhui()

  const prefixe = `${mois.annee}-${String(mois.mois).padStart(2, '0')}`
  const duMois = liste.filter((e) => e.date_debut.startsWith(prefixe) || (e.date_fin ?? '').startsWith(prefixe)
    || (e.date_debut < prefixe && (e.date_fin ?? '') > prefixe))

  const decaler = (n: number) => {
    const d = new Date(Date.UTC(mois.annee, mois.mois - 1 + n, 1))
    setMois({ annee: d.getUTCFullYear(), mois: d.getUTCMonth() + 1 })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Bouton variante="secondaire" onClick={() => decaler(-1)} aria-label="Mois précédent" className="!text-3xl w-14">‹</Bouton>
        <h2 className="text-xl font-bold text-mauve first-letter:uppercase text-center">{nomDuMois(mois.annee, mois.mois)}</h2>
        <Bouton variante="secondaire" onClick={() => decaler(1)} aria-label="Mois suivant" className="!text-3xl w-14">›</Bouton>
      </div>

      <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, i) => <div key={i} className="font-bold text-gray-700">{j}</div>)}
        {cases.map((jour, i) => {
          if (!jour) return <div key={i} />
          const occupe = liste.some((e) => aLieuLe(e, jour))
          return (
            <div
              key={i}
              className={`rounded-lg py-1.5 font-semibold ${
                occupe ? 'bg-mauve text-white' : 'text-gray-800'
              } ${jour === jourJ ? 'ring-2 ring-mauve ring-offset-1' : ''}`}
            >
              {Number(jour.slice(8))}
            </div>
          )
        })}
      </div>

      {duMois.length === 0
        ? <Message type="info">Aucun événement ce mois-ci dans cette rubrique.</Message>
        : duMois.map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} />)}
    </div>
  )
}
