// Tableau de bord de l'administrateur : qui utilise l'application, et les chiffres de la saison.
// Les visites sont comptées une fois par téléphone et par jour, depuis la mise en place du compteur.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, Carte, Chargement, Message, Titre } from '../../components/ui'
import { ClicsPartenaires } from '../../components/Partenaires'
import { telechargerExcel, type Feuille } from '../../lib/inscriptions'
import { LIBELLE_ROLE } from '../../lib/types'
import { dateLongue, jourMois } from '../../lib/dates'
import { supabase } from '../../lib/supabase'

type Periode = { code: 'jour' | 'semaine' | 'mois' | 'saison'; membres: number; visiteurs: number }
type Semaine = { debut: string; membres: number; visiteurs: number }
type Donnees = {
  membres: { licencies: number; societaires: number; avec_compte: number; veterans: number; sans_naissance: number; jamais_connectes: number }
  periodes: Periode[]
  semaines: Semaine[]
  activite: {
    evenements_a_venir: number; inscriptions_saison: number; joueurs_saison: number
    photos_attente: number; photos_validees: number; telephones_notifies: number; membres_notifies: number
  }
  prochains: { id: string; titre: string; date_debut: string; inscrits: number; joueurs: number }[]
}

const LIBELLE_PERIODE: Record<Periode['code'], string> = {
  jour: "Aujourd'hui", semaine: '7 derniers jours', mois: '30 derniers jours', saison: 'Depuis le 1er septembre',
}

export function TableauDeBord() {
  const [d, setD] = useState<Donnees | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [periode, setPeriode] = useState<Periode['code']>('semaine')

  useEffect(() => {
    supabase.rpc('tableau_de_bord').then(({ data, error }) => {
      if (error || !data) setErreur('Impossible de charger le tableau de bord. Vérifiez votre connexion.')
      else setD(data as Donnees)
    })
  }, [])

  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!d) return <Chargement />

  const p = d.periodes.find((x) => x.code === periode)!
  const max = Math.max(1, ...d.semaines.map((s) => s.membres + s.visiteurs))

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <Titre>Tableau de bord</Titre>

      {/* Connexions */}
      <Carte className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold text-mauve">Qui utilise l'application ?</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-mauve-clair" role="group" aria-label="Période">
          {d.periodes.map((x) => (
            <button key={x.code} type="button" aria-pressed={periode === x.code} onClick={() => setPeriode(x.code)}
              className={`min-h-10 px-2 rounded-lg text-sm font-bold transition ${periode === x.code ? 'bg-mauve text-white shadow-sm' : 'text-mauve-fonce hover:bg-white/60'}`}>
              {LIBELLE_PERIODE[x.code]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Chiffre valeur={p.membres} libelle={`membre${p.membres > 1 ? 's' : ''} connecté${p.membres > 1 ? 's' : ''}`} fort />
          <Chiffre valeur={p.visiteurs} libelle={`visite${p.visiteurs > 1 ? 's' : ''} sans compte`} />
        </div>
        <p className="text-xs text-gray-600">
          Chaque personne n'est comptée qu'une fois sur la période (un visiteur : une fois par téléphone et par jour).
          Compteur en place depuis décembre 2026.
        </p>

        {/* 12 dernières semaines */}
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-mauve mt-1">12 dernières semaines</h3>
        <div className="flex items-end gap-1 h-36" role="img"
          aria-label={`Membres connectés par semaine : ${d.semaines.map((s) => `semaine du ${jourMois(s.debut)} : ${s.membres}`).join(', ')}`}>
          {d.semaines.map((s) => (
            <div key={s.debut} className="flex-1 h-full flex flex-col justify-end items-center gap-0.5" title={`Semaine du ${jourMois(s.debut)} : ${s.membres} membres, ${s.visiteurs} visites`}>
              <span className="text-[10px] font-bold text-mauve-fonce">{s.membres || ''}</span>
              <div className="w-full flex flex-col justify-end rounded-t-md overflow-hidden" style={{ height: `${((s.membres + s.visiteurs) / max) * 100}%`, minHeight: 2 }}>
                <div className="bg-mauve-clair" style={{ flex: s.visiteurs }} />
                <div className="bg-mauve" style={{ flex: s.membres || (s.visiteurs ? 0 : 1) }} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-gray-500 -mt-2">
          <span>{jourMois(d.semaines[0].debut)}</span><span>cette semaine</span>
        </div>
        <ul className="flex gap-4 text-xs text-gray-700">
          <li className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-mauve" />Membres</li>
          <li className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-mauve-clair ring-1 ring-mauve/20" />Visites sans compte</li>
        </ul>
      </Carte>

      <ClicsPartenaires />

      {/* Membres */}
      <Carte className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold text-mauve">Membres</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <Chiffre valeur={d.membres.licencies} libelle="licenciés" fort />
          <Chiffre valeur={d.membres.societaires} libelle="sociétaires" fort />
          <Chiffre valeur={d.membres.veterans} libelle="vétérans" />
          <Chiffre valeur={d.membres.avec_compte} libelle="avec un compte" />
          <Chiffre valeur={d.membres.jamais_connectes} libelle="jamais connectés" />
          <Chiffre valeur={d.activite.membres_notifies} libelle="avec les notifications" />
        </div>
        {d.membres.sans_naissance > 0 && (
          <Link to="/admin/comptes" className="text-sm font-semibold text-erreur underline">
            {d.membres.sans_naissance} licencié{d.membres.sans_naissance > 1 ? 's' : ''} sans date de naissance : à compléter
          </Link>
        )}
      </Carte>

      {/* Saison */}
      <Carte className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold text-mauve">Saison en cours</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <Chiffre valeur={d.activite.evenements_a_venir} libelle="événements à venir" />
          <Chiffre valeur={d.activite.inscriptions_saison} libelle="inscriptions" />
          <Chiffre valeur={d.activite.joueurs_saison} libelle="joueurs inscrits" />
          <Chiffre valeur={d.activite.photos_validees} libelle="photos sur le mur" />
          <Chiffre valeur={d.activite.photos_attente} libelle="photos à valider" lien={d.activite.photos_attente ? '/admin/mur' : undefined} />
          <Chiffre valeur={d.activite.telephones_notifies} libelle="téléphones abonnés" />
        </div>
        {d.prochains.length > 0 && (
          <>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-mauve mt-1">Prochains concours</h3>
            <ul className="flex flex-col divide-y divide-mauve/10">
              {d.prochains.map((e) => (
                <li key={e.id}>
                  <Link to={`/admin/inscriptions/${e.id}`} className="flex items-center justify-between gap-3 min-h-11 py-1.5">
                    <span className="min-w-0">
                      <span className="block font-semibold truncate">{e.titre}</span>
                      <span className="block text-xs text-gray-600 first-letter:uppercase">{dateLongue(e.date_debut)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-mauve">{e.inscrits} inscr. · {e.joueurs} joueurs</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Carte>

      <BilanSaison />
    </div>
  )
}

// ---------- Bilan de saison (1er novembre → 31 octobre), en Excel ----------
type LigneBilan = {
  nom: string; prenom: string; role: string; categorie: string | null; veteran: boolean
  concours: number; evenements_club: number; absences_club: number; heures_boulodrome: number
}

function BilanSaison() {
  const maintenant = new Date()
  const actuelle = maintenant.getMonth() >= 10 ? maintenant.getFullYear() : maintenant.getFullYear() - 1
  const [annee, setAnnee] = useState(actuelle)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const libelle = (a: number) => `${a}-${a + 1}`

  const exporter = async () => {
    setErreur(null); setEnvoi(true)
    const { data, error } = await supabase.rpc('bilan_saison', { p_annee: annee })
    if (error || !data) { setEnvoi(false); setErreur('Le bilan n\'a pas pu être préparé. Vérifiez votre connexion.'); return }
    const l = data as LigneBilan[]
    const somme = (k: 'concours' | 'evenements_club' | 'absences_club' | 'heures_boulodrome') => l.reduce((s, x) => s + Number(x[k]), 0)
    const actifs = (k: 'concours' | 'evenements_club' | 'heures_boulodrome') => l.filter((x) => Number(x[k]) > 0).length
    const feuilles: Feuille[] = [
      {
        nom: 'Par membre',
        titres: ['Nom', 'Prénom', 'Statut', 'Catégorie', 'Concours joués', 'Événements Club (présent)', 'Événements Club (absent)', 'Heures au boulodrome'],
        lignes: [
          ...l.map((x) => [x.nom, x.prenom, LIBELLE_ROLE[x.role as keyof typeof LIBELLE_ROLE] ?? x.role,
            [x.categorie, x.veteran ? 'Vétéran' : ''].filter(Boolean).join(' · '),
            Number(x.concours), Number(x.evenements_club), Number(x.absences_club), Number(x.heures_boulodrome)]),
          ['TOTAL', `${l.length} membres`, '', '', somme('concours'), somme('evenements_club'), somme('absences_club'), somme('heures_boulodrome')],
        ],
      },
      {
        nom: 'Résumé',
        titres: ['Saison', libelle(annee)],
        lignes: [
          ['Période', `du 1er novembre ${annee} au 31 octobre ${annee + 1}`],
          ['Membres actifs', l.length],
          ['Membres ayant joué au moins un concours', actifs('concours')],
          ['Participations aux concours', somme('concours')],
          ['Membres présents à au moins un événement Club', actifs('evenements_club')],
          ['Présences aux événements Club', somme('evenements_club')],
          ['Membres venus au boulodrome (créneaux indiqués)', actifs('heures_boulodrome')],
          ['Heures de boulodrome indiquées', somme('heures_boulodrome')],
        ],
      },
    ]
    await telechargerExcel(feuilles, `Bilan saison ${libelle(annee)}`)
    setEnvoi(false)
  }

  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Bilan de saison</h2>
      <p className="text-sm text-gray-600 -mt-2">
        Du 1er novembre au 31 octobre, pour chaque membre : concours joués, présences aux événements Club, heures indiquées au boulodrome. Pratique pour l'Assemblée générale.
      </p>
      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-mauve-clair self-start" role="group" aria-label="Saison">
        {[actuelle, actuelle - 1, actuelle - 2].map((a) => (
          <button key={a} type="button" aria-pressed={annee === a} onClick={() => setAnnee(a)}
            className={`min-h-10 px-3 rounded-lg text-sm font-bold transition ${annee === a ? 'bg-mauve text-white shadow-sm' : 'text-mauve-fonce hover:bg-white/60'}`}>
            {libelle(a)}{a === actuelle ? ' (en cours)' : ''}
          </button>
        ))}
      </div>
      <Bouton variante="secondaire" className="self-start" disabled={envoi} onClick={() => void exporter()}>
        {envoi ? 'Préparation…' : `⬇️ Bilan de la saison ${libelle(annee)} (Excel)`}
      </Bouton>
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}

function Chiffre({ valeur, libelle, fort = false, lien }: { valeur: number; libelle: string; fort?: boolean; lien?: string }) {
  const contenu = (
    <>
      <span className={`block text-2xl font-extrabold ${fort ? 'text-mauve' : 'text-mauve-nuit'}`}>{valeur}</span>
      <span className="block text-xs font-semibold text-gray-600 leading-tight">{libelle}</span>
    </>
  )
  const classe = `rounded-xl px-3 py-2.5 ${fort ? 'bg-mauve-pale ring-1 ring-mauve/15' : 'bg-gray-50'}`
  return lien ? <Link to={lien} className={`${classe} ring-2 ring-erreur`}>{contenu}</Link> : <div className={classe}>{contenu}</div>
}
