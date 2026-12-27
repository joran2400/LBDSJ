// Boulodrome :
//  - météo en direct au stade de Mauves ;
//  - calendrier des réservations par quinzaine (on peut avancer aussi loin qu'on veut) :
//    un créneau = une heure ; les licenciés et sociétaires réservent, plusieurs personnes
//    peuvent réserver la même heure et tout le monde voit qui vient ;
//  - couleurs : libre, réservé, ma réservation, concours à Mauves (boulodrome pas disponible), fermé, passé ;
//  - l'admin ferme le boulodrome (journée / matin / après-midi), ou rouvre un jour de concours à Mauves.
// Onglet « Prêt de matériel » : seulement pour les personnes choisies par l'admin (voir PretMateriel).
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
  DUREE_QUINZAINE, HEURES, STYLE_ETAT, ajouterJours, etatCreneau, fermetureDu, heureParis, joursDeConcours,
  joursDeConcoursBruts, joursDepuis, libelleCreneau, type EtatCreneau, type Fermeture, type Moment, type Reservation,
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
      {([['occupation', 'Réservations', nouveautes.boulodrome], ['materiel', 'Prêt de matériel', nouveautes.materiel]] as const).map(([code, libelle, n]) => (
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
    <section aria-label="Météo au stade de Mauves"
      className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-sky-600 to-mauve-fonce flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="text-5xl leading-none" aria-hidden="true">{d.icone}</span>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-white/80">Météo en direct · stade de Mauves</p>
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
  const [choix, setChoix] = useState<{ jour: string; heure: number } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [maintenant, setMaintenant] = useState(() => new Date())

  const jours = useMemo(() => joursDepuis(debut), [debut])
  const fin = jours[jours.length - 1]
  const auj = aujourdhui(maintenant)
  const heureActuelle = heureParis(maintenant)

  const maj = useActualisation(['reservations_boulodrome', 'ouvertures_boulodrome', 'twelve_hours_page'])
  const reveil = useActualisation('tout')
  const charger = useCallback(() => {
    setMaintenant(new Date())
    supabase.rpc('liste_reservations', { p_du: debut, p_au: fin })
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
  }, [debut, fin, profil])
  useEffect(charger, [charger, maj, reveil])
  // L'heure qui passe grise les créneaux écoulés.
  useEffect(() => {
    const t = setInterval(() => setMaintenant(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const concours = useMemo(() => joursDeConcours(evenements ?? [], douze, ouvertures), [evenements, douze, ouvertures])
  const concoursBruts = useMemo(() => joursDeConcoursBruts(evenements ?? [], douze), [evenements, douze])

  // Réservations par créneau « jour|heure ».
  const parCreneau = useMemo(() => {
    const m = new Map<string, Reservation[]>()
    for (const r of reservations ?? []) {
      const cle = `${r.jour}|${r.heure}`
      m.set(cle, [...(m.get(cle) ?? []), r])
    }
    return m
  }, [reservations])
  const resasDe = (jour: string, h: number) => parCreneau.get(`${jour}|${h}`) ?? []
  const etat = (jour: string, h: number): EtatCreneau => etatCreneau({
    jour, heure: h, aujourdhui: auj, heureActuelle, fermetures, concours, reservations: resasDe(jour, h), moi: profil?.id,
  })

  // La grille s'ouvre vers 8h (on peut remonter jusqu'à minuit).
  const grille = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const ligne = grille.current?.querySelector<HTMLElement>('[data-heure="8"]')
    if (grille.current && ligne) grille.current.scrollTop = ligne.offsetTop - 40
  }, [reservations === null])

  const reserver = async (jour: string, h: number) => {
    setOccupe(true); setErreur(null)
    const { error } = await supabase.from('reservations_boulodrome').insert({ profile_id: profil!.id, jour, heure: h })
    setOccupe(false)
    if (error) {
      setErreur(error.code === '23505' ? 'Vous avez déjà réservé ce créneau.'
        : error.code === '42501' ? 'Ce créneau n\'est plus réservable (passé, fermé ou concours à Mauves).'
          : erreurEnregistrement(error, 'La réservation n\'a pas pu être enregistrée'))
      return
    }
    charger()
  }
  const annuler = async (id: string) => {
    setOccupe(true); setErreur(null)
    const { error } = await supabase.from('reservations_boulodrome').delete().eq('id', id)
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
  const choisi = choix && { ...choix, etat: etat(choix.jour, choix.heure), resas: resasDe(choix.jour, choix.heure) }
  const maResa = choisi?.resas.find((r) => r.profile_id === profil?.id)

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

      {/* Calendrier par quinzaine */}
      <Carte className="flex flex-col gap-3 !p-3">
        <div className="flex items-center gap-2">
          <Bouton variante="secondaire" className="!px-3" disabled={!peutReculer} aria-label="Quinzaine précédente"
            onClick={() => { const d = ajouterJours(debut, -DUREE_QUINZAINE); setDebut(d < auj ? auj : d); setChoix(null) }}>‹</Bouton>
          <div className="flex-1 text-center">
            <h2 className="font-extrabold text-mauve leading-tight">Réserver le boulodrome</h2>
            <p className="text-sm text-gray-600">du {jourMois(debut)} au {jourMois(fin)}</p>
          </div>
          <Bouton variante="secondaire" className="!px-3" aria-label="Quinzaine suivante"
            onClick={() => { setDebut(ajouterJours(debut, DUREE_QUINZAINE)); setChoix(null) }}>›</Bouton>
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
        <p className="text-xs text-gray-600 -mt-1">Touchez une case pour voir qui vient et réserver. Le chiffre = nombre de personnes.</p>

        {/* Grille : une colonne par jour, une ligne par heure */}
        <div ref={grille} className="overflow-auto max-h-[28rem] rounded-xl ring-1 ring-mauve/15 relative">
          <table className="border-separate border-spacing-0 text-xs select-none">
            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-30 bg-white w-11 min-w-11" />
                {jours.map((j) => {
                  const m = morceauxDate(j)
                  const special = concours.has(j) ? STYLE_ETAT.concours : fermetureDu(fermetures, j, 10) && fermetureDu(fermetures, j, 15) ? STYLE_ETAT.ferme : null
                  return (
                    <th key={j} scope="col" title={concours.get(j)}
                      className={`sticky top-0 z-20 px-0.5 py-1 min-w-11 w-11 font-bold border-b border-mauve/15 ${j === auj ? 'ring-2 ring-inset ring-mauve' : ''}`}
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
              {HEURES.map((h) => (
                <tr key={h} data-heure={h}>
                  <th scope="row" className="sticky left-0 z-10 bg-white text-right pr-1.5 font-semibold text-gray-600 border-b border-gray-100">{h}h</th>
                  {jours.map((j) => {
                    const e = etat(j, h)
                    const n = resasDe(j, h).length
                    const s = STYLE_ETAT[e]
                    const actif = choix?.jour === j && choix.heure === h
                    return (
                      <td key={j} className="p-0.5 border-b border-gray-100">
                        <button type="button" onClick={() => { setChoix({ jour: j, heure: h }); setErreur(null) }}
                          aria-label={`${dateLongue(j)}, ${libelleCreneau(h)} : ${s.libelle}${n ? `, ${n} réservation${n > 1 ? 's' : ''}` : ''}`}
                          className={`w-10 h-8 rounded-md font-bold ring-1 ring-inset ${e === 'libre' ? 'ring-mauve/25' : 'ring-black/5'} ${actif ? 'outline outline-3 outline-offset-1 outline-amber-400' : ''}`}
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

      {/* Détail du créneau choisi */}
      {choisi && (
        <Carte className="flex flex-col gap-3 ring-2 !ring-mauve/40">
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <h2 className="text-lg font-extrabold text-mauve first-letter:uppercase">{dateLongue(choisi.jour)}</h2>
              <p className="font-semibold">{libelleCreneau(choisi.heure)}</p>
            </div>
            <span className="rounded-full px-3 py-1 text-xs font-bold ring-1 ring-black/10"
              style={{ background: STYLE_ETAT[choisi.etat].fond, color: STYLE_ETAT[choisi.etat].texte }}>
              {STYLE_ETAT[choisi.etat].libelle}
            </span>
          </div>

          {choisi.etat === 'ferme' && (() => {
            const f = fermetureDu(fermetures, choisi.jour, choisi.heure)!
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

          {choisi.resas.length > 0 ? (
            <div>
              <p className="font-semibold mb-1">{choisi.resas.length} personne{choisi.resas.length > 1 ? 's' : ''} :</p>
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
                      <button type="button" disabled={occupe} onClick={() => annuler(r.id)} className="text-sm text-erreur font-semibold underline min-h-8">Retirer</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            choisi.etat === 'libre' && <p className="text-gray-700">Personne n'a encore réservé ce créneau.</p>
          )}

          {maResa ? (
            choisi.etat !== 'passe' && <Bouton variante="danger" disabled={occupe} onClick={() => annuler(maResa.id)}>Annuler ma réservation</Bouton>
          ) : (
            (choisi.etat === 'libre' || choisi.etat === 'reserve') && (
              <Bouton disabled={occupe} onClick={() => reserver(choisi.jour, choisi.heure)}>
                {occupe ? 'Enregistrement…' : `Réserver ${libelleCreneau(choisi.heure)}`}
              </Bouton>
            )
          )}
          {choisi.etat === 'passe' && <p className="text-sm text-gray-600">Ce créneau est passé.</p>}
          {erreur && <Message type="erreur">{erreur}</Message>}
        </Carte>
      )}

      {/* Mes prochaines réservations */}
      {mesProchaines.length > 0 && (
        <Carte className="flex flex-col gap-2">
          <h2 className="text-lg font-extrabold text-mauve">Mes réservations</h2>
          <ul className="flex flex-col gap-1.5">
            {mesProchaines.filter((r) => r.jour > auj || r.heure >= heureActuelle).map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-xl bg-mauve-pale px-3 py-2">
                <button type="button" className="flex-1 text-left" onClick={() => {
                  if (r.jour < debut || r.jour > fin) setDebut(r.jour)
                  setChoix({ jour: r.jour, heure: r.heure })
                }}>
                  <strong className="first-letter:uppercase inline-block">{dateLongue(r.jour)}</strong>
                  <span className="block text-sm">{libelleCreneau(r.heure)}</span>
                </button>
                <button type="button" disabled={occupe} onClick={() => annuler(r.id)} className="text-sm text-erreur font-semibold underline min-h-8">Annuler</button>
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
