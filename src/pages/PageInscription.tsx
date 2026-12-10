// Page qui affiche le formulaire d'inscription :
//   /evenement/:id/inscription                 => je m'inscris (licencié / sociétaire)
//   /mes-inscriptions/:inscriptionId           => je modifie mon inscription
//   /admin/inscriptions/:id/ajouter            => l'admin inscrit quelqu'un
//   /admin/inscriptions/:id/:inscriptionId     => l'admin modifie une inscription
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { FormulaireInscription } from '../components/FormulaireInscription'
import { useAuth } from '../auth/Auth'
import { BoutonLien, Chargement, Message, Titre } from '../components/ui'
import { dateLongue } from '../lib/dates'
import { formulesDe, formulesPermises, oublierEvenements, useEvenements, useTypesEvenements } from '../lib/evenements'
import { COLONNES_INSCRIPTION, texteNbJoueurs, type Inscription } from '../lib/inscriptions'
import { supabase } from '../lib/supabase'

export function PageInscription({ admin = false }: { admin?: boolean }) {
  const { id, inscriptionId } = useParams()
  const naviguer = useNavigate()
  const [parametres] = useSearchParams()
  const { evenements } = useEvenements()
  const types = useTypesEvenements()
  const { profil } = useAuth()
  const [existante, setExistante] = useState<Inscription | null | undefined>(inscriptionId ? undefined : null)
  // Pour une nouvelle inscription (hors admin) : suis-je déjà inscrit à ce concours ?
  const [dejaInscrit, setDejaInscrit] = useState<boolean | null>(admin || inscriptionId ? false : null)

  useEffect(() => {
    if (admin || inscriptionId || !profil || !id) return
    supabase.from('registration_players').select('id').eq('event_id', id).eq('profile_id', profil.id)
      .then(({ data }) => setDejaInscrit((data?.length ?? 0) > 0))
  }, [admin, inscriptionId, profil, id])

  useEffect(() => {
    if (!inscriptionId) return
    supabase.from('registrations').select(COLONNES_INSCRIPTION).eq('id', inscriptionId).maybeSingle()
      .then(({ data }) => setExistante((data as Inscription) ?? null))
  }, [inscriptionId])

  if (!evenements || !types || existante === undefined || dejaInscrit === null) return <Chargement />
  if (dejaInscrit) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl">
        <Message type="info">Vous êtes déjà inscrit à ce concours.</Message>
        <BoutonLien to="/mes-inscriptions">Voir mes inscriptions</BoutonLien>
      </div>
    )
  }
  if (inscriptionId && !existante) return <Message type="erreur">Cette inscription n'existe plus.</Message>

  const eventId = existante?.event_id ?? id
  const evenement = evenements.find((e) => e.id === eventId)
  const type = types.find((t) => t.code === evenement?.type_code)
  if (!evenement || !type) return <Message type="erreur">Cet événement n'existe plus.</Message>

  const retour = admin ? `/admin/inscriptions/${evenement.id}` : existante ? '/mes-inscriptions' : `/evenement/${evenement.id}`

  // Fédéraux : la catégorie (formule) choisie donne les règles de l'équipe.
  // (un licencié ne voit que les catégories auxquelles il a droit ; l'admin les voit toutes)
  const formules = admin || existante ? formulesDe(type, types) : formulesPermises(formulesDe(type, types), profil?.categorie)
  const codeFormule = existante?.type_code ?? parametres.get('formule')
  const formule = formules.find((f) => f.code === codeFormule) ?? null
  if (formules.length > 0 && !formule) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl">
        <Titre>{admin ? 'Inscrire quelqu\'un' : 'Inscription'}</Titre>
        <div>
          <p className="text-lg font-extrabold">{evenement.titre}</p>
          <p className="first-letter:uppercase text-gray-700">{dateLongue(evenement.date_debut)}</p>
        </div>
        <p className="font-semibold">Dans quelle catégorie ?</p>
        <div className="grid grid-cols-2 gap-2">
          {formules.map((f) => (
            <Link key={f.code} to={`?formule=${f.code}`} replace
              className="flex flex-col items-center justify-center gap-0.5 min-h-16 rounded-2xl bg-mauve text-white px-3 py-2 text-center shadow-sm">
              <span className="font-extrabold">{f.libelle}</span>
              <span className="text-xs text-white/85">{texteNbJoueurs(f)}</span>
            </Link>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>{existante ? 'Modifier l\'inscription' : admin ? 'Inscrire quelqu\'un' : 'Inscription'}</Titre>
      <div>
        <p className="text-lg font-extrabold">{evenement.titre}</p>
        <p className="first-letter:uppercase text-gray-700">{dateLongue(evenement.date_debut)}{type.libelle !== evenement.titre && ` · ${type.libelle}`}</p>
        {formule && <p className="mt-1 inline-flex rounded-full bg-mauve text-white text-sm font-bold px-3 py-0.5">{formule.libelle}</p>}
      </div>
      <FormulaireInscription
        evenement={evenement}
        type={formule ?? type}
        formule={formule?.code ?? null}
        existante={existante ?? undefined}
        admin={admin}
        annuler={() => naviguer(retour)}
        apresEnregistrement={() => {
          oublierEvenements()
          naviguer(admin ? retour : '/mes-inscriptions', {
            replace: true,
            state: { message: existante ? 'Inscription modifiée.' : 'Inscription enregistrée. À bientôt sur les jeux !' },
          })
        }}
      />
    </div>
  )
}
