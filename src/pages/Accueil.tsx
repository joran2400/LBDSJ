// Accueil : bandeau de bienvenue avec l'actualité, raccourcis,
// puis les prochains rendez-vous du calendrier.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { CarteEvenement, PastilleDate } from '../components/CarteEvenement'
import { IconeChevron, IconeLieu } from '../components/Icones'
import { tuilesAccueil } from '../components/menu'
import { BlocActualite } from '../components/BlocActualite'
import { BandeauNotifications } from '../components/Notifications'
import { Chargement, Message } from '../components/ui'
import { dateLongue, heure } from '../lib/dates'
import { useAlertesAdmin } from '../lib/alertesAdmin'
import { nouveautesDe, useNouveautes } from '../lib/nouveautes'
import { PointRouge } from '../components/MiseEnPage'
import { CarteSondage } from '../components/CarteSondage'
import { estOuvert, useSondages } from '../lib/sondages'
import { useSouvenirs } from '../lib/ilYA'
import { supabase } from '../lib/supabase'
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
  const typeDe = (e: Evenement) => types?.find((t) => t.code === e.type_code)

  const tuiles = tuilesAccueil(role)
  const nouveautes = useNouveautes()

  return (
    <div className="flex flex-col gap-6">
      {/* Bandeau de bienvenue : actualité choisie par l'admin */}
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
            carteEvenement={(e) => <GrandeCarteEvenement e={e} etat={etatInscriptions(e, typeDe(e))} />} />
        </div>
      </section>

      {message && <Message type="succes">{message}</Message>}

      {role === 'admin' && <AlertesAccueil />}

      {role !== 'invite' && <Anniversaires />}
      {role !== 'invite' && <SondagesOuverts />}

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
                  className={`relative h-full flex items-center justify-center gap-1.5 text-center rounded-2xl bg-white p-3 shadow-sm ring-1 active:scale-[.98] transition flex-col ${
                    nouveautesDe(l.vers, nouveautes) > 0 ? 'ring-erreur/40' : 'ring-mauve/10 hover:ring-mauve/30'}`}
                >
                  {nouveautesDe(l.vers, nouveautes) > 0 && (
                    <span className="absolute top-2 right-2 flex items-center gap-1 text-[10px] font-extrabold uppercase text-erreur">
                      <PointRouge />
                    </span>
                  )}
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

      <IlYA />

      {erreur && <Message type="erreur">{erreur}</Message>}
      {!evenements && !erreur && <Chargement />}
      {aVenir.length > 0 && (
        <Section titre="Calendrier" lien={{ vers: '/calendrier', texte: 'Tout voir' }}>
          {aVenir.slice(0, 4).map((e) => <CarteEvenement key={e.id} evenement={e} type={typeDe(e)} avecRubrique />)}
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

// Grande carte blanche de l'événement mis en actualité, posée sur le bandeau mauve.
function GrandeCarteEvenement({ e, etat }: { e: Evenement; etat: string | null }) {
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

// Bandeau fin « Il y a 6 ans… » : articles des archives parus le même jour (se fait glisser s'il y en a plusieurs).
function IlYA() {
  const souvenirs = useSouvenirs()
  if (!souvenirs.length) return null
  return (
    <section aria-label="Ce jour-là dans les archives" className="-mx-4 px-4 -my-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ul className="flex gap-2">
        {souvenirs.map((s) => (
          <li key={s.id} className={souvenirs.length === 1 ? 'w-full' : 'w-[88%] max-w-md shrink-0'}>
            <Link to={`/archives/${s.id}`} className="flex items-center gap-2.5 min-h-14 px-3 py-1.5 rounded-2xl bg-mauve-clair text-mauve-nuit hover:ring-1 hover:ring-mauve/40 active:scale-[.99] transition">
              <span className="text-xl" aria-hidden="true">🕰️</span>
              <span className="flex-1 min-w-0 leading-tight">
                <span className="block text-sm font-extrabold text-mauve truncate">Souvenez-vous, il y a {s.ans} an{s.ans > 1 && 's'}…</span>
                <span className="block text-sm truncate">{s.titre}{s.exemple && ' (exemple)'}</span>
              </span>
              <span className="shrink-0 inline-flex items-center gap-0.5 h-8 pl-3 pr-2 rounded-full bg-mauve text-white text-xs font-bold">Lire<IconeChevron taille={14} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Anniversaires du jour des licenciés (membres connectés seulement, jamais l'âge).
function Anniversaires() {
  const [noms, setNoms] = useState<{ prenom: string; nom: string }[]>([])
  useEffect(() => {
    supabase.rpc('anniversaires_du_jour').then(({ data }) => setNoms((data ?? []) as { prenom: string; nom: string }[]))
  }, [])
  if (!noms.length) return null
  const liste = noms.map((n) => `${n.prenom} ${n.nom}`)
  const texte = liste.length === 1 ? liste[0] : `${liste.slice(0, -1).join(', ')} et ${liste[liste.length - 1]}`
  return (
    <section aria-label="Anniversaires" className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-50 to-mauve-pale ring-1 ring-amber-200 p-3.5">
      <span className="text-3xl" aria-hidden="true">🎂</span>
      <p className="font-semibold text-gray-800">Joyeux anniversaire à <b className="text-mauve-fonce">{texte}</b> !</p>
    </section>
  )
}

// Sondages ouverts auxquels je suis convié.
function SondagesOuverts() {
  const { sondages } = useSondages()
  const ouverts = (sondages ?? []).filter((s) => estOuvert(s))
  if (!ouverts.length) return null
  return (
    <>
      {ouverts.map((s) => (
        <section key={s.id} aria-label="Sondage" className="rounded-2xl bg-white shadow-sm ring-2 ring-mauve/25 p-4">
          <CarteSondage sondage={s} />
        </section>
      ))}
    </>
  )
}

// Admin : ce qui attend, bien visible en rouge (demandes de compte, liste d'attente, messages).
function AlertesAccueil() {
  const { demandes, attente, messages, photos, desinscriptions, total: totalAlertes } = useAlertesAdmin()
  const { admin_inscriptions: inscrits } = useNouveautes()
  const total = totalAlertes + inscrits
  if (!total) return null
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
  const lignes = [
    demandes > 0 && { vers: '/admin/comptes', texte: `${pluriel(demandes, 'demande')} de compte sociétaire à valider` },
    attente > 0 && { vers: '/admin/liste-attente', texte: `${pluriel(attente, 'nouvelle inscription')} en liste d'attente (12 Heures)` },
    messages > 0 && { vers: '/admin/messages', texte: `${pluriel(messages, 'message')} non lu${messages > 1 ? 's' : ''}` },
    desinscriptions > 0 && { vers: '/admin/desinscriptions', texte: `${pluriel(desinscriptions, 'désinscription')}` },
    photos > 0 && { vers: '/admin/mur', texte: `${pluriel(photos, 'photo')} du mur à valider` },
    inscrits > 0 && { vers: '/admin/inscriptions', texte: `${pluriel(inscrits, 'nouvelle inscription')} aux concours` },
  ].filter((x): x is { vers: string; texte: string } => !!x)
  return (
    <section aria-label="À traiter" className="rounded-2xl bg-red-50 ring-2 ring-erreur p-3 flex flex-col gap-1.5">
      <h2 className="flex items-center gap-2 font-extrabold text-erreur">
        <span className="min-w-6 h-6 px-1.5 rounded-full bg-erreur text-white text-xs grid place-items-center">{total}</span>
        À traiter
      </h2>
      <ul className="flex flex-col gap-1">
        {lignes.map((l) => (
          <li key={l.vers}>
            <Link to={l.vers} className="flex items-center justify-between gap-2 min-h-11 rounded-xl bg-white px-3 font-semibold text-gray-900 ring-1 ring-erreur/30">
              {l.texte}
              <span aria-hidden="true" className="text-erreur font-bold">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
