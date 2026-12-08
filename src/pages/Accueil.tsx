// Accueil : bandeau de bienvenue, prochain événement mis en avant, raccourcis,
// puis (pour les membres) mes inscriptions à venir et les prochains rendez-vous.
import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement, PastilleDate } from '../components/CarteEvenement'
import { IconeChevron, IconeLieu } from '../components/Icones'
import { entreesBarre, sectionsMenu } from '../components/menu'
import { Chargement, Message } from '../components/ui'
import { dateLongue, heure } from '../lib/dates'
import {
  COULEURS_RUBRIQUE, estPasse, etatInscriptions, libelleRubrique, trierParDate, useEvenements, useTypesEvenements, type Evenement,
} from '../lib/evenements'
import { useMesInscriptions } from '../lib/useMesInscriptions'

export function Accueil() {
  const { profil, role } = useAuth()
  const message = (useLocation().state as { message?: string } | null)?.message
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  const { inscriptions } = useMesInscriptions()
  useEffect(() => { document.title = 'Accueil – Boule du St Joseph' }, [])

  // Mes inscriptions aux concours à venir, par date.
  const mesAVenir = (inscriptions ?? [])
    .map((i) => ({ i, e: evenements?.find((e) => e.id === i.event_id) }))
    .filter((x): x is { i: typeof x.i; e: Evenement } => !!x.e && !estPasse(x.e))
    .sort((a, b) => a.e.date_debut.localeCompare(b.e.date_debut))

  // Les prochains événements, toutes rubriques confondues (y compris celui en cours aujourd'hui).
  const aVenir = evenements ? trierParDate(evenements.filter((e) => !estPasse(e))) : []
  const [prochain, ...suivants] = aVenir
  const typeDe = (e: Evenement) => types?.find((t) => t.code === e.type_code)

  // Raccourcis : toutes les rubriques du menu sauf l'accueil et celles déjà dans la barre du bas.
  const dansLaBarre = new Set(entreesBarre(role).map((l) => l.vers))
  const raccourcis = sectionsMenu(role).flatMap((s) => s.entrees)
    .filter((l) => l.vers !== '/' && l.vers !== '/connexion')
  const tuiles = [...raccourcis.filter((l) => !dansLaBarre.has(l.vers)), ...raccourcis.filter((l) => dansLaBarre.has(l.vers))]
    .slice(0, 6)

  return (
    <div className="flex flex-col gap-6">
      {/* Bandeau de bienvenue avec le prochain événement */}
      <section className="-mx-4 -mt-5 px-4 pt-5 pb-6 bg-gradient-to-b from-mauve to-mauve-fonce text-white rounded-b-[2rem] shadow-lg shadow-mauve/20">
        <p className="text-white/80 text-sm font-semibold">Club de boule lyonnaise · Mauves</p>
        <h1 id="titre-page" tabIndex={-1} className="text-2xl font-extrabold tracking-tight focus:outline-none">
          {profil ? `Bonjour ${profil.prenom} !` : 'Bienvenue au club !'}
        </h1>

        <h2 className="mt-4 mb-2 text-xs font-bold uppercase tracking-wider text-white/75">Prochain rendez-vous</h2>
        {erreur && <Message type="erreur">{erreur}</Message>}
        {!evenements && !erreur && <Chargement />}
        {evenements && !prochain && (
          <p className="rounded-2xl bg-white/10 ring-1 ring-white/20 p-4">Aucun événement à venir pour le moment.</p>
        )}
        {prochain && <ProchainEvenement e={prochain} etat={etatInscriptions(prochain, typeDe(prochain))} />}
      </section>

      {message && <Message type="succes">{message}</Message>}

      {/* Raccourcis */}
      <section aria-label="Raccourcis">
        <ul className="grid grid-cols-3 gap-2.5">
          {tuiles.map((l) => (
            <li key={l.vers}>
              <Link
                to={l.vers}
                className="h-full flex flex-col items-center justify-center gap-1.5 text-center rounded-2xl bg-white p-3 shadow-sm ring-1 ring-mauve/10 hover:ring-mauve/30 active:scale-[.98] transition"
              >
                <span className="w-11 h-11 rounded-xl bg-mauve-clair text-mauve grid place-items-center">{l.icone(22)}</span>
                <span className="text-xs font-bold leading-tight text-gray-800">{l.court ?? l.libelle}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {role !== 'invite' && (
        <Section titre="Mes inscriptions à venir" lien={mesAVenir.length ? { vers: '/mes-inscriptions', texte: 'Tout voir' } : undefined}>
          {inscriptions && mesAVenir.length === 0 && (
            <p className="rounded-2xl bg-white p-4 text-gray-700 ring-1 ring-mauve/10">
              Vous n'êtes inscrit à aucun concours à venir. Les inscriptions se font depuis le calendrier.
            </p>
          )}
          {mesAVenir.slice(0, 3).map(({ i, e }) => (
            <CarteEvenement key={i.id} evenement={e} type={typeDe(e)} avecRubrique />
          ))}
        </Section>
      )}

      {suivants.length > 0 && (
        <Section titre="Ensuite au calendrier" lien={{ vers: '/calendrier', texte: 'Calendrier' }}>
          {suivants.slice(0, 4).map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} avecRubrique />)}
        </Section>
      )}
    </div>
  )
}

function Section({ titre, lien, children }: { titre: string; lien?: { vers: string; texte: string }; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold text-mauve-nuit">{titre}</h2>
        {lien && (
          <Link to={lien.vers} className="flex items-center gap-0.5 h-9 pl-3 pr-1 rounded-full text-sm font-bold text-mauve hover:bg-mauve-clair">
            {lien.texte}<IconeChevron taille={16} />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

// Grande carte blanche du prochain événement, posée sur le bandeau mauve.
function ProchainEvenement({ e, etat }: { e: Evenement; etat: string | null }) {
  return (
    <Link
      to={`/evenement/${e.id}`}
      className="flex gap-3.5 items-center rounded-2xl bg-white text-gray-900 p-3 shadow-xl shadow-mauve-nuit/20 active:scale-[.99] transition"
    >
      <PastilleDate jour={e.date_debut} grande rubrique={e.rubrique} />
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: COULEURS_RUBRIQUE[e.rubrique].fort }}>{libelleRubrique(e.rubrique, true)}</p>
        <p className="font-extrabold text-lg leading-snug">{e.titre}</p>
        <p className="text-sm text-gray-600 first-letter:uppercase">
          {dateLongue(e.date_debut)}{e.heure && ` · ${heure(e.heure)}`}
        </p>
        {e.lieu && (
          <p className="text-sm text-gray-600 flex items-center gap-1 truncate">
            <IconeLieu taille={14} className="text-mauve shrink-0" />{e.lieu}
          </p>
        )}
        {etat && (
          <span className={`inline-block mt-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            e.inscriptions_possibles ? 'bg-mauve text-white' : 'bg-mauve-clair text-mauve-fonce'
          }`}>{etat}</span>
        )}
      </div>
      <IconeChevron taille={20} className="text-mauve shrink-0" />
    </Link>
  )
}
