// Occupation du boulodrome : « Je vais jouer le jj/mm de hh à hh ».
// Simple annonce, visible par les membres. Le créateur ou l'admin peut la modifier ou la supprimer.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { Bouton, Carte, Champ, Chargement, Message, Titre } from '../components/ui'
import { aujourdhui, dateLongue, heure } from '../lib/dates'
import { supabase } from '../lib/supabase'

type Annonce = { id: string; profile_id: string; nom: string; prenom: string; jour: string; heure_debut: string; heure_fin: string }

export function Boulodrome() {
  const { profil, role } = useAuth()
  const [annonces, setAnnonces] = useState<Annonce[] | null>(null)
  const [enModif, setEnModif] = useState<Annonce | null>(null)
  const [jour, setJour] = useState(aujourdhui())
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const charger = useCallback(() => {
    supabase.rpc('liste_annonces').then(({ data }) => setAnnonces((data ?? []) as Annonce[]))
  }, [])
  useEffect(charger, [charger])

  const vider = () => { setEnModif(null); setJour(aujourdhui()); setDebut(''); setFin('') }

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null); setSucces(null)
    if (!jour || !debut || !fin) { setErreur('Indiquez le jour, l\'heure de début et l\'heure de fin.'); return }
    if (jour < aujourdhui()) { setErreur('Choisissez aujourd\'hui ou un jour à venir.'); return }
    if (fin <= debut) { setErreur('L\'heure de fin doit être après l\'heure de début.'); return }
    setEnvoi(true)
    const donnees = { jour, heure_debut: debut, heure_fin: fin }
    const { error } = enModif
      ? await supabase.from('court_announcements').update(donnees).eq('id', enModif.id)
      : await supabase.from('court_announcements').insert({ ...donnees, profile_id: profil!.id })
    setEnvoi(false)
    if (error) { setErreur('L\'enregistrement a échoué. Réessayez.'); return }
    setSucces(enModif ? 'Annonce modifiée.' : 'Annonce publiée.')
    vider()
    charger()
  }

  const modifier = (a: Annonce) => {
    setEnModif(a); setJour(a.jour); setDebut(a.heure_debut.slice(0, 5)); setFin(a.heure_fin.slice(0, 5))
    setSucces(null); setErreur(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const supprimer = async (id: string) => {
    await supabase.from('court_announcements').delete().eq('id', id)
    if (enModif?.id === id) vider()
    charger()
  }

  // Annonces regroupées par jour.
  const parJour = new Map<string, Annonce[]>()
  for (const a of annonces ?? []) parJour.set(a.jour, [...(parJour.get(a.jour) ?? []), a])

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Occupation du boulodrome</Titre>

      <Carte>
        <form onSubmit={enregistrer} className="flex flex-col gap-3" noValidate>
          <h2 className="text-lg font-extrabold text-mauve">{enModif ? 'Modifier mon annonce' : 'Je vais jouer…'}</h2>
          <Champ libelle="Le" type="date" min={aujourdhui()} value={jour} onChange={(e) => setJour(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Champ libelle="De" type="time" value={debut} onChange={(e) => setDebut(e.target.value)} />
            <Champ libelle="À" type="time" value={fin} onChange={(e) => setFin(e.target.value)} />
          </div>
          {erreur && <Message type="erreur">{erreur}</Message>}
          {succes && <Message type="succes">{succes}</Message>}
          <div className="flex flex-wrap gap-2">
            <Bouton type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : enModif ? 'Enregistrer' : 'Publier mon annonce'}</Bouton>
            {enModif && <Bouton variante="secondaire" onClick={vider}>Annuler</Bouton>}
          </div>
        </form>
      </Carte>

      <h2 className="text-lg font-extrabold text-mauve">Qui vient jouer ?</h2>
      {!annonces && <Chargement />}
      {annonces?.length === 0 && <Message type="info">Aucune annonce pour les prochains jours.</Message>}
      {[...parJour.entries()].map(([j, liste]) => (
        <Carte key={j} className="flex flex-col gap-2">
          <h3 className="font-bold text-mauve first-letter:uppercase">{dateLongue(j)}</h3>
          <ul className="flex flex-col gap-2">
            {liste.map((a) => (
              <li key={a.id} className="border-l-4 border-mauve pl-3">
                <p><strong>{a.prenom} {a.nom}</strong> — de {heure(a.heure_debut)} à {heure(a.heure_fin)}</p>
                {(a.profile_id === profil?.id || role === 'admin') && (
                  <div className="flex flex-wrap gap-2 mt-1">
                    <Bouton variante="secondaire" onClick={() => modifier(a)}>Modifier</Bouton>
                    <Bouton variante="danger" onClick={() => supprimer(a.id)}>Supprimer</Bouton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Carte>
      ))}
    </div>
  )
}
