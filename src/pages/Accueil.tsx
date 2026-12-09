// Accueil : bandeau de bienvenue, prochain événement mis en avant, raccourcis,
// puis les prochains rendez-vous du calendrier.
import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement, PastilleDate } from '../components/CarteEvenement'
import { IconeChevron, IconeLieu } from '../components/Icones'
import { tuilesAccueil } from '../components/menu'
import { BlocActualite } from '../components/BlocActualite'
import { BandeauNotifications } from '../components/Notifications'
import { Chargement, Message } from '../components/ui'
import { dateLongue, heure } from '../lib/dates'
import {
  COULEURS_RUBRIQUE, estPasse, etatInscriptions, libelleRubrique, trierParDate, useEvenements, useTypesEvenements, type Evenement,
} from '../lib/evenements'

export function Accueil() {
  const { profil, role } = useAuth()
  const message = (useLocation().state as { message?: string } | null)?.message
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  useEffect(() => { document.title = 'Accueil – Boule du St Joseph' }, [])

  // Les prochains événements, toutes rubriques confondues (y compris celui en cours aujourd'hui).
  const aVenir = evenements ? trierParDate(evenements.filter((e) => !estPasse(e))) : []
  const [prochain, ...suivants] = aVenir
  const typeDe = (e: Evenement) => types?.find((t) => t.code === e.type_code)

  const tuiles = tuilesAccueil(role)

  return (
    <div className="flex flex-col gap-6">
      {/* Bandeau de bienvenue : actualité choisie par l'admin, puis prochain événement */}
      <section className="-mx-4 -mt-5 px-4 pt-5 pb-6 bg-gradient-to-b from-mauve to-mauve-fonce text-white rounded-b-[2rem] shadow-lg shadow-mauve/20">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/15 ring-1 ring-white/25 px-3 py-1 text-[13px] font-semibold text-white/95 mb-2">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-white/80" />
          <span>Club de boule lyonnaise – <strong className="font-extrabold tracking-wide">MAUVES</strong> (Ardèche)</span>
        </p>
        <h1 id="titre-page" tabIndex={-1} className="text-2xl font-extrabold tracking-tight focus:outline-none">
          {profil ? `Bonjour ${profil.prenom} !` : 'Bienvenue au club !'}
        </h1>

        <div className="mt-4">
          <BlocActualite evenements={evenements}
            carteEvenement={(e) => <ProchainEvenement e={e} etat={etatInscriptions(e, typeDe(e))} />} />
        </div>

        <h2 className="mt-5 mb-2 text-xs font-bold uppercase tracking-wider text-white/75">Prochain rendez-vous</h2>
        {erreur && <Message type="erreur">{erreur}</Message>}
        {!evenements && !erreur && <Chargement />}
        {evenements && !prochain && (
          <p className="rounded-2xl bg-white/10 ring-1 ring-white/20 p-4">Aucun événement à venir pour le moment.</p>
        )}
        {prochain && <ProchainEvenement e={prochain} etat={etatInscriptions(prochain, typeDe(prochain))} />}
      </section>

      {message && <Message type="succes">{message}</Message>}

      <BandeauNotifications />

      {/* Raccourcis */}
      <section aria-label="Raccourcis">
        <ul className="grid grid-cols-3 gap-2.5">
          {tuiles.map((l) => (
            <li key={l.vers}>
              {l.reserve ? (
                // Réservé aux membres : grisé et non cliquable pour un invité.
                <div aria-disabled="true" title="Réservé aux membres"
                  className="h-full flex flex-col items-center justify-center gap-1.5 text-center rounded-2xl bg-gray-100 p-3 ring-1 ring-gray-200 opacity-60 cursor-not-allowed select-none">
                  <span className="w-11 h-11 rounded-xl bg-gray-200 text-gray-500 grid place-items-center">{l.icone(22)}</span>
                  <span className="text-xs font-bold leading-tight text-gray-500">{l.court ?? l.libelle}</span>
                </div>
              ) : (
                <Link
                  to={l.vers}
                  className="h-full flex flex-col items-center justify-center gap-1.5 text-center rounded-2xl bg-white p-3 shadow-sm ring-1 ring-mauve/10 hover:ring-mauve/30 active:scale-[.98] transition"
                >
                  <span className="w-11 h-11 rounded-xl bg-mauve-clair text-mauve grid place-items-center">{l.icone(22)}</span>
                  <span className="text-xs font-bold leading-tight text-gray-800">{l.court ?? l.libelle}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
        {role === 'invite' && (
          <p className="mt-3 text-sm text-gray-600 text-center">
            Les rubriques grisées sont réservées aux membres.{' '}
            <Link to="/connexion" className="font-bold text-mauve underline">Se connecter</Link>
            {' · '}
            <Link to="/demande-compte" className="font-bold text-mauve underline">Demander un compte (si sociétaire)</Link>
          </p>
        )}
      </section>

      {suivants.length > 0 && (
        <Section titre="Calendrier" lien={{ vers: '/calendrier', texte: 'Tout voir' }}>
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
