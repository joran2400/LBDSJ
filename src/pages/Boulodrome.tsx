// Boulodrome : annonces d'occupation « Je vais jouer le jj/mm de hh à hh ».
// Simple annonce, visible par les membres. Le créateur ou l'admin peut la modifier ou la supprimer.
// L'admin peut aussi FERMER le boulodrome certains jours (on ne peut alors plus y annoncer de partie).
// Onglet « Prêt de matériel » : seulement pour les personnes choisies par l'admin (voir PretMateriel).
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { Bouton, CaseACocher, Carte, Champ, Chargement, Message, Titre } from '../components/ui'
import { prevenirLibre } from '../lib/notifications'
import { PretMateriel, usePeutGererMateriel } from './PretMateriel'
import { aujourdhui, dateCourte, dateLongue, heure } from '../lib/dates'
import { erreurEnregistrement, supabase } from '../lib/supabase'
import { useActualisation } from '../lib/direct'
import { useNouveautes, useVu } from '../lib/nouveautes'
import { PointRouge } from '../components/MiseEnPage'

type Moment = 'journee' | 'matin' | 'apres_midi'
type Fermeture = { id: string; jour_debut: string; jour_fin: string; motif: string | null; moment: Moment }

// Matin = avant 12h ; après-midi = à partir de 12h.
const MOMENTS: { code: Moment; libelle: string; detail: string }[] = [
  { code: 'journee', libelle: 'Journée', detail: 'toute la journée' },
  { code: 'matin', libelle: 'Matin', detail: 'le matin (avant 12h)' },
  { code: 'apres_midi', libelle: 'Après-midi', detail: "l'après-midi (à partir de 12h)" },
]
const detailMoment = (m: Moment) => MOMENTS.find((x) => x.code === m)!.detail

// La partie (jour, de … à …) tombe-t-elle pendant cette fermeture ?
// Sans heures indiquées, seul un jour entier fermé compte.
function chevauche(f: Fermeture, jour: string, debut: string, fin: string): boolean {
  if (jour < f.jour_debut || jour > f.jour_fin) return false
  if (f.moment === 'journee') return true
  if (f.moment === 'matin') return !!debut && debut < '12:00'
  return !!fin && fin > '12:00'
}
type Annonce = { id: string; profile_id: string; nom: string; prenom: string; jour: string; heure_debut: string; heure_fin: string; created_at?: string }

export function Boulodrome() {
  const { profil, role } = useAuth()
  const peutMateriel = usePeutGererMateriel()
  const [onglet, setOnglet] = useState<'occupation' | 'materiel'>('occupation')
  // Points rouges : nouvelles annonces (onglet Occupation) et nouveaux prêts (onglet Matériel).
  const depuis = useVu(onglet === 'occupation' ? 'boulodrome' : null)
  const nouveautes = useNouveautes()
  const [annonces, setAnnonces] = useState<Annonce[] | null>(null)
  const [fermetures, setFermetures] = useState<Fermeture[]>([])
  const [enModif, setEnModif] = useState<Annonce | null>(null)
  const [jour, setJour] = useState(aujourdhui())
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const charger = useCallback(() => {
    supabase.rpc('liste_annonces').then(({ data }) => setAnnonces((data ?? []) as Annonce[]))
    supabase.from('fermetures_boulodrome').select('id, jour_debut, jour_fin, motif, moment')
      .gte('jour_fin', aujourdhui()).order('jour_debut')
      .then(({ data }) => setFermetures((data ?? []) as Fermeture[]))
  }, [])
  const maj = useActualisation('tout')
  useEffect(charger, [charger, maj])

  const vider = () => { setEnModif(null); setJour(aujourdhui()); setDebut(''); setFin('') }

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null); setSucces(null)
    if (!jour || !debut || !fin) { setErreur('Indiquez le jour, l\'heure de début et l\'heure de fin.'); return }
    if (jour < aujourdhui()) { setErreur('Choisissez aujourd\'hui ou un jour à venir.'); return }
    if (fin <= debut) { setErreur('L\'heure de fin doit être après l\'heure de début.'); return }
    if (fermeture) { setErreur(`Le boulodrome est fermé ${detailMoment(fermeture.moment)} ce jour-là.`); return }
    setEnvoi(true)
    const donnees = { jour, heure_debut: debut, heure_fin: fin }
    const { error } = enModif
      ? await supabase.from('court_announcements').update(donnees).eq('id', enModif.id)
      : await supabase.from('court_announcements').insert({ ...donnees, profile_id: profil!.id })
    setEnvoi(false)
    if (error) { setErreur(erreurEnregistrement(error, 'L\'annonce n\'a pas pu être enregistrée')); return }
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

  // Fermeture qui empêche la partie en cours de saisie (ou, à défaut, fermeture de ce jour).
  const fermeture = fermetures.find((f) => chevauche(f, jour, debut, fin))
  const fermetureDuJour = fermeture ?? fermetures.find((f) => jour >= f.jour_debut && jour <= f.jour_fin)
  const rouvrir = async (id: string) => {
    await supabase.from('fermetures_boulodrome').delete().eq('id', id)
    charger()
  }

  // Annonces regroupées par jour.
  const parJour = new Map<string, Annonce[]>()
  for (const a of annonces ?? []) parJour.set(a.jour, [...(parJour.get(a.jour) ?? []), a])

  const onglets = peutMateriel && (
    <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-mauve-pale p-1">
      {([['occupation', 'Occupation', nouveautes.boulodrome], ['materiel', 'Prêt de matériel', nouveautes.materiel]] as const).map(([code, libelle, n]) => (
        <button key={code} type="button" role="tab" aria-selected={onglet === code} onClick={() => setOnglet(code)}
          className={`min-h-11 rounded-xl font-bold transition inline-flex items-center justify-center gap-2 ${onglet === code ? 'bg-mauve text-white shadow' : 'text-mauve hover:bg-white'}`}>
          {libelle}
          {n > 0 && onglet !== code && <PointRouge />}
        </button>
      ))}
    </div>
  )

  if (peutMateriel && onglet === 'materiel') {
    return (
      <div className="flex flex-col gap-4 max-w-3xl">
        <Titre>Boulodrome</Titre>
        {onglets}
        <PretMateriel />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Boulodrome</Titre>
      {onglets}

      {/* Jours de fermeture décidés par l'admin */}
      {fermetures.length > 0 && (
        <section aria-label="Fermetures" className="rounded-2xl bg-mauve-nuit text-white p-4 shadow-md flex flex-col gap-2">
          <h2 className="font-extrabold flex items-center gap-2">🔒 Boulodrome fermé</h2>
          <ul className="flex flex-col gap-1.5">
            {fermetures.map((f) => (
              <li key={f.id} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2">
                <span className="flex-1">
                  <strong className="first-letter:uppercase inline-block">
                    {f.jour_debut === f.jour_fin ? dateLongue(f.jour_debut) : `Du ${dateCourte(f.jour_debut)} au ${dateCourte(f.jour_fin)}`}
                  </strong>
                  <span className="block text-sm font-semibold text-white/90">
                    {f.moment === 'journee' ? 'Toute la journée' : f.moment === 'matin' ? 'Le matin (avant 12h)' : "L'après-midi (à partir de 12h)"}
                  </span>
                  {f.motif && <span className="block text-sm text-white/80">{f.motif}</span>}
                </span>
                {role === 'admin' && (
                  <button type="button" onClick={() => rouvrir(f.id)}
                    className="h-9 px-3 rounded-full bg-white text-mauve-fonce text-sm font-bold">Rouvrir</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {role === 'admin' && <FermerBoulodrome apres={charger} />}

      <Carte>
        <form onSubmit={enregistrer} className="flex flex-col gap-3" noValidate>
          <h2 className="text-lg font-extrabold text-mauve">{enModif ? 'Modifier mon annonce' : 'Je vais jouer…'}</h2>
          <Champ libelle="Le" type="date" min={aujourdhui()} value={jour} onChange={(e) => setJour(e.target.value)} />
          {fermetureDuJour && (
            <Message type="info">
              🔒 Le boulodrome est fermé {detailMoment(fermetureDuJour.moment)} ce jour-là
              {fermetureDuJour.moment === 'journee' ? ' : choisissez un autre jour.' : '.'}
            </Message>
          )}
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
                <p><strong>{a.prenom} {a.nom}</strong> — de {heure(a.heure_debut)} à {heure(a.heure_fin)}
                  {!!depuis && !!a.created_at && a.created_at > depuis && a.profile_id !== profil?.id && <> <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-erreur text-white align-middle"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span></>}</p>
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

// Admin : fermer le boulodrome un jour ou plusieurs jours de suite.
function FermerBoulodrome({ apres }: { apres: () => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [du, setDu] = useState(aujourdhui())
  const [au, setAu] = useState('')
  const [motif, setMotif] = useState('')
  const [moment, setMoment] = useState<Moment>('journee')
  const [prevenir, setPrevenir] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const fermer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    const fin = au || du
    if (!du) { setErreur('Indiquez le premier jour de fermeture.'); return }
    if (fin < du) { setErreur('Le dernier jour doit être après le premier.'); return }
    setEnvoi(true)
    const { error } = await supabase.from('fermetures_boulodrome')
      .insert({ jour_debut: du, jour_fin: fin, moment, motif: motif.trim() || null })
    if (error) { setEnvoi(false); setErreur(erreurEnregistrement(error, 'La fermeture n\'a pas pu être enregistrée')); return }
    if (prevenir) {
      const quand = fin !== du ? `du ${dateCourte(du)} au ${dateCourte(fin)}` : `le ${dateCourte(du)}`
      await prevenirLibre({
        titre: 'Boulodrome fermé', url: '/boulodrome', pour: 'membres',
        texte: `Fermé ${quand}${moment !== 'journee' ? ` (${detailMoment(moment)})` : ''}${motif.trim() ? ` : ${motif.trim()}` : ''}`,
      }).catch(() => undefined)
    }
    setEnvoi(false)
    setOuvert(false); setAu(''); setMotif(''); setMoment('journee')
    apres()
  }

  if (!ouvert) {
    return <Bouton variante="secondaire" className="self-start" onClick={() => setOuvert(true)}>🔒 Fermer le boulodrome…</Bouton>
  }
  return (
    <Carte>
      <form onSubmit={fermer} className="flex flex-col gap-3" noValidate>
        <h2 className="text-lg font-extrabold text-mauve">Fermer le boulodrome</h2>
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Du" type="date" min={aujourdhui()} value={du} onChange={(e) => setDu(e.target.value)} />
          <Champ libelle="Au (facultatif)" type="date" min={du} value={au} onChange={(e) => setAu(e.target.value)} />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="font-semibold mb-1.5">Quand ?</legend>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-mauve-pale p-1">
            {MOMENTS.map((m) => (
              <button key={m.code} type="button" aria-pressed={moment === m.code} onClick={() => setMoment(m.code)}
                className={`min-h-11 rounded-lg text-sm font-bold transition ${moment === m.code ? 'bg-mauve text-white shadow' : 'text-mauve hover:bg-white'}`}>
                {m.libelle}
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-600">
            {moment === 'journee' ? 'Fermé toute la journée' : `Fermé ${detailMoment(moment)}`}
            {au && au !== du ? ', chaque jour de la période.' : '.'}
          </p>
        </fieldset>
        <Champ libelle="Motif (facultatif)" maxLength={200} value={motif} onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. : travaux, concours extérieur…" />
        <CaseACocher libelle="🔔 Prévenir par notification" coche={prevenir} onChange={setPrevenir}
          aide="Envoyée aux licenciés et sociétaires qui ont activé les notifications." />
        {erreur && <Message type="erreur">{erreur}</Message>}
        <div className="flex flex-wrap gap-2">
          <Bouton type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Fermer ces jours-là'}</Bouton>
          <Bouton variante="secondaire" onClick={() => setOuvert(false)}>Annuler</Bouton>
        </div>
      </form>
    </Carte>
  )
}
