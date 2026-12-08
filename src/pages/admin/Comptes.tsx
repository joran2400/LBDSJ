// Liste des membres (administrateur) avec recherche.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { LIBELLE_CATEGORIE, LIBELLE_ROLE, type Profil } from '../../lib/types'
import { BoutonLien, Champ, Chargement, Etiquette, Message, Titre } from '../../components/ui'
import { DemandesCompte } from './DemandesCompte'

export function Comptes() {
  const [membres, setMembres] = useState<Profil[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [recherche, setRecherche] = useState('')

  const charger = useCallback(() => {
    supabase.from('profiles').select('*').order('nom').order('prenom').then(({ data, error }) => {
      if (error) setErreur('Impossible de charger les membres.')
      else setMembres(data as Profil[])
    })
  }, [])
  useEffect(charger, [charger])

  // Filtre par nom, prénom, e-mail ou n° de licence (sans tenir compte des accents).
  const filtres = useMemo(() => {
    const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const r = simple(recherche.trim())
    if (!membres) return []
    if (!r) return membres
    return membres.filter((m) => simple(`${m.nom} ${m.prenom} ${m.email ?? ''} ${m.n_licence ?? ''}`).includes(r))
  }, [membres, recherche])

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
              className="block bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-3 hover:ring-mauve/30 min-h-11"
            >
              <p className="font-bold text-base">{m.nom} {m.prenom}</p>
              <div className="flex flex-wrap gap-2 mt-1">
                <Etiquette>{LIBELLE_ROLE[m.role]}</Etiquette>
                {m.categorie && <Etiquette>{LIBELLE_CATEGORIE[m.categorie]}</Etiquette>}
                {!m.peut_se_connecter && <Etiquette couleur="gris">Sans connexion</Etiquette>}
                {!m.actif && <Etiquette couleur="rouge">Désactivé</Etiquette>}
              </div>
              {m.email && <p className="text-gray-700 mt-1 break-all">{m.email}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
