// Liste d'attente du 12 Heures (administrateur) : consultation, export, impression, suppression.
import { useCallback, useEffect, useState } from 'react'
import { Bouton, Carte, Chargement, Message, Titre } from '../../components/ui'
import { dateCourte } from '../../lib/dates'
import { telechargerCsv, telechargerExcel, type Feuille } from '../../lib/inscriptions'
import { supabase } from '../../lib/supabase'
import { useActualisation } from '../../lib/direct'

type Personne = {
  id: string; nom: string; prenom: string; categorie: string | null; email: string | null
  club: string | null; telephone: string | null; adresse: string | null; vue: boolean; created_at: string
}

export function ListeAttente() {
  const [liste, setListe] = useState<Personne[] | null>(null)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  // Inscriptions nouvelles à l'ouverture de la page : affichées « Nouveau » pendant cette visite.
  const [nouvelles, setNouvelles] = useState<Set<string>>(new Set())

  const charger = useCallback(() => {
    supabase.from('twelve_hours_waitlist').select('*').order('created_at').then(({ data }) => {
      const l = (data ?? []) as Personne[]
      setListe(l)
      const pasVues = l.filter((p) => !p.vue).map((p) => p.id)
      if (pasVues.length) {
        setNouvelles((avant) => new Set([...avant, ...pasVues]))
        // Vues par l'admin : le compteur rouge disparaît.
        void supabase.from('twelve_hours_waitlist').update({ vue: true }).in('id', pasVues).then(() => undefined)
      }
    })
  }, [])
  const maj = useActualisation(['twelve_hours_waitlist'])
  useEffect(charger, [charger, maj])

  if (!liste) return <Chargement />

  const feuille: Feuille = {
    nom: 'Liste d\'attente',
    titres: ['N°', 'Nom', 'Prénom', 'Adresse', 'Téléphone', 'Société', 'E-mail', 'Catégorie', 'Inscrit le'],
    lignes: liste.map((p, i) => [i + 1, p.nom, p.prenom, p.adresse ?? '', p.telephone ?? '', p.club ?? '', p.email ?? '', p.categorie ?? '', dateCourte(p.created_at.slice(0, 10))]),
  }

  const supprimer = async (id: string) => {
    await supabase.from('twelve_hours_waitlist').delete().eq('id', id)
    setASupprimer(null)
    charger()
  }

  return (
    <div className="flex flex-col gap-4">
      <Titre>Liste d'attente – 12 Heures</Titre>
      <p className="text-base"><strong>{liste.length}</strong> personne(s), dans l'ordre d'arrivée.</p>
      <div className="flex flex-wrap gap-2 pas-imprimer">
        <Bouton variante="secondaire" disabled={!liste.length} onClick={() => telechargerExcel([feuille], 'Liste attente 12 Heures')}>Télécharger (Excel)</Bouton>
        <Bouton variante="secondaire" disabled={!liste.length} onClick={() => telechargerCsv(feuille, 'Liste attente 12 Heures')}>Télécharger (CSV)</Bouton>
        <Bouton variante="secondaire" disabled={!liste.length} onClick={() => window.print()}>Imprimer</Bouton>
      </div>
      {liste.length === 0 && <Message type="info">Personne n'est inscrit sur la liste d'attente.</Message>}

      <ol className="flex flex-col gap-2">
        {liste.map((p, i) => (
          <li key={p.id}>
            <Carte className={`flex flex-col gap-1 ${nouvelles.has(p.id) ? "!ring-2 !ring-erreur" : ""}`}>
              {nouvelles.has(p.id) && (
                <span className="self-start rounded-full bg-erreur text-white text-xs font-bold px-2.5 py-0.5">Nouveau</span>
              )}
              <p className="font-bold text-base">{i + 1}. {p.prenom} {p.nom}</p>
              {p.club && <p className="text-gray-700">Société : {p.club}</p>}
              {p.adresse && <p className="whitespace-pre-line">{p.adresse}</p>}
              <p className="break-all">{[p.telephone, p.email].filter(Boolean).join(' · ')}</p>
              {p.categorie && <p className="text-gray-700">{p.categorie}</p>}
              <p className="text-gray-700">Inscrit le {dateCourte(p.created_at.slice(0, 10))}</p>
              <div className="flex flex-wrap gap-2 pas-imprimer">
                {aSupprimer === p.id ? (
                  <>
                    <Bouton variante="danger" onClick={() => supprimer(p.id)}>Confirmer la suppression</Bouton>
                    <Bouton variante="secondaire" onClick={() => setASupprimer(null)}>Annuler</Bouton>
                  </>
                ) : (
                  <Bouton variante="danger" onClick={() => setASupprimer(p.id)}>Retirer de la liste</Bouton>
                )}
              </div>
            </Carte>
          </li>
        ))}
      </ol>
    </div>
  )
}
