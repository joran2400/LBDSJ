// Partie « Inscriptions » du détail d'un événement :
// bouton « S'inscrire » si la personne y a droit, nombre d'équipes (secteurs / fédéraux),
// ou la raison pour laquelle on ne peut pas s'inscrire.
// Fédéraux : un bouton par catégorie (ex. « Simple F3 » / « Simple F4 »).
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/Auth'
import type { Evenement, TypeEvenement } from '../lib/evenements'
import { FORMATIONS, estPasse, formulesDe, formulesPermises, peutJouer, texteDivisions, texteEquipes, useTypesEvenements } from '../lib/evenements'
import { CLE_DEMANDE, texteNbJoueurs } from '../lib/inscriptions'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { BoutonLien, Carte, Message } from './ui'
import { BoutonsPieces } from './BlocsEvenement'

export function BlocInscription({ evenement: e, type }: { evenement: Evenement; type: TypeEvenement }) {
  const { role, profil } = useAuth()
  const [nbEquipes, setNbEquipes] = useState<number | null>(null)
  const [dejaInscrit, setDejaInscrit] = useState<boolean | null>(null)
  const types = useTypesEvenements()
  const toutesFormules = types ? formulesDe(type, types) : []
  // Fédéraux : seulement les catégories auxquelles j'ai droit.
  const formules = formulesPermises(toutesFormules, profil ?? null)

  useEffect(() => {
    if (role === 'invite' || type.format === 'aucune') return
    // Le nombre n'est donné par la base que si on a le droit de le voir (sinon : vide).
    supabase.rpc('nb_equipes', { p_event: e.id }).then(({ data }) => setNbEquipes(typeof data === 'number' ? data : null))
    if (profil) {
      supabase.from('registration_players').select('id').eq('event_id', e.id).eq('profile_id', profil.id)
        .then(({ data }) => setDejaInscrit((data?.length ?? 0) > 0))
    }
  }, [e.id, role, profil, type.format])

  if (type.format === 'aucune') return null

  const passe = estPasse(e)
  const droit = role === 'admin' || role === 'licencie' || (role === 'societaire' && !type.reserve_licencies)
  const ouvert = !!e.inscriptions_possibles
  // Concours sans formule : ma division (et vétéran) me permet-elle de jouer ?
  const regle = toutesFormules.length === 0 ? texteDivisions(type) : null
  const maDivisionOk = toutesFormules.length > 0 || !profil || peutJouer(type, profil)
  const maDivision = `${profil?.categorie ?? 'division non renseignée'}${profil?.veteran ? ', vétéran' : ''}`

  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Inscriptions</h2>

      {nbEquipes !== null && (
        <p className="text-base">
          <strong>{nbEquipes}</strong>{' '}
          {type.format === 'equipe' && toutesFormules.length === 0
            ? (type.joueurs_max === 1 ? `joueur${nbEquipes > 1 ? 's' : ''} inscrit${nbEquipes > 1 ? 's' : ''}` : `équipe${nbEquipes > 1 ? 's' : ''} inscrite${nbEquipes > 1 ? 's' : ''}`)
            : `inscription${nbEquipes > 1 ? 's' : ''}`}
        </p>
      )}

      {regle && <p className="text-gray-700">Divisions : <strong>{regle}</strong></p>}

      {role === 'invite' && !passe && <p>Connectez-vous avec votre compte du club pour vous inscrire.</p>}
      {role === 'societaire' && type.reserve_licencies && <Message type="info">Ce concours est réservé aux licenciés.</Message>}

      {role !== 'invite' && role !== 'admin' && droit && (
        dejaInscrit
          ? (
            <>
              <Message type="succes">Vous êtes inscrit à ce concours.</Message>
              <BoutonLien to="/mes-inscriptions" variante="secondaire">Voir mes inscriptions</BoutonLien>
            </>
          )
          : ouvert
            ? toutesFormules.length > 0 && formules.length === 0
              ? <Message type="info">Aucune catégorie de ce concours ne correspond à la vôtre ({maDivision}).</Message>
              : !maDivisionOk
              ? <Message type="info">Ce concours n'est pas ouvert à votre division ({maDivision}).</Message>
              : formules.length > 0
              ? (
                <div className="flex flex-col gap-2">
                  <p className="font-semibold">{formules.length > 1 ? 'Choisissez votre catégorie pour vous inscrire :' : 'Votre catégorie :'}</p>
                  <div className={`grid gap-2 ${formules.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {formules.map((f) => (
                      <Link key={f.code} to={`/evenement/${e.id}/inscription?formule=${f.code}`}
                        className="flex flex-col items-center justify-center gap-0.5 min-h-16 rounded-2xl bg-mauve text-white px-3 py-2 text-center shadow-sm active:scale-[.98] transition">
                        <span className="font-extrabold">S'inscrire en {f.libelle}</span>
                        <span className="text-xs text-white/85">{texteNbJoueurs(f)}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )
              : <BoutonLien to={`/evenement/${e.id}/inscription`} pleineLargeur>S'inscrire</BoutonLien>
            : !passe && <p>Les inscriptions sont fermées.</p>
      )}

      {/* Secteurs et fédéraux : programme et tirage, sous « S'inscrire » / « Inscrit » */}
      <BoutonsPieces evenement={e} />

      {role === 'admin' && (
        <div className="flex flex-wrap gap-2">
          <BoutonLien to={`/admin/inscriptions/${e.id}`}>Voir les inscrits</BoutonLien>
          <BoutonLien to={`/admin/inscriptions/${e.id}/ajouter`} variante="secondaire">Inscrire quelqu'un</BoutonLien>
        </div>
      )}
    </Carte>
  )
}

// ---------------------------------------------------------------------
// Concours officiels : inscription sur demande (confirmée par l'admin).
//  - licenciés : un toucher, leurs infos viennent de leur fiche ;
//  - visiteurs (si ouvert à tous) : formulaire du capitaine ;
//  - sociétaires : pas d'inscription.
// ---------------------------------------------------------------------
export function BlocOfficiel({ evenement: e }: { evenement: Evenement }) {
  const { role, profil } = useAuth()
  const [mienne, setMienne] = useState<{ statut: 'attente' | 'confirmee' } | null | undefined>(undefined)
  const passe = estPasse(e)
  const ouvert = !!e.inscriptions_possibles
  const tous = e.inscription_officiel === 'tous'
  // Visiteur : demande déjà envoyée depuis ce téléphone ?
  const demandeEnvoyee = role === 'invite' && localStorage.getItem(CLE_DEMANDE(e.id)) === '1'

  useEffect(() => {
    if (!profil || role === 'invite' || role === 'admin') return
    supabase.from('registration_players').select('registrations!inner(statut)').eq('event_id', e.id).eq('profile_id', profil.id)
      .then(({ data }) => {
        const r = (data?.[0] as unknown as { registrations: { statut: 'attente' | 'confirmee' } } | undefined)?.registrations
        setMienne(r ? { statut: r.statut } : null)
      })
  }, [e.id, profil, role])

  const formation = FORMATIONS.find((f) => f.code === e.formation)?.libelle
  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Inscriptions</h2>
      <p className="text-gray-700">
        {formation && <><strong>{formation}</strong> · </>}
        {tous ? 'ouvert à tous (licenciés et joueurs extérieurs)' : 'réservé aux licenciés du club'} · divisions M3, M4, F3, F4.
      </p>
      {texteEquipes(e) && <p className="font-bold text-mauve-fonce">👥 {texteEquipes(e)}</p>}
      {(e.complet || e.plein) && !passe && <Message type="info">🚫 Ce concours est <b>complet</b>.</Message>}

      {role === 'societaire' && <Message type="info">Les sociétaires ne peuvent pas s'inscrire à ce concours.</Message>}

      {role === 'licencie' && mienne !== undefined && (
        mienne
          ? (
            <>
              <Message type={mienne.statut === 'confirmee' ? 'succes' : 'info'}>
                {mienne.statut === 'confirmee'
                  ? 'Votre inscription est confirmée.'
                  : 'Votre demande d\'inscription a été envoyée. Le club vous recontactera pour la confirmer.'}
              </Message>
              <BoutonLien to="/mes-inscriptions" variante="secondaire">Voir mes inscriptions</BoutonLien>
            </>
          )
          : ouvert
            ? <BoutonLien to={`/evenement/${e.id}/demande`} pleineLargeur>S'inscrire</BoutonLien>
            : !passe && !(e.complet || e.plein) && <p>Les inscriptions sont fermées.</p>
      )}

      {role === 'invite' && !passe && (
        demandeEnvoyee
          ? <Message type="succes">Votre demande d'inscription a été envoyée depuis ce téléphone. Le club vous recontactera pour la confirmer.</Message>
          : !tous
            ? <p>Réservé aux licenciés du club : <Link to="/connexion" className="font-bold text-mauve underline">connectez-vous</Link> pour vous inscrire.</p>
            : ouvert
              ? <BoutonLien to={`/evenement/${e.id}/demande`} pleineLargeur>S'inscrire</BoutonLien>
              : !(e.complet || e.plein) && <p>Les inscriptions sont fermées.</p>
      )}

      <BoutonsPieces evenement={e} />

      {role === 'admin' && (
        <div className="flex flex-wrap gap-2">
          <BoutonLien to={`/admin/inscriptions/${e.id}`}>Voir les inscrits</BoutonLien>
          <BoutonLien to={`/evenement/${e.id}/demande`} variante="secondaire">Inscrire quelqu'un</BoutonLien>
        </div>
      )}
    </Carte>
  )
}
