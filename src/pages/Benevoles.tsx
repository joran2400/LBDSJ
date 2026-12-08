// Coin des bénévoles : pour chaque événement à venir qui a « besoin de bénévoles »,
// le formulaire « Je viens aider le … de ..h à ..h ».
// Membres uniquement. Seul l'admin voit la liste de tous les bénévoles (et peut en supprimer) ;
// chaque membre voit ses propres propositions.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { Bouton, Carte, Champ, Chargement, Message, Titre, ZoneTexte } from '../components/ui'
import { dateCourte, dateLongue, heure } from '../lib/dates'
import { estPasse, trierParDate, useEvenements, type Evenement } from '../lib/evenements'
import { supabase } from '../lib/supabase'
import { useActualisation } from '../lib/direct'

type Benevole = {
  id: string; event_id: string; profile_id: string; nom: string; prenom: string
  jour: string; heure_debut: string; heure_fin: string; commentaire: string | null
}

export function Benevoles() {
  const { evenements, erreur } = useEvenements()
  const [benevoles, setBenevoles] = useState<Benevole[] | null>(null)

  const charger = useCallback(() => {
    supabase.rpc('liste_benevoles').then(({ data }) => setBenevoles((data ?? []) as Benevole[]))
  }, [])
  const maj = useActualisation('tout')
  useEffect(charger, [charger, maj])

  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!evenements || !benevoles) return <Chargement />
  const concernes = trierParDate(evenements.filter((e) => e.besoin_benevoles && !estPasse(e)))

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Coin des bénévoles</Titre>
      {concernes.length === 0 && <Message type="info">Aucun événement ne recherche de bénévoles pour le moment.</Message>}
      {concernes.map((e) => (
        <BlocEvenement key={e.id} evenement={e} benevoles={benevoles.filter((b) => b.event_id === e.id)} recharger={charger} />
      ))}
    </div>
  )
}

function BlocEvenement({ evenement: e, benevoles, recharger }: { evenement: Evenement; benevoles: Benevole[]; recharger: () => void }) {
  const { profil, role } = useAuth()
  const [ouvert, setOuvert] = useState(false)
  const [jour, setJour] = useState(e.date_debut)
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [commentaire, setCommentaire] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const proposer = async (ev: FormEvent) => {
    ev.preventDefault()
    setErreur(null)
    if (!jour || !debut || !fin) { setErreur('Indiquez le jour, l\'heure de début et l\'heure de fin.'); return }
    if (fin <= debut) { setErreur('L\'heure de fin doit être après l\'heure de début.'); return }
    setEnvoi(true)
    const { error } = await supabase.from('volunteer_slots').insert({
      event_id: e.id, profile_id: profil!.id, jour, heure_debut: debut, heure_fin: fin, commentaire: commentaire.trim() || null,
    })
    setEnvoi(false)
    if (error) { setErreur('L\'enregistrement a échoué. Réessayez.'); return }
    setOuvert(false); setDebut(''); setFin(''); setCommentaire('')
    recharger()
  }

  const retirer = async (id: string) => {
    await supabase.from('volunteer_slots').delete().eq('id', id)
    recharger()
  }

  return (
    <Carte className="flex flex-col gap-3">
      <div>
        <p className="font-bold text-mauve first-letter:uppercase">{dateLongue(e.date_debut)}
          {e.date_fin && e.date_fin !== e.date_debut && ` au ${dateCourte(e.date_fin)}`}</p>
        <h2 className="text-lg font-extrabold">{e.titre}</h2>
        {e.lieu && <p className="text-gray-700">{e.lieu}</p>}
      </div>

      {/* Seul l'admin voit qui s'est proposé ; chaque membre ne voit que ses propres propositions. */}
      {role === 'admin' && (
        <p className="text-sm font-bold text-mauve">
          {benevoles.length === 0 ? "Personne ne s'est encore proposé." : `${benevoles.length} proposition${benevoles.length > 1 ? 's' : ''} :`}
        </p>
      )}
      {role !== 'admin' && benevoles.length > 0 && <p className="text-sm font-bold text-mauve">Mes propositions :</p>}
      {benevoles.length === 0
        ? null
        : (
          <ul className="flex flex-col gap-2">
            {benevoles.map((b) => (
              <li key={b.id} className="border-l-4 border-mauve pl-3">
                <p><strong>{b.prenom} {b.nom}</strong> — le {dateCourte(b.jour)} de {heure(b.heure_debut)} à {heure(b.heure_fin)}</p>
                {b.commentaire && <p className="text-gray-700">« {b.commentaire} »</p>}
                {(b.profile_id === profil?.id || role === 'admin') && (
                  <Bouton variante="danger" className="mt-1" onClick={() => retirer(b.id)}>
                    {b.profile_id === profil?.id ? 'Retirer ma proposition' : 'Supprimer'}
                  </Bouton>
                )}
              </li>
            ))}
          </ul>
        )}

      {!ouvert ? (
        <Bouton onClick={() => setOuvert(true)}>Je viens aider</Bouton>
      ) : (
        <form onSubmit={proposer} className="flex flex-col gap-3 border-t-2 border-mauve-clair pt-3" noValidate>
          <p className="font-semibold">Je viens aider le…</p>
          <Champ libelle="Jour" type="date" value={jour} onChange={(ev) => setJour(ev.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Champ libelle="De" type="time" value={debut} onChange={(ev) => setDebut(ev.target.value)} />
            <Champ libelle="À" type="time" value={fin} onChange={(ev) => setFin(ev.target.value)} />
          </div>
          <ZoneTexte libelle="Commentaire (facultatif)" rows={2} maxLength={500} value={commentaire}
            onChange={(ev) => setCommentaire(ev.target.value)} placeholder="Ex. : buvette, installation…" />
          {erreur && <Message type="erreur">{erreur}</Message>}
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Valider'}</Bouton>
            <Bouton variante="secondaire" onClick={() => setOuvert(false)}>Annuler</Bouton>
          </div>
        </form>
      )}
    </Carte>
  )
}
