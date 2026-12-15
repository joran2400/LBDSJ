// Tableau de bord de l'administrateur : qui utilise l'application, et les chiffres de la saison.
// Les visites sont comptées une fois par téléphone et par jour, depuis la mise en place du compteur.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Carte, Chargement, Message, Titre } from '../../components/ui'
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
    </div>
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
