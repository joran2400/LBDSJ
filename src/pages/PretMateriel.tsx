// Matériel / local prêté : onglet de la rubrique « Boulodrome ».
// Visible seulement par les personnes choisies par l'admin (et l'admin).
//  - noter un prêt : quoi, combien, à qui (personne extérieure, ou « pour nous-mêmes »), date ;
//  - tableau des prêts en cours, avec un bouton « Rendu » (pour la personne qui a créé
//    le prêt, ou l'admin) : après confirmation, le prêt est supprimé (pas d'historique) ;
//  - admin : choix des personnes autorisées (liste à cocher).
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { Bouton, CaseACocher, Carte, Champ, Message } from '../components/ui'
import { aujourdhui, dateCourte } from '../lib/dates'
import { useActualisation } from '../lib/direct'
import { useVu } from '../lib/nouveautes'
import { chargerMembres, nomComplet, type MembreClub } from '../lib/inscriptions'
import { erreurEnregistrement, supabase } from '../lib/supabase'

type Pret = {
  id: string
  materiel: string
  quantite: number | null
  pour_nous: boolean
  emprunteur_prenom: string | null // « Prêté à » : nom de la personne
  emprunteur_nom: string | null    // son club
  date_pret: string
  cree_par: string | null
  date_retour_prevue: string | null
  created_at: string
}

// Accès à l'onglet : la base répond (admin ou personne choisie).
export function usePeutGererMateriel(): boolean {
  const { profil } = useAuth()
  const [peut, setPeut] = useState(false)
  useEffect(() => {
    if (!profil) { setPeut(false); return }
    supabase.rpc('peut_gerer_materiel').then(({ data }) => setPeut(data === true))
  }, [profil])
  return peut
}

export function PretMateriel() {
  const { profil, role } = useAuth()
  const admin = role === 'admin'
  const [prets, setPrets] = useState<Pret[] | null>(null)
  const [membres, setMembres] = useState<MembreClub[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const depuis = useVu('materiel') // prêts notés depuis ma dernière visite : « Nouveau »

  const charger = useCallback(() => {
    supabase.from('prets_materiel').select('*').order('date_pret', { ascending: false }).order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setErreur('Impossible de charger les prêts.')
        else setPrets(data as Pret[])
      })
  }, [])
  const maj = useActualisation(['prets_materiel'])
  useEffect(charger, [charger, maj])
  useEffect(() => { void chargerMembres().then(setMembres) }, [])

  const nomMembre = useMemo(() => {
    const m = new Map(membres.map((x) => [x.id, nomComplet(x)]))
    return (id: string | null) => (id ? m.get(id) ?? 'Ancien membre' : 'Ancien membre')
  }, [membres])

  const aQui = (p: Pret) => (p.pour_nous
    ? `${nomMembre(p.cree_par)} (emprunt personnel)`
    : `${p.emprunteur_prenom ?? ''}${p.emprunteur_nom ? ` (${p.emprunteur_nom})` : ''}`)
  const peutRendre = (p: Pret) => admin || p.cree_par === profil?.id

  // Matériel ou local rendu : le prêt est supprimé (pas d'historique).
  const rendre = async (p: Pret) => {
    setErreur(null)
    const { data, error } = await supabase.from('prets_materiel').delete().eq('id', p.id).select('id')
    if (error || !data?.length) setErreur('Seule la personne qui a noté le prêt (ou l\'admin) peut dire qu\'il est rendu.')
    charger()
  }

  const enCours = prets ?? []

  return (
    <div className="flex flex-col gap-4">
      <NouveauPret apres={charger} />

      {erreur && <Message type="erreur">{erreur}</Message>}

      <Carte className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold text-mauve">Prêts en cours ({enCours.length})</h2>
        {prets && enCours.length === 0 && <p className="text-gray-700">Aucun matériel ni local prêté en ce moment.</p>}
        {enCours.length > 0 && (
          <TableauPrets prets={enCours} aQui={aQui} nomMembre={nomMembre} peutRendre={peutRendre} rendre={rendre}
            nouveau={(p) => !!depuis && p.created_at > depuis && p.cree_par !== profil?.id} />
        )}
      </Carte>

      {admin && <Responsables membres={membres} />}
    </div>
  )
}

// ---------------------------------------------------------------------
// Tableau des prêts (lignes empilées sur téléphone, vrai tableau sur ordinateur)
// ---------------------------------------------------------------------
function TableauPrets({ prets, aQui, nomMembre, peutRendre, rendre, nouveau }: {
  nouveau: (p: Pret) => boolean
  prets: Pret[]
  aQui: (p: Pret) => string
  nomMembre: (id: string | null) => string
  peutRendre: (p: Pret) => boolean
  rendre: (p: Pret) => void
}) {
  const [aConfirmer, setAConfirmer] = useState<string | null>(null)
  const enRetard = (p: Pret) => !!p.date_retour_prevue && p.date_retour_prevue < aujourdhui()
  const retour = (p: Pret) => p.date_retour_prevue && (
    <span className={enRetard(p) ? 'text-erreur font-bold' : ''}>
      {dateCourte(p.date_retour_prevue)}{enRetard(p) && ' (en retard)'}
    </span>
  )

  // Bouton « Rendu », puis confirmation (le prêt disparaît ensuite de la liste).
  const boutonRendu = (p: Pret) => {
    if (!peutRendre(p)) {
      return (
        <span className="inline-flex items-center min-h-11 px-3 text-sm font-semibold text-gray-400"
          title="Seule la personne qui a noté le prêt (ou l'admin) peut le déclarer rendu">Rendu</span>
      )
    }
    if (aConfirmer === p.id) {
      return (
        <span className="inline-flex flex-col items-stretch gap-1">
          <span className="text-xs font-bold text-mauve-nuit text-center">Bien rendu ?</span>
          <span className="inline-flex gap-1">
            <button type="button" onClick={() => { setAConfirmer(null); rendre(p) }}
              className="min-h-10 px-3 rounded-full bg-mauve text-white text-sm font-bold">Oui</button>
            <button type="button" onClick={() => setAConfirmer(null)}
              className="min-h-10 px-3 rounded-full ring-1 ring-mauve/40 text-mauve text-sm font-bold">Non</button>
          </span>
        </span>
      )
    }
    return (
      <button type="button" onClick={() => setAConfirmer(p.id)}
        className="min-h-11 px-4 rounded-full ring-2 ring-mauve text-mauve font-bold hover:bg-mauve hover:text-white transition">
        Rendu
      </button>
    )
  }

  return (
    <>
      {/* Téléphone */}
      <ul className="md:hidden flex flex-col divide-y divide-mauve/10">
        {prets.map((p) => (
          <li key={p.id} className="py-2.5 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="font-bold">{p.quantite ? `${p.quantite} × ` : ''}{p.materiel} {nouveau(p) && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-erreur text-white align-middle"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span>}</p>
              <p className="text-sm">à <strong>{aQui(p)}</strong></p>
              <p className="text-xs text-gray-600">
                le {dateCourte(p.date_pret)}
                {p.date_retour_prevue && <> · retour prévu le {retour(p)}</>}
                {' · '}noté par {nomMembre(p.cree_par)}
              </p>
            </div>
            {boutonRendu(p)}
          </li>
        ))}
      </ul>
      {/* Ordinateur */}
      <table className="hidden md:table w-full text-left">
        <thead className="text-sm text-gray-600">
          <tr className="border-b border-mauve/15">
            <th className="py-2 pr-3 font-semibold">Matériel / local</th>
            <th className="py-2 pr-3 font-semibold">Quantité</th>
            <th className="py-2 pr-3 font-semibold">Prêté à</th>
            <th className="py-2 pr-3 font-semibold">Date du prêt</th>
            <th className="py-2 pr-3 font-semibold">Retour prévu</th>
            <th className="py-2 pr-3 font-semibold">Noté par</th>
            <th className="py-2 font-semibold"><span className="sr-only">Rendu</span></th>
          </tr>
        </thead>
        <tbody>
          {prets.map((p) => (
            <tr key={p.id} className="border-b border-mauve/10 last:border-0">
              <td className="py-2 pr-3 font-bold">{p.materiel} {nouveau(p) && <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-erreur text-white align-middle"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span>}</td>
              <td className="py-2 pr-3">{p.quantite ?? '—'}</td>
              <td className="py-2 pr-3">{aQui(p)}</td>
              <td className="py-2 pr-3">{dateCourte(p.date_pret)}</td>
              <td className="py-2 pr-3">{retour(p) || '—'}</td>
              <td className="py-2 pr-3">{nomMembre(p.cree_par)}</td>
              <td className="py-1 text-right">{boutonRendu(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

// ---------------------------------------------------------------------
// Noter un prêt
// ---------------------------------------------------------------------
function NouveauPret({ apres }: { apres: () => void }) {
  const { profil } = useAuth()
  const [materiel, setMateriel] = useState('')
  const [quantite, setQuantite] = useState('')
  const [pourNous, setPourNous] = useState(false)
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [date, setDate] = useState(aujourdhui())
  const [retour, setRetour] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null); setSucces(null)
    const q = quantite.trim() ? Number(quantite) : null
    if (!materiel.trim()) { setErreur('Indiquez le matériel ou le local prêté.'); return }
    if (q !== null && (!Number.isInteger(q) || q < 1 || q > 1000)) { setErreur('Le nombre doit être un nombre entier (au moins 1).'); return }
    if (!pourNous && !prenom.trim()) { setErreur('Indiquez à qui vous le prêtez.'); return }
    if (!date) { setErreur('Indiquez la date du prêt.'); return }
    if (retour && retour < date) { setErreur('Le retour prévu doit être après la date du prêt.'); return }
    setEnvoi(true)
    const { error } = await supabase.from('prets_materiel').insert({
      materiel: materiel.trim(), quantite: q, pour_nous: pourNous, date_pret: date, cree_par: profil!.id,
      emprunteur_prenom: pourNous ? null : prenom.trim(), emprunteur_nom: pourNous ? null : nom.trim() || null,
      date_retour_prevue: retour || null,
    })
    setEnvoi(false)
    if (error) { setErreur(erreurEnregistrement(error, 'Le prêt n\'a pas pu être enregistré')); return }
    setSucces('Prêt enregistré.')
    setMateriel(''); setQuantite(''); setPourNous(false); setPrenom(''); setNom(''); setDate(aujourdhui()); setRetour('')
    apres()
  }

  return (
    <Carte>
      <form onSubmit={enregistrer} className="flex flex-col gap-3" noValidate>
        <h2 className="text-lg font-extrabold text-mauve">Noter un prêt</h2>
        <div className="grid grid-cols-[1fr_6rem] items-end gap-3">
          <Champ libelle="Matériel / local prêté" required maxLength={200} value={materiel}
            onChange={(e) => setMateriel(e.target.value)} placeholder="Ex. : tables, chaises, local…" />
          <Champ libelle="Combien" type="number" inputMode="numeric" min={1} max={1000} value={quantite} placeholder="facultatif"
            onChange={(e) => setQuantite(e.target.value)} />
        </div>
        <CaseACocher libelle="Je l'emprunte pour moi-même" coche={pourNous} onChange={setPourNous} />
        {!pourNous && (
          <div className="grid grid-cols-2 gap-3">
            <Champ libelle="Prêté à (nom)" required maxLength={100} value={prenom} onChange={(e) => setPrenom(e.target.value)} />
            <Champ libelle="Club (facultatif)" maxLength={100} value={nom} onChange={(e) => setNom(e.target.value)} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Date du prêt" required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Champ libelle="Retour prévu (facultatif)" type="date" min={date || undefined} value={retour}
            onChange={(e) => setRetour(e.target.value)} />
        </div>
        {erreur && <Message type="erreur">{erreur}</Message>}
        {succes && <Message type="succes">{succes}</Message>}
        <Bouton type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer le prêt'}</Bouton>
      </form>
    </Carte>
  )
}

// ---------------------------------------------------------------------
// Admin : qui a accès aux prêts (liste à cocher)
// ---------------------------------------------------------------------
function Responsables({ membres }: { membres: MembreClub[] }) {
  const [choisis, setChoisis] = useState<Set<string> | null>(null)
  const [recherche, setRecherche] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const maj = useActualisation(['materiel_responsables'])

  useEffect(() => {
    supabase.from('materiel_responsables').select('profile_id')
      .then(({ data }) => setChoisis(new Set((data ?? []).map((r) => r.profile_id as string))))
  }, [maj])

  const basculer = async (id: string, oui: boolean) => {
    setErreur(null)
    setChoisis((s) => { const n = new Set(s); if (oui) n.add(id); else n.delete(id); return n })
    const { error } = oui
      ? await supabase.from('materiel_responsables').insert({ profile_id: id })
      : await supabase.from('materiel_responsables').delete().eq('profile_id', id)
    if (error) setErreur('La modification n\'a pas pu être enregistrée.')
  }

  // Licenciés et sociétaires (l'admin a toujours accès).
  const t = recherche.trim().toLowerCase()
  const liste = membres
    .filter((m) => m.role !== 'admin')
    .filter((m) => !t || nomComplet(m).toLowerCase().includes(t))
  const nb = choisis ? membres.filter((m) => choisis.has(m.id)).length : 0

  return (
    <Carte className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-extrabold text-mauve">Qui a accès aux prêts de matériel / local ?</h2>
        <p className="text-sm text-gray-700">
          Cochez les licenciés ou sociétaires qui peuvent voir cet onglet et noter des prêts ({nb} choisi{nb > 1 ? 's' : ''}).
          Visible par vous seul.
        </p>
      </div>
      {choisis && nb > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {membres.filter((m) => choisis.has(m.id)).map((m) => (
            <span key={m.id} className="inline-flex rounded-full bg-mauve text-white text-sm font-semibold px-3 py-1">{nomComplet(m)}</span>
          ))}
        </div>
      )}
      <Champ libelle="Rechercher un membre" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      {erreur && <Message type="erreur">{erreur}</Message>}
      <ul className="flex flex-col max-h-80 overflow-y-auto rounded-xl ring-1 ring-mauve/15 divide-y divide-mauve/10">
        {liste.map((m) => (
          <li key={m.id}>
            <label className="flex items-center gap-3 min-h-11 px-3 cursor-pointer hover:bg-mauve-pale">
              <input type="checkbox" className="size-5 accent-mauve" checked={choisis?.has(m.id) ?? false}
                disabled={!choisis} onChange={(e) => basculer(m.id, e.target.checked)} />
              <span className="flex-1 font-semibold">{nomComplet(m)}</span>
              <span className={`text-xs font-bold rounded-full px-2 py-0.5 ${m.role === 'licencie' ? 'bg-mauve-clair text-mauve-fonce' : 'bg-amber-100 text-amber-800'}`}>
                {m.role === 'licencie' ? 'Licencié' : 'Sociétaire'}
              </span>
            </label>
          </li>
        ))}
        {liste.length === 0 && <li className="px-3 py-2 text-gray-600">Aucun membre trouvé.</li>}
      </ul>
    </Carte>
  )
}
