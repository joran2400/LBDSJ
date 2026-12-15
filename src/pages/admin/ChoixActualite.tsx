// Admin : choisir l'actualité de l'accueil parmi TOUTES les dernières modifications
// (notées automatiquement : nouvel événement, inscriptions ouvertes, date modifiée,
// lieu, bénévoles, événement annulé, nouvel article, page 12 Heures…).
import { useEffect, useState } from 'react'
import { Chargement, Message, Titre } from '../../components/ui'
import { chargerJournal, definirActualite, useActualite, type EntreeJournal } from '../../lib/actualite'
import { dateLongue } from '../../lib/dates'
import { useActualisation } from '../../lib/direct'

const OBJET: Record<EntreeJournal['objet'], string> = {
  evenement: 'Calendrier', archive: 'Archives', douze_heures: '12 Heures',
}

function jourParis(iso: string): string {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso))
}
function heureParis(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', 'h')
}

export function ChoixActualite() {
  const { entree, recharger } = useActualite()
  const [journal, setJournal] = useState<EntreeJournal[] | null>(null)
  const [message, setMessage] = useState<{ type: 'succes' | 'erreur'; texte: string } | null>(null)

  const maj = useActualisation(['journal'])
  useEffect(() => { void chargerJournal(60).then(setJournal) }, [maj])

  const choisir = async (id: string | null) => {
    setMessage(null)
    const ok = await definirActualite(id)
    setMessage(ok
      ? { type: 'succes', texte: id ? "C'est en actualité sur l'accueil, pour tout le monde." : "L'accueil affiche « Pas d'actualité pour le moment »." }
      : { type: 'erreur', texte: "Le changement n'a pas été enregistré. Essayez de vous déconnecter puis de vous reconnecter." })
    recharger()
  }

  if (entree === undefined || !journal) return <Chargement />
  const choisi = entree?.id ?? null

  // Regroupement par jour
  const jours: { jour: string; liste: EntreeJournal[] }[] = []
  for (const j of journal) {
    const d = jourParis(j.created_at)
    if (jours.at(-1)?.jour !== d) jours.push({ jour: d, liste: [] })
    jours.at(-1)!.liste.push(j)
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Actualité de l'accueil</Titre>
      <p className="text-gray-700">
        Toutes vos dernières modifications sont listées ici. Touchez celle à mettre en avant en haut de l'accueil.
      </p>
      {message && <Message type={message.type}>{message.texte}</Message>}

      <Choix actif={choisi === null} onClick={() => choisir(null)}
        quoi="Rien" titre="Ne rien mettre en avant" detail="L'accueil affiche « Pas d'actualité pour le moment »." />

      {journal.length === 0 && (
        <Message type="info">Aucune modification pour l'instant. Dès que vous ajoutez ou modifiez un événement, un article ou la page 12 Heures, elle apparaît ici.</Message>
      )}

      {jours.map((g) => (
        <section key={g.jour} className="flex flex-col gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-mauve first-letter:uppercase">{dateLongue(g.jour)}</h2>
          {g.liste.map((j) => (
            <Choix key={j.id} actif={choisi === j.id} onClick={() => choisir(j.id)}
              quoi={j.quoi} titre={j.titre}
              detail={[OBJET[j.objet], heureParis(j.created_at), j.detail].filter(Boolean).join(' · ')} />
          ))}
        </section>
      ))}
    </div>
  )
}

function Choix({ actif, onClick, quoi, titre, detail }: { actif: boolean; onClick: () => void; quoi: string; titre: string; detail: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={actif}
      className={`flex items-center gap-3 text-left rounded-2xl p-3 transition ${
        actif ? 'bg-mauve text-white shadow-md shadow-mauve/30' : 'bg-white ring-1 ring-mauve/10 hover:ring-mauve/30'}`}>
      <span className={`w-6 h-6 shrink-0 rounded-full grid place-items-center text-sm font-bold ${actif ? 'bg-white text-mauve' : 'ring-2 ring-mauve/30'}`}>
        {actif ? '★' : ''}
      </span>
      <span className="flex-1 min-w-0">
        <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide mb-0.5 ${
          actif ? 'bg-white/20 text-white' : 'bg-mauve-clair text-mauve-fonce'}`}>{quoi}</span>
        <span className="block font-bold leading-snug">{titre}</span>
        <span className={`block text-sm ${actif ? 'text-white/85' : 'text-gray-600'}`}>{detail}</span>
      </span>
    </button>
  )
}
