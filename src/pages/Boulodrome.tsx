// Boulodrome :
//  - météo en direct au boulodrome de Mauves ;
//  - occupation par semaine (on peut avancer aussi loin qu'on veut), de 7h à minuit :
//    un créneau = une demi-heure ; les licenciés et sociétaires indiquent quand ils viennent
//    (30 min, 1h, 1h30…), plusieurs personnes par créneau et tout le monde voit qui vient ;
//  - couleurs : libre, réservé, ma réservation, concours à Mauves (boulodrome pas disponible), fermé, passé ;
//  - l'admin ferme le boulodrome (journée / matin / après-midi), ou rouvre un jour de concours à Mauves.
// Onglet « Matériel / local prêté » : seulement pour les personnes choisies par l'admin (voir PretMateriel).
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { Bouton, CaseACocher, Carte, Champ, Message, Titre } from '../components/ui'
import { prevenirLibre } from '../lib/notifications'
import { PretMateriel, usePeutGererMateriel } from './PretMateriel'
import { aujourdhui, dateCourte, dateLongue, jourMois, morceauxDate } from '../lib/dates'
import { erreurEnregistrement, supabase } from '../lib/supabase'
import { useActualisation } from '../lib/direct'
import { useNouveautes, useVu } from '../lib/nouveautes'
import { useEvenements } from '../lib/evenements'
import { PointRouge } from '../components/MiseEnPage'
import {
  CRENEAUX, DUREE_SEMAINE, FIN_JOURNEE, STYLE_ETAT, ajouterJours, creneauDe, creneauParis, etatCreneau, fermetureDu,
  heureMinute, joursDeConcours, joursDeConcoursBruts, joursDepuis, libelleCreneau, libelleDuree, libelleHeure, libellePlage, type EtatCreneau, type Fermeture, type Moment, type Reservation,
} from '../lib/boulodrome'
import { decrireMeteo, useMeteo } from '../lib/meteo'

const MOMENTS: { code: Moment; libelle: string; detail: string }[] = [
  { code: 'journee', libelle: 'Journée', detail: 'toute la journée' },
  { code: 'matin', libelle: 'Matin', detail: 'le matin (avant 12h)' },
  { code: 'apres_midi', libelle: 'Après-midi', detail: "l'après-midi (à partir de 12h)" },
]
const detailMoment = (m: Moment) => MOMENTS.find((x) => x.code === m)!.detail

export function Boulodrome() {
  const peutMateriel = usePeutGererMateriel()
  const [onglet, setOnglet] = useState<'occupation' | 'materiel'>('occupation')
  const nouveautes = useNouveautes()

  const onglets = peutMateriel && (
    <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-mauve-pale p-1">
      {([['occupation', 'Occupation', nouveautes.boulodrome], ['materiel', 'Matériel / local prêté', nouveautes.materiel]] as const).map(([code, libelle, n]) => (
        <button key={code} type="button" role="tab" aria-selected={onglet === code} onClick={() => setOnglet(code)}
          className={`min-h-11 rounded-xl font-bold transition inline-flex items-center justify-center gap-2 ${onglet === code ? 'bg-mauve text-white shadow' : 'text-mauve hover:bg-white'}`}>
          {libelle}
          {n > 0 && onglet !== code && <PointRouge />}
        </button>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <Titre>Boulodrome</Titre>
      {onglets}
      {peutMateriel && onglet === 'materiel' ? <PretMateriel /> : <Reservations />}
    </div>
  )
}

// ---------- Météo ----------
function CarteMeteo() {
  const { meteo, erreur } = useMeteo()
  if (!meteo) {
    return (
      <Carte className="text-sm text-gray-600">
        {erreur ? '🌡️ Météo indisponible pour le moment (pas de connexion ?).' : '🌡️ Chargement de la météo…'}
      </Carte>
    )
  }
  const d = decrireMeteo(meteo.code, meteo.jour)
  const arrondi = (n: number) => Math.round(n)
  return (
    <section aria-label="Météo au boulodrome de Mauves"
      className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-sky-600 to-mauve-fonce flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="text-5xl leading-none" aria-hidden="true">{d.icone}</span>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-white/80">Météo en direct · boulodrome de Mauves</p>
          <p className="text-3xl font-extrabold leading-tight">{arrondi(meteo.temperature)}°C <span className="text-base font-semibold">{d.texte}</span></p>
          <p className="text-sm text-white/90">
            Ressenti {arrondi(meteo.ressenti)}° · Vent {arrondi(meteo.vent)} km/h
            {meteo.rafales >= meteo.vent + 10 && ` (rafales ${arrondi(meteo.rafales)})`}
            {meteo.pluie > 0 && ` · Pluie ${meteo.pluie} mm`}
          </p>
        </div>
      </div>
      {meteo.prochaines.length > 0 && (
        <ul className="grid grid-cols-6 gap-1 text-center" aria-label="Prochaines heures">
          {meteo.prochaines.map((p) => (
            <li key={p.heure} className="rounded-xl bg-white/15 py-1.5">
              <span className="block text-xs font-bold">{Number(p.heure.slice(11, 13))}h</span>
              <span className="block text-lg leading-tight" aria-label={decrireMeteo(p.code).texte}>{decrireMeteo(p.code).icone}</span>
              <span className="block text-sm font-bold">{arrondi(p.temperature)}°</span>
              {p.risquePluie >= 20 && <span className="block text-[10px] text-white/90">💧{p.risquePluie}%</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-white/70">Actualisée toutes les 10 minutes · Open-Meteo</p>
    </section>
  )
}

// ---------- Réservations ----------
function Reservations() {
  const { profil, role } = useAuth()
  const admin = role === 'admin'
  const depuis = useVu('boulodrome')
  const { evenements } = useEvenements()
  const [debut, setDebut] = useState(aujourdhui())
  const [reservations, setReservations] = useState<Reservation[] | null>(null)
  const [mesProchaines, setMesProchaines] = useState<Reservation[]>([])
  const [fermetures, setFermetures] = useState<Fermeture[]>([])
  const [ouvertures, setOuvertures] = useState<Set<string>>(new Set())
  const [douze, setDouze] = useState<{ date_evenement: string | null; date_fin: string | null } | null>(null)
  const [choix, setChoix] = useState<{ jour: string; creneau: number } | null>(null)
  const [fin, setFin] = useState(1)
  const [succes, setSucces] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [maintenant, setMaintenant] = useState(() => new Date())

  const jours = useMemo(() => joursDepuis(debut), [debut])
  const finSemaine = jours[jours.length - 1]
  const auj = aujourdhui(maintenant)
  const creneauActuel = creneauParis(maintenant)

  const maj = useActualisation(['reservations_boulodrome', 'ouvertures_boulodrome', 'twelve_hours_page'])
  const reveil = useActualisation('tout')
  const charger = useCallback(() => {
    setMaintenant(new Date())
    supabase.rpc('liste_reservations', { p_du: debut, p_au: finSemaine })
      .then(({ data, error }) => { if (!error) setReservations((data ?? []) as Reservation[]) })
    if (profil) {
      supabase.rpc('liste_reservations', { p_du: aujourdhui(), p_au: ajouterJours(aujourdhui(), 400) })
        .then(({ data }) => setMesProchaines(((data ?? []) as Reservation[]).filter((r) => r.profile_id === profil.id)))
    }
    supabase.from('fermetures_boulodrome').select('id, jour_debut, jour_fin, motif, moment')
      .gte('jour_fin', aujourdhui()).order('jour_debut')
      .then(({ data }) => setFermetures((data ?? []) as Fermeture[]))
    supabase.from('ouvertures_boulodrome').select('jour').gte('jour', aujourdhui())
      .then(({ data }) => setOuvertures(new Set(((data ?? []) as { jour: string }[]).map((o) => o.jour))))
    supabase.from('twelve_hours_page').select('date_evenement, date_fin').eq('id', 1).maybeSingle()
      .then(({ data }) => setDouze((data as typeof douze) ?? null))
  }, [debut, finSemaine, profil])
  useEffect(charger, [charger, maj, reveil])
  // L'heure qui passe grise les créneaux écoulés.
  useEffect(() => {
    const t = setInterval(() => setMaintenant(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const concours = useMemo(() => joursDeConcours(evenements ?? [], douze, ouvertures), [evenements, douze, ouvertures])
  const concoursBruts = useMemo(() => joursDeConcoursBruts(evenements ?? [], douze), [evenements, douze])

  // Réservations par créneau « jour|demi-heure ».
  const parCreneau = useMemo(() => {
    const m = new Map<string, Reservation[]>()
    for (const r of reservations ?? []) {
      const cle = `${r.jour}|${creneauDe(r)}`
      m.set(cle, [...(m.get(cle) ?? []), r])
    }
    return m
  }, [reservations])
  const resasDe = (jour: string, h: number) => parCreneau.get(`${jour}|${h}`) ?? []
  const etat = (jour: string, h: number): EtatCreneau => etatCreneau({
    jour, creneau: h, aujourdhui: auj, creneauActuel, fermetures, concours, reservations: resasDe(jour, h), moi: profil?.id,
  })

  // La grille s'ouvre vers 8h (on peut remonter jusqu'à minuit).
  const grille = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const ligne = grille.current?.querySelector<HTMLElement>('[data-creneau="16"]')
    if (grille.current && ligne) grille.current.scrollTop = ligne.offsetTop - 40
  }, [reservations === null])

  // Plage de mes demi-heures qui se suivent autour de ce créneau (ex. 14h, 14h30, 15h).
  const maPlage = (jour: string, h: number): Reservation[] => {
    const mienne = (x: number) => resasDe(jour, x).find((r) => r.profile_id === profil?.id)
    if (!mienne(h)) return []
    let a = h, b = h
    while (a > 0 && mienne(a - 1)) a--
    while (b < FIN_JOURNEE - 1 && mienne(b + 1)) b++
    return suite(a, b + 1).map((x) => mienne(x)!)
  }
  // Fin la plus tardive possible en partant de h (on s'arrête avant un créneau fermé, de concours ou passé).
  const finMax = (jour: string, h: number): number => {
    let f = h + 1
    while (f < FIN_JOURNEE && ['libre', 'reserve', 'moi'].includes(etat(jour, f))) f++
    return f
  }

  const ouvrir = (jour: string, h: number) => {
    setErreur(null); setSucces(null)
    setChoix({ jour, creneau: h })
    setFin(Math.min(h + 2, finMax(jour, h)))
  }

  const reserver = async (jour: string, debutH: number, finH: number) => {
    setOccupe(true); setErreur(null); setSucces(null)
    const creneaux = suite(debutH, finH).filter((x) => !resasDe(jour, x).some((r) => r.profile_id === profil?.id))
    const { error } = creneaux.length
      ? await supabase.from('reservations_boulodrome').insert(creneaux.map((c) => ({ profile_id: profil!.id, jour, ...heureMinute(c) })))
      : { error: null }
    setOccupe(false)
    if (error) {
      setErreur(error.code === '23505' ? 'Vous occupez déjà un de ces créneaux.'
        : error.code === '42501' ? 'Un de ces créneaux n\'est plus disponible (passé, fermé ou concours à Mauves).'
          : erreurEnregistrement(error, 'La réservation n\'a pas pu être enregistrée'))
      return
    }
    setSucces(`C'est noté : ${libellePlage(debutH, finH)}.`)
    charger()
  }
  const annuler = async (ids: string[]) => {
    if (!ids.length) return
    setOccupe(true); setErreur(null); setSucces(null)
    const { error } = await supabase.from('reservations_boulodrome').delete().in('id', ids)
    setOccupe(false)
    if (error) { setErreur('L\'annulation n\'a pas fonctionné. Vérifiez votre connexion.'); return }
    charger()
  }
  const rouvrirJour = async (jour: string, ouvrir: boolean) => {
    setOccupe(true); setErreur(null)
    const { error } = ouvrir
      ? await supabase.from('ouvertures_boulodrome').insert({ jour })
      : await supabase.from('ouvertures_boulodrome').delete().eq('jour', jour)
    setOccupe(false)
    if (error) { setErreur(erreurEnregistrement(error, 'Le changement n\'a pas été enregistré')); return }
    charger()
  }
  const rouvrirFermeture = async (id: string) => {
    await supabase.from('fermetures_boulodrome').delete().eq('id', id)
    charger()
  }

  const peutReculer = debut > auj
  const choisi = choix && { ...choix, etat: etat(choix.jour, choix.creneau), resas: resasDe(choix.jour, choix.creneau) }
  const plage = choisi ? maPlage(choisi.jour, choisi.creneau) : []
  const reservable = !!choisi && (choisi.etat === 'libre' || choisi.etat === 'reserve' || choisi.etat === 'moi')
  const maxFin = choisi ? finMax(choisi.jour, choisi.creneau) : FIN_JOURNEE
  // Mes créneaux à venir, regroupés par plages d'heures qui se suivent.
  const mesPlages = useMemo(() => {
    const a = mesProchaines.filter((r) => r.jour > auj || creneauDe(r) >= creneauActuel)
      .sort((x, y) => (x.jour === y.jour ? creneauDe(x) - creneauDe(y) : x.jour.localeCompare(y.jour)))
    const groupes: Reservation[][] = []
    for (const r of a) {
      const g = groupes[groupes.length - 1]
      if (g && g[0].jour === r.jour && creneauDe(g[g.length - 1]) === creneauDe(r) - 1) g.push(r)
      else groupes.push([r])
    }
    return groupes
  }, [mesProchaines, auj, creneauActuel])

  return (
    <>
      <CarteMeteo />

      {/* Fermetures décidées par l'admin */}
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
                {admin && (
                  <button type="button" onClick={() => rouvrirFermeture(f.id)}
                    className="h-9 px-3 rounded-full bg-white text-mauve-fonce text-sm font-bold">Rouvrir</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {admin && <FermerBoulodrome apres={charger} />}

      {/* Calendrier par semaine */}
      <Carte className="flex flex-col gap-3 !p-3">
        <div className="flex items-center gap-2">
          <Bouton variante="secondaire" className="!px-3" disabled={!peutReculer} aria-label="Semaine précédente"
            onClick={() => { const d = ajouterJours(debut, -DUREE_SEMAINE); setDebut(d < auj ? auj : d); setChoix(null) }}>‹</Bouton>
          <div className="flex-1 text-center">
            <h2 className="font-extrabold text-mauve leading-tight">Occupation du boulodrome</h2>
            <p className="text-sm text-gray-600">du {jourMois(debut)} au {jourMois(finSemaine)}</p>
          </div>
          <Bouton variante="secondaire" className="!px-3" aria-label="Semaine suivante"
            onClick={() => { setDebut(ajouterJours(debut, DUREE_SEMAINE)); setChoix(null) }}>›</Bouton>
        </div>
        {debut !== auj && (
          <button type="button" onClick={() => { setDebut(auj); setChoix(null) }} className="self-center text-sm font-semibold text-mauve underline min-h-8">
            Revenir à aujourd'hui
          </button>
        )}

        {/* Légende */}
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label="Légende">
          {(['libre', 'reserve', 'moi', 'concours', 'ferme', 'passe'] as EtatCreneau[]).map((e) => (
            <li key={e} className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded ring-1 ring-gray-300" style={{ background: STYLE_ETAT[e].fond }} />
              {STYLE_ETAT[e].libelle}
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-600 -mt-1">Touchez une case pour voir qui vient et choisir combien de temps vous restez (30 min, 1h, 1h30…). Le chiffre = nombre de personnes.</p>

        {/* Grille : une colonne par jour, une ligne par demi-heure (7h – minuit) */}
        <div ref={grille} className="overflow-auto max-h-[30rem] rounded-xl ring-1 ring-mauve/15 relative">
          <table className="w-full border-separate border-spacing-0 text-xs select-none">
            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-30 bg-white w-11 min-w-11" />
                {jours.map((j) => {
                  const m = morceauxDate(j)
                  const special = concours.has(j) ? STYLE_ETAT.concours : fermetureDu(fermetures, j, 20) && fermetureDu(fermetures, j, 30) ? STYLE_ETAT.ferme : null
                  return (
                    <th key={j} scope="col" title={concours.get(j)}
                      className={`sticky top-0 z-20 px-0.5 py-1 min-w-10 font-bold border-b border-mauve/15 ${j === auj ? 'ring-2 ring-inset ring-mauve' : ''}`}
                      style={{ background: special?.fond ?? '#F7F0F9', color: special?.texte ?? '#5E2170' }}>
                      <span className="block uppercase text-[10px] leading-tight">{m.jourSemaine.replace('.', '')}</span>
                      <span className="block text-sm leading-tight">{m.jour}</span>
                      <span className="block text-[10px] leading-tight">{m.mois.replace('.', '')}</span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {CRENEAUX.map((h) => (
                <tr key={h} data-creneau={h}>
                  <th scope="row" className={`sticky left-0 z-10 bg-white text-right pr-1.5 border-b ${h % 2 ? 'border-gray-200 text-[10px] font-normal text-gray-400' : 'border-gray-100 font-semibold text-gray-600'}`}>
                    {h % 2 ? '30' : libelleHeure(h)}
                  </th>
                  {jours.map((j) => {
                    const e = etat(j, h)
                    const n = resasDe(j, h).length
                    const s = STYLE_ETAT[e]
                    const actif = choix?.jour === j && h >= choix.creneau && h < Math.max(fin, choix.creneau + 1)
                    return (
                      <td key={j} className="p-0.5 border-b border-gray-100">
                        <button type="button" onClick={() => ouvrir(j, h)}
                          aria-label={`${dateLongue(j)}, ${libelleCreneau(h)} : ${s.libelle}${n ? `, ${n} réservation${n > 1 ? 's' : ''}` : ''}`}
                          className={`w-full min-w-9 h-7 rounded-md font-bold ring-1 ring-inset ${e === 'libre' ? 'ring-mauve/25' : 'ring-black/5'} ${actif ? 'outline outline-3 outline-offset-1 outline-amber-400' : ''}`}
                          style={{ background: s.fond, color: s.texte }}>
                          {n > 0 ? n : ''}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Carte>

      {/* Fenêtre du créneau choisi : s'ouvre par-dessus la grille, pas besoin de descendre */}
      {choisi && (
        <div className="fixed inset-0 z-[60] bg-mauve-nuit/50 flex items-end sm:items-center justify-center" role="presentation"
          onClick={(ev) => { if (ev.target === ev.currentTarget) setChoix(null) }}>
          <div role="dialog" aria-modal="true" aria-labelledby="creneau-titre"
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-4 shadow-2xl flex flex-col gap-3 max-h-[88dvh] overflow-auto"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}>
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <h2 id="creneau-titre" className="text-lg font-extrabold text-mauve first-letter:uppercase">{dateLongue(choisi.jour)}</h2>
                <p className="font-semibold">{libelleCreneau(choisi.creneau)}</p>
              </div>
              <span className="rounded-full px-3 py-1 text-xs font-bold ring-1 ring-black/10"
                style={{ background: STYLE_ETAT[choisi.etat].fond, color: STYLE_ETAT[choisi.etat].texte }}>
                {STYLE_ETAT[choisi.etat].libelle}
              </span>
              <button type="button" onClick={() => setChoix(null)} aria-label="Fermer"
                className="w-10 h-10 -mt-1 -mr-1 rounded-full text-2xl text-gray-500 hover:bg-gray-100">×</button>
            </div>

            {choisi.etat === 'ferme' && (() => {
              const f = fermetureDu(fermetures, choisi.jour, choisi.creneau)!
              return <Message type="info">🔒 Boulodrome fermé {detailMoment(f.moment)}{f.motif ? ` : ${f.motif}` : ''}.</Message>
            })()}
            {choisi.etat === 'concours' && (
              <Message type="info">🏆 Concours à Mauves : <strong>{concours.get(choisi.jour)}</strong>. Le boulodrome n'est pas disponible ce jour-là.</Message>
            )}
            {admin && choisi.etat === 'concours' && (
              <Bouton variante="secondaire" disabled={occupe} onClick={() => rouvrirJour(choisi.jour, true)}>
                Laisser le boulodrome ouvert ce jour-là
              </Bouton>
            )}
            {admin && ouvertures.has(choisi.jour) && concoursBruts.has(choisi.jour) && (
              <div className="flex flex-col gap-2">
                <Message type="info">Jour de concours à Mauves ({concoursBruts.get(choisi.jour)}), laissé ouvert par l'administrateur.</Message>
                <Bouton variante="secondaire" disabled={occupe} onClick={() => rouvrirJour(choisi.jour, false)}>Refermer pour le concours</Bouton>
              </div>
            )}

            {/* Qui est là pendant ce créneau */}
            {choisi.resas.length > 0 ? (
              <div>
                <p className="font-semibold mb-1">{choisi.resas.length} personne{choisi.resas.length > 1 ? 's' : ''} sur ce créneau :</p>
                <ul className="flex flex-col gap-1.5">
                  {choisi.resas.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 border-l-4 border-mauve pl-3">
                      <span className="flex-1">
                        <strong>{r.prenom} {r.nom}</strong>{r.profile_id === profil?.id && ' (moi)'}
                        {!!depuis && r.created_at > depuis && r.profile_id !== profil?.id && (
                          <> <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-erreur text-white align-middle"><span className="w-1.5 h-1.5 rounded-full bg-white" />Nouveau</span></>
                        )}
                      </span>
                      {admin && r.profile_id !== profil?.id && (
                        <button type="button" disabled={occupe} onClick={() => annuler([r.id])} className="text-sm text-erreur font-semibold underline min-h-8">Retirer</button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              choisi.etat === 'libre' && <p className="text-gray-700">Personne n'occupe encore ce créneau.</p>
            )}

            {/* Combien de temps : 30 min, 1h, 1h30… */}
            {reservable && choisi.etat !== 'moi' && (
              <div className="flex flex-col gap-2 rounded-2xl bg-mauve-pale p-3">
                <p className="font-semibold">J'arrive à {libelleHeure(choisi.creneau)} et je reste :</p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-48 overflow-auto p-0.5" role="group" aria-label="Durée">
                  {suite(choisi.creneau + 1, maxFin + 1).map((f) => (
                    <button key={f} type="button" aria-pressed={fin === f} onClick={() => setFin(f)}
                      className={`min-h-11 rounded-xl px-1 leading-tight font-bold transition ${fin === f ? 'bg-mauve text-white shadow' : 'bg-white ring-1 ring-inset ring-mauve/30 text-mauve hover:bg-mauve-clair'}`}>
                      {libelleDuree(f - choisi.creneau)}
                      <span className={`block text-[11px] font-semibold ${fin === f ? 'text-white/85' : 'text-gray-500'}`}>→ {libelleHeure(f)}</span>
                    </button>
                  ))}
                </div>
                {maxFin < FIN_JOURNEE && (
                  <p className="text-sm text-gray-600">Au plus tard {libelleHeure(maxFin)} (ensuite : {STYLE_ETAT[etat(choisi.jour, maxFin)].libelle.toLowerCase()}).</p>
                )}
                <Bouton disabled={occupe} onClick={() => reserver(choisi.jour, choisi.creneau, fin)}>
                  {occupe ? 'Enregistrement…' : `Occuper ${libellePlage(choisi.creneau, fin)}`}
                </Bouton>
              </div>
            )}
            {choisi.etat === 'moi' && plage.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="font-semibold text-succes">Vous occupez {libellePlage(creneauDe(plage[0]), creneauDe(plage[plage.length - 1]) + 1)}.</p>
                {plage.length > 1 && (
                  <Bouton variante="danger" disabled={occupe} onClick={() => annuler(plage.map((r) => r.id))}>
                    Annuler {libellePlage(creneauDe(plage[0]), creneauDe(plage[plage.length - 1]) + 1)}
                  </Bouton>
                )}
                <Bouton variante={plage.length > 1 ? 'secondaire' : 'danger'} disabled={occupe}
                  onClick={() => annuler([plage.find((r) => creneauDe(r) === choisi.creneau)!.id])}>
                  Annuler seulement {libelleCreneau(choisi.creneau)}
                </Bouton>
                {finMax(choisi.jour, creneauDe(plage[plage.length - 1])) > creneauDe(plage[plage.length - 1]) + 1 && (
                  <Bouton variante="secondaire" disabled={occupe}
                    onClick={() => reserver(choisi.jour, creneauDe(plage[plage.length - 1]) + 1, creneauDe(plage[plage.length - 1]) + 2)}>
                    + Rester 30 min de plus
                  </Bouton>
                )}
              </div>
            )}
            {choisi.etat === 'passe' && <p className="text-sm text-gray-600">Ce créneau est passé.</p>}
            {succes && <Message type="succes">{succes}</Message>}
            {erreur && <Message type="erreur">{erreur}</Message>}
          </div>
        </div>
      )}

      {/* Mes créneaux à venir */}
      {mesPlages.length > 0 && (
        <Carte className="flex flex-col gap-2">
          <h2 className="text-lg font-extrabold text-mauve">Mes créneaux</h2>
          <ul className="flex flex-col gap-1.5">
            {mesPlages.map((g) => (
              <li key={g[0].id} className="flex items-center gap-2 rounded-xl bg-mauve-pale px-3 py-2">
                <button type="button" className="flex-1 text-left" onClick={() => {
                  if (g[0].jour < debut || g[0].jour > finSemaine) setDebut(g[0].jour)
                  ouvrir(g[0].jour, creneauDe(g[0]))
                }}>
                  <strong className="first-letter:uppercase inline-block">{dateLongue(g[0].jour)}</strong>
                  <span className="block text-sm">{libellePlage(creneauDe(g[0]), creneauDe(g[g.length - 1]) + 1)}</span>
                </button>
                <button type="button" disabled={occupe} onClick={() => annuler(g.map((r) => r.id))} className="text-sm text-erreur font-semibold underline min-h-8">Annuler</button>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </>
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
          placeholder="Ex. : travaux, entretien…" />
        <p className="text-xs text-gray-600">Inutile pour un concours à Mauves : le boulodrome est fermé automatiquement ce jour-là.</p>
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

// [a, a+1, …, b-1]
function suite(a: number, b: number): number[] {
  return Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i)
}
