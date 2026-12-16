// Calendrier : tous les événements (« Tout ») ou une rubrique, en vue Liste ou Mois.
// Le filtre et la vue choisis sont dans l'adresse (ex. /calendrier?r=federaux&vue=mois)
// pour que le bouton « retour » du téléphone ramène au bon endroit.
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement } from '../components/CarteEvenement'
import { BoutonLien, Chargement, Message, Titre } from '../components/ui'
import { aujourdhui, dateLongue } from '../lib/dates'
import { IdsNouveaux, useIdsNouveaux, useVu } from '../lib/nouveautes'
import {
  COULEURS_RUBRIQUE, RUBRIQUES, aLieuLe, casesDuMois, estPasse, nomDuMois, trierParDate, useEvenements, useTypesEvenements,
  type Evenement, type Rubrique, type TypeEvenement,
} from '../lib/evenements'

type Filtre = Rubrique | 'tout'

export function Calendrier() {
  const { role } = useAuth()
  const [params, setParams] = useSearchParams()
  const filtre: Filtre = (RUBRIQUES.find((r) => r.code === params.get('r'))?.code ?? 'tout')
  const vue = params.get('vue') === 'mois' ? 'mois' : 'liste'
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  // Nouveaux événements depuis ma dernière visite : marqués « Nouveau ».
  const nouveaux = useIdsNouveaux('evenement', useVu('calendrier'))

  const changer = (r: Filtre, v: string) =>
    setParams(r === 'tout' ? { vue: v } : { r, vue: v }, { replace: true })

  // Événements du filtre choisi, par date.
  const filtres = useMemo(
    () => trierParDate((evenements ?? []).filter((e) => filtre === 'tout' || e.rubrique === filtre)),
    [evenements, filtre],
  )
  const typeDe = (e: Evenement) => types?.find((t) => t.code === e.type_code)
  const nombre = (r: Filtre) =>
    (evenements ?? []).filter((e) => !estPasse(e) && (r === 'tout' || e.rubrique === r)).length

  return (
    <IdsNouveaux.Provider value={nouveaux}>
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Titre>Calendrier et inscriptions</Titre>
        {/* Sélecteur Liste / Mois */}
        <div className="inline-flex p-1 rounded-xl bg-mauve-clair" role="group" aria-label="Affichage">
          {(['liste', 'mois'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={vue === v}
              onClick={() => changer(filtre, v)}
              className={`h-9 px-3.5 rounded-lg text-sm font-bold transition-colors ${
                vue === v ? 'bg-mauve text-white shadow-sm' : 'text-mauve-fonce'
              }`}
            >
              {v === 'liste' ? 'Liste' : 'Mois'}
            </button>
          ))}
        </div>
      </div>

      {/* Filtres : une ligne qui défile horizontalement */}
      <nav aria-label="Filtrer le calendrier" className="defilement-x -mx-4 px-4">
        <div className="flex gap-2 w-max pb-1">
          {([{ code: 'tout', court: 'Tout' }, ...RUBRIQUES] as { code: Filtre; court: string }[]).map((r) => {
            const actif = r.code === filtre
            const n = nombre(r.code)
            const couleur = r.code === 'tout' ? null : COULEURS_RUBRIQUE[r.code]
            return (
              <button
                key={r.code}
                type="button"
                aria-pressed={actif}
                onClick={() => changer(r.code, vue)}
                style={actif && couleur ? { background: couleur.fort } : undefined}
                className={`h-10 px-4 rounded-full text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  actif ? 'bg-mauve text-white shadow-md shadow-mauve/30' : 'bg-white text-mauve-fonce ring-1 ring-mauve/20 hover:bg-mauve-clair'
                }`}
              >
                {/* Pastille de couleur : sert aussi de légende */}
                {couleur && (
                  <span className={`w-2.5 h-2.5 rounded-full ${actif ? 'ring-2 ring-white' : ''}`} style={{ background: couleur.fort }} aria-hidden="true" />
                )}
                {r.court}
                {evenements && n > 0 && (
                  <span className={`min-w-5 h-5 px-1 rounded-full text-[11px] grid place-items-center ${actif ? 'bg-white/25' : 'bg-mauve-clair'}`}>
                    {n}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </nav>

      {role === 'admin' && (
        <BoutonLien to={`/admin/evenements/nouveau${filtre === 'tout' ? '' : `?rubrique=${filtre}`}`}>+ Nouvel événement</BoutonLien>
      )}

      {erreur && <Message type="erreur">{erreur}</Message>}
      {!evenements && !erreur && <Chargement />}

      {evenements && vue === 'liste' && <VueListe liste={filtres} typeDe={typeDe} avecRubrique={filtre === 'tout'} />}
      {evenements && vue === 'mois' && <VueMois liste={filtres} typeDe={typeDe} avecRubrique={filtre === 'tout'} />}
    </div>
    </IdsNouveaux.Provider>
  )
}

type PropsVue = { liste: Evenement[]; typeDe: (e: Evenement) => TypeEvenement | undefined; avecRubrique: boolean }

// Regroupe des événements par mois : [["décembre 2026", [...]], ...]
function parMois(liste: Evenement[]): [string, Evenement[]][] {
  const groupes = new Map<string, Evenement[]>()
  for (const e of liste) {
    const [a, m] = e.date_debut.split('-').map(Number)
    const cle = nomDuMois(a, m)
    groupes.set(cle, [...(groupes.get(cle) ?? []), e])
  }
  return [...groupes.entries()]
}

function TitreMois({ children }: { children: string }) {
  return (
    <h2 className="sticky top-16 z-10 -mx-4 px-4 py-2 bg-mauve-pale/95 backdrop-blur text-sm font-extrabold uppercase tracking-wider text-mauve first-letter:uppercase">
      {children}
    </h2>
  )
}

// ---------- Vue liste chronologique, groupée par mois ----------
function VueListe({ liste, typeDe, avecRubrique }: PropsVue) {
  const [voirPasses, setVoirPasses] = useState(false)
  const aVenir = liste.filter((e) => !estPasse(e))
  const passes = liste.filter((e) => estPasse(e)).reverse() // les plus récents d'abord

  return (
    <div className="flex flex-col gap-2">
      {aVenir.length === 0 && <Message type="info">Aucun événement à venir pour le moment.</Message>}
      {parMois(aVenir).map(([mois, evs]) => (
        <section key={mois} className="flex flex-col gap-2">
          <TitreMois>{mois}</TitreMois>
          {evs.map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} avecRubrique={avecRubrique} />)}
        </section>
      ))}

      {passes.length > 0 && (
        <button
          type="button"
          onClick={() => setVoirPasses(!voirPasses)}
          className="self-center mt-3 h-10 px-4 rounded-full text-sm font-bold text-mauve bg-white ring-1 ring-mauve/20 hover:bg-mauve-clair"
        >
          {voirPasses ? 'Cacher les événements passés' : `Voir les événements passés (${passes.length})`}
        </button>
      )}
      {voirPasses && (
        <section className="flex flex-col gap-2">
          <TitreMois>Événements passés</TitreMois>
          {passes.map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} avecRubrique={avecRubrique} />)}
        </section>
      )}
    </div>
  )
}

// ---------- Vue mois ----------
// Les jours avec un événement sont marqués en mauve. On touche un jour pour ne voir
// que ses événements ; sinon, la liste du mois entier est affichée dessous.
function VueMois({ liste, typeDe, avecRubrique }: PropsVue) {
  const jourJ = aujourdhui()
  const [a, m] = jourJ.split('-').map(Number)
  const [mois, setMois] = useState({ annee: a, mois: m })
  const [jourChoisi, setJourChoisi] = useState<string | null>(null)
  const cases = casesDuMois(mois.annee, mois.mois)

  const prefixe = `${mois.annee}-${String(mois.mois).padStart(2, '0')}`
  const duMois = liste.filter((e) => e.date_debut.startsWith(prefixe) || (e.date_fin ?? '').startsWith(prefixe)
    || (e.date_debut < prefixe && (e.date_fin ?? '') > prefixe))
  const affiches = jourChoisi ? duMois.filter((e) => aLieuLe(e, jourChoisi)) : duMois

  const decaler = (n: number) => {
    const d = new Date(Date.UTC(mois.annee, mois.mois - 1 + n, 1))
    setMois({ annee: d.getUTCFullYear(), mois: d.getUTCMonth() + 1 })
    setJourChoisi(null)
  }

  const flecheCss = 'w-10 h-10 grid place-items-center rounded-full text-2xl font-bold text-white hover:bg-white/15'

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl overflow-hidden bg-white shadow-sm ring-1 ring-mauve/10">
        {/* Bandeau du mois */}
        <div className="flex items-center justify-between px-2 py-2 bg-gradient-to-r from-mauve-fonce to-mauve text-white">
          <button type="button" onClick={() => decaler(-1)} aria-label="Mois précédent" className={flecheCss}>‹</button>
          <h2 className="font-extrabold first-letter:uppercase">{nomDuMois(mois.annee, mois.mois)}</h2>
          <button type="button" onClick={() => decaler(1)} aria-label="Mois suivant" className={flecheCss}>›</button>
        </div>

        <div className="grid grid-cols-7 gap-1 p-2 text-center">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, i) => (
            <div key={i} aria-hidden="true" className="text-[11px] font-bold text-gray-500 py-1">{j}</div>
          ))}
          {cases.map((jour, i) => {
            if (!jour) return <div key={i} />
            const duJour = liste.filter((e) => aLieuLe(e, jour))
            const nb = duJour.length
            // Rubriques du jour (sans doublon) : la 1re colore la case, les autres font des points.
            const rubriques = [...new Set(duJour.map((e) => e.rubrique))]
            const choisi = jour === jourChoisi
            const estAujourdhui = jour === jourJ
            return (
              <button
                key={i}
                type="button"
                disabled={nb === 0}
                aria-pressed={choisi}
                aria-label={`${dateLongue(jour)}${nb ? ` : ${nb} événement${nb > 1 ? 's' : ''}` : ''}`}
                onClick={() => setJourChoisi(choisi ? null : jour)}
                style={nb ? { background: COULEURS_RUBRIQUE[rubriques[0]].fort } : undefined}
                className={`relative aspect-square max-h-12 w-full rounded-xl text-sm font-bold grid place-items-center transition ${
                  nb ? 'text-white hover:brightness-110' : 'text-gray-700'
                } ${choisi ? 'ring-[3px] ring-offset-2 ring-mauve-nuit scale-105' : ''} ${estAujourdhui && !nb ? 'ring-2 ring-mauve text-mauve' : ''}`}
              >
                {Number(jour.slice(8))}
                {rubriques.length > 1 && (
                  <span className="absolute bottom-1 flex gap-0.5">
                    {rubriques.slice(1).map((r) => (
                      <span key={r} className="w-1.5 h-1.5 rounded-full ring-1 ring-white" style={{ background: COULEURS_RUBRIQUE[r].fort }} />
                    ))}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <Legende rubriques={[...new Set(liste.map((e) => e.rubrique))]} />
      </div>

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-mauve first-letter:uppercase">
          {jourChoisi ? dateLongue(jourChoisi) : `Tout le mois (${duMois.length})`}
        </h3>
        {jourChoisi && (
          <button type="button" onClick={() => setJourChoisi(null)} className="h-9 px-3 rounded-full text-sm font-bold text-mauve hover:bg-mauve-clair">
            Tout le mois
          </button>
        )}
      </div>
      {affiches.length === 0
        ? <Message type="info">Aucun événement ce mois-ci.</Message>
        : affiches.map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} avecRubrique={avecRubrique} />)}
    </div>
  )
}

// Légende des couleurs (seulement les rubriques présentes dans la liste affichée).
function Legende({ rubriques }: { rubriques: Rubrique[] }) {
  if (rubriques.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1.5 px-3 py-2.5 border-t border-mauve/10 bg-mauve-pale/60" aria-label="Légende des couleurs">
      {RUBRIQUES.filter((r) => rubriques.includes(r.code)).map((r) => (
        <li key={r.code} className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
          <span className="w-3 h-3 rounded" style={{ background: COULEURS_RUBRIQUE[r.code].fort }} aria-hidden="true" />
          {r.court}
        </li>
      ))}
    </ul>
  )
}
