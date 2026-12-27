// Liste des membres (administrateur) avec recherche.
// Pour chaque compte : dernière connexion (ou « Jamais connecté ») et mot de passe provisoire pas encore changé.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { LIBELLE_CATEGORIE, LIBELLE_ROLE, type Profil } from '../../lib/types'
import { BoutonLien, Champ, Chargement, Etiquette, Message, Titre } from '../../components/ui'
import { DemandesCompte } from './DemandesCompte'

// Une couleur par statut, pour s'y retrouver d'un coup d'œil :
// licencié = violet, sociétaire = orange, administrateur = gris foncé.
const BORDURE_ROLE: Record<Profil['role'], string> = {
  licencie: 'border-mauve', societaire: 'border-amber-500', admin: 'border-gray-700',
}
const PASTILLE_ROLE: Record<Profil['role'], string> = {
  licencie: 'bg-mauve text-white', societaire: 'bg-amber-100 text-amber-900', admin: 'bg-gray-700 text-white',
}
const STYLE_FILTRE = { tous: 'bg-mauve-nuit text-white', licencie: 'bg-mauve text-white', societaire: 'bg-amber-500 text-white' }

export function Comptes() {
  const [membres, setMembres] = useState<Profil[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [recherche, setRecherche] = useState('')
  const [connexions, setConnexions] = useState<Map<string, string | null>>(new Map())
  const [filtreRole, setFiltreRole] = useState<'tous' | 'licencie' | 'societaire'>('tous')
  const [sansNaissance, setSansNaissance] = useState(false)

  const charger = useCallback(() => {
    supabase.from('profiles').select('*').order('nom').order('prenom').then(({ data, error }) => {
      if (error) setErreur('Impossible de charger les membres.')
      else setMembres(data as Profil[])
    })
    supabase.rpc('dernieres_connexions').then(({ data }) => {
      setConnexions(new Map((data ?? []).map((c: { profile_id: string; derniere_connexion: string | null }) => [c.profile_id, c.derniere_connexion])))
    })
  }, [])
  useEffect(charger, [charger])

  // Filtre par nom, prénom, e-mail ou n° de licence (sans tenir compte des accents).
  const filtres = useMemo(() => {
    const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const r = simple(recherche.trim())
    if (!membres) return []
    return membres
      .filter((m) => !r || simple(`${m.nom} ${m.prenom} ${m.email ?? ''} ${m.n_licence ?? ''}`).includes(r))
      .filter((m) => filtreRole === 'tous' || m.role === filtreRole)
      .filter((m) => !sansNaissance || (m.role === 'licencie' && !m.date_naissance))
  }, [membres, recherche, filtreRole, sansNaissance])

  const avecAcces = (membres ?? []).filter((m) => m.peut_se_connecter)
  const nbConnectes = avecAcces.filter((m) => connexions.get(m.id)).length
  const nbSansNaissance = (membres ?? []).filter((m) => m.role === 'licencie' && m.actif && !m.date_naissance).length

  return (
    <div className="flex flex-col gap-4">
      <Titre>Comptes des membres</Titre>
      <DemandesCompte apresValidation={charger} />
      <div className="flex flex-wrap gap-2">
        <BoutonLien to="/admin/comptes/nouveau">+ Nouveau membre</BoutonLien>
        <BoutonLien to="/admin/comptes/import" variante="secondaire">Importer un fichier (CSV)</BoutonLien>
      </div>
      <Champ libelle="Rechercher" type="search" placeholder="Nom, prénom, e-mail, licence…"
        value={recherche} onChange={(e) => setRecherche(e.target.value)} />

      {/* Tri par statut + nombre de comptes déjà connectés */}
      {membres && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-mauve-pale p-1">
            {([['tous', 'Tous'], ['licencie', 'Licenciés'], ['societaire', 'Sociétaires']] as const).map(([code, libelle]) => (
              <button key={code} type="button" aria-pressed={filtreRole === code} onClick={() => setFiltreRole(code)}
                className={`min-h-11 rounded-lg text-sm font-bold transition ${filtreRole === code ? STYLE_FILTRE[code] + ' shadow' : 'text-mauve hover:bg-white'}`}>
                {libelle}
              </button>
            ))}
          </div>
          {(nbSansNaissance > 0 || sansNaissance) && (
            <button type="button" aria-pressed={sansNaissance} onClick={() => setSansNaissance(!sansNaissance)}
              className={`self-start min-h-11 px-4 rounded-full text-sm font-bold transition ${sansNaissance
                ? 'bg-erreur text-white shadow' : 'bg-red-50 text-erreur ring-1 ring-erreur/40'}`}>
              {sansNaissance ? '✕ Voir tout le monde' : `${nbSansNaissance} licencié${nbSansNaissance > 1 ? 's' : ''} sans date de naissance`}
            </button>
          )}
          {avecAcces.length > 0 && (
            <p className="text-sm font-semibold text-gray-700">
              <strong className="text-mauve">{nbConnectes}</strong> sur {avecAcces.length} comptes se sont déjà connectés.
            </p>
          )}
        </div>
      )}

      {erreur && <Message type="erreur">{erreur}</Message>}
      {!membres && !erreur && <Chargement />}
      {membres && (
        <p className="text-gray-700">{filtres.length} membre{filtres.length > 1 ? 's' : ''}</p>
      )}
      {membres?.length === 0 && <Message type="info">Aucun membre pour le moment. Commencez par « Nouveau membre ».</Message>}

      <ul className="flex flex-col gap-2">
        {filtres.map((m) => (
          <li key={m.id}>
            <Link
              to={`/admin/comptes/${m.id}`}
              className={`block bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-3 pl-4 hover:ring-mauve/30 min-h-11 border-l-[6px] ${BORDURE_ROLE[m.role]}`}
            >
              <p className="font-bold text-base">{m.nom} {m.prenom}</p>
              <div className="flex flex-wrap gap-2 mt-1">
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${PASTILLE_ROLE[m.role]}`}>
                  {LIBELLE_ROLE[m.role]}
                </span>
                {m.categorie && <Etiquette>{LIBELLE_CATEGORIE[m.categorie]}{m.veteran ? ' · Vétéran' : ''}</Etiquette>}
                {!m.categorie && m.veteran && <Etiquette>Vétéran</Etiquette>}
                {m.role === 'licencie' && !m.date_naissance && <Etiquette couleur="rouge">Date de naissance à compléter</Etiquette>}
                {!m.peut_se_connecter && <Etiquette couleur="gris">Sans connexion</Etiquette>}
                {!m.actif && <Etiquette couleur="rouge">Désactivé</Etiquette>}
                {m.alerte_cotisation && <Etiquette couleur="rouge">⚠️ Alerte cotisation</Etiquette>}
              </div>
              {m.email && <p className="text-gray-700 mt-1 break-all">{m.email}</p>}
              {m.peut_se_connecter && <DerniereConnexion quand={connexions.get(m.id) ?? null} aChanger={m.doit_changer_mdp} />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

const formatConnexion = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris',
})

function DerniereConnexion({ quand, aChanger }: { quand: string | null; aChanger: boolean }) {
  if (!quand) return <p className="text-sm mt-1 font-semibold text-gray-500">○ Jamais connecté</p>
  return (
    <p className="text-sm mt-1">
      <span className="font-semibold text-succes">● Dernière connexion : </span>
      <span className="text-gray-700">{formatConnexion.format(new Date(quand)).replace(':', 'h')}</span>
      {aChanger && <span className="block text-gray-600">Mot de passe provisoire pas encore changé</span>}
    </p>
  )
}
