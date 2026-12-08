// Demandes de compte des sociétaires, en attente de validation (affichées en haut de « Comptes »).
import { useCallback, useEffect, useState } from 'react'
import { Bouton, Message } from '../../components/ui'
import { dateCourte } from '../../lib/dates'
import { appelerFonction, supabase } from '../../lib/supabase'

type Demande = { id: string; nom: string; prenom: string; email: string; telephone: string | null; created_at: string }

export function DemandesCompte({ apresValidation }: { apresValidation: () => void }) {
  const [demandes, setDemandes] = useState<Demande[]>([])
  const [enCours, setEnCours] = useState<string | null>(null)
  const [aRefuser, setARefuser] = useState<string | null>(null)
  const [info, setInfo] = useState<{ type: 'succes' | 'erreur'; texte: string } | null>(null)

  const charger = useCallback(() => {
    supabase.from('demandes_compte').select('*').order('created_at')
      .then(({ data }) => setDemandes((data ?? []) as Demande[]))
  }, [])
  useEffect(charger, [charger])

  const traiter = async (d: Demande, action: 'valider_demande' | 'refuser_demande') => {
    setEnCours(d.id); setInfo(null)
    try {
      await appelerFonction('admin-comptes', { action, id: d.id })
      setInfo({ type: 'succes', texte: action === 'valider_demande'
        ? `${d.prenom} ${d.nom} peut maintenant se connecter (sociétaire).`
        : `La demande de ${d.prenom} ${d.nom} a été refusée et effacée.` })
      setARefuser(null)
      charger()
      if (action === 'valider_demande') apresValidation()
    } catch (e) {
      setInfo({ type: 'erreur', texte: (e as Error).message })
    } finally {
      setEnCours(null)
    }
  }

  if (demandes.length === 0 && !info) return null

  return (
    <section className="rounded-2xl bg-gradient-to-br from-mauve-nuit via-mauve-fonce to-mauve p-3 shadow-lg shadow-mauve/25 flex flex-col gap-2.5">
      <h2 className="px-1 text-white font-extrabold flex items-center gap-2">
        Demandes de compte
        {demandes.length > 0 && <span className="min-w-6 h-6 px-1.5 rounded-full bg-white text-mauve-fonce text-xs grid place-items-center">{demandes.length}</span>}
      </h2>
      {info && <Message type={info.type}>{info.texte}</Message>}
      {demandes.map((d) => (
        <div key={d.id} className="rounded-xl bg-white p-3 flex flex-col gap-2">
          <div>
            <p className="font-bold">{d.prenom} {d.nom} <span className="text-xs font-bold text-mauve">· sociétaire</span></p>
            <p className="text-sm text-gray-600 break-all">{d.email}{d.telephone && ` · ${d.telephone}`}</p>
            <p className="text-xs text-gray-500">Demande du {dateCourte(d.created_at.slice(0, 10))}</p>
          </div>
          {aRefuser === d.id ? (
            <div className="flex flex-wrap gap-2">
              <Bouton variante="danger" disabled={enCours === d.id} onClick={() => traiter(d, 'refuser_demande')}>Confirmer le refus</Bouton>
              <Bouton variante="secondaire" onClick={() => setARefuser(null)}>Annuler</Bouton>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Bouton disabled={enCours === d.id} onClick={() => traiter(d, 'valider_demande')}>
                {enCours === d.id ? '…' : 'Valider'}
              </Bouton>
              <Bouton variante="danger" disabled={enCours === d.id} onClick={() => setARefuser(d.id)}>Refuser</Bouton>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
