// Partenaires et sponsors du club :
//  - BlocPartenaires    : bloc « Nos partenaires » de la page des 12 Heures (visible par tous)
//  - GestionPartenaires : l'admin ajoute, modifie, range et retire les partenaires (logo, nom, lien, petit texte)
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { urlAffiche } from '../lib/douzeHeures'
import { Bouton, Carte, Champ, Chargement, Message } from './ui'

export type Partenaire = { id: string; nom: string; lien: string | null; texte: string; logo_chemin: string | null; ordre: number }

function usePartenaires() {
  const [liste, setListe] = useState<Partenaire[] | null>(null)
  const charger = useCallback(() => {
    supabase.from('partenaires').select('*').order('ordre').order('nom')
      .then(({ data }) => setListe((data ?? []) as Partenaire[]))
  }, [])
  useEffect(charger, [charger])
  return { liste, recharger: charger }
}

// Texte du bouton, selon l'adresse du partenaire.
const estFacebook = (lien: string) => /^https?:\/\/([\w-]+\.)*(facebook\.com|fb\.com|fb\.me)(\/|$)/i.test(lien)

// Compte la visite envoyée au partenaire (sans savoir qui a cliqué).
function noterClic(id: string) {
  void supabase.rpc('noter_clic_partenaire', { p_id: id }).then(() => undefined)
}

export function BlocPartenaires() {
  const { liste } = usePartenaires()
  if (!liste?.length) return null
  return (
    <Carte>
      <h2 className="text-lg font-extrabold text-mauve">Nos partenaires</h2>
      <p className="text-sm text-gray-600 mb-3">
        Ils soutiennent le club{liste.some((p) => p.lien) ? ' : touchez un partenaire pour le découvrir.' : '.'}
      </p>
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {liste.map((p) => {
          const contenu = (
            <>
              <span className="h-20 w-full grid place-items-center rounded-xl bg-white">
                {p.logo_chemin
                  ? <img src={urlAffiche(p.logo_chemin)!} alt={`Logo ${p.nom}`} className="max-h-18 max-w-full object-contain" loading="lazy" />
                  : <span className="text-3xl" aria-hidden="true">🤝</span>}
              </span>
              <span className="font-bold text-sm text-center leading-tight text-mauve-nuit">{p.nom}</span>
              {p.texte && <span className="text-xs text-center text-gray-600 leading-snug">{p.texte}</span>}
              {p.lien && (
                <span className="mt-auto inline-flex items-center justify-center gap-1.5 min-h-8 px-3 rounded-full bg-gradient-to-r from-mauve to-mauve-fonce text-white text-xs font-bold shadow-sm shadow-mauve/30">
                  {estFacebook(p.lien) ? 'Voir sa page' : 'Visiter le site'}
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                    className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                </span>
              )}
            </>
          )
          const style = 'h-full flex flex-col items-center gap-1.5 rounded-2xl bg-mauve-pale ring-1 ring-mauve/10 p-2.5'
          return (
            <li key={p.id}>
              {p.lien
                ? <a href={p.lien} onClick={() => noterClic(p.id)} target="_blank" rel="noreferrer" className={`${style} group shadow-sm hover:shadow-md hover:ring-mauve/40 active:scale-[.97] transition`}>{contenu}</a>
                : <div className={style}>{contenu}</div>}
            </li>
          )
        })}
      </ul>
    </Carte>
  )
}

// « 12 visites, dont 3 ces 30 derniers jours »
function texteClics(c?: { total: number; trente_jours: number }): string {
  if (!c?.total) return '👆 Pas encore de visite'
  return `👆 ${c.total} visite${c.total > 1 ? 's' : ''}, dont ${c.trente_jours} ces 30 derniers jours`
}

const TYPES_LOGO = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
const vide = { nom: '', lien: '', texte: '' }

export function GestionPartenaires() {
  const { liste, recharger } = usePartenaires()
  const [clics, setClics] = useState<{ partenaire_id: string; total: number; trente_jours: number }[] | null>(null)
  useEffect(() => {
    supabase.rpc('clics_partenaires').then(({ data, error }) => { if (!error) setClics(data) })
  }, [])
  const [edition, setEdition] = useState<{ id: string | null; nom: string; lien: string; texte: string; logo: File | null; ancien: string | null } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const enregistrer = async () => {
    if (!edition) return
    setErreur(null)
    const lien = edition.lien.trim()
    if (!edition.nom.trim()) { setErreur('Indiquez le nom du partenaire.'); return }
    if (lien && !/^https?:\/\/\S+\.\S+/.test(lien)) { setErreur('Le lien doit commencer par https:// (adresse du site ou de la page Facebook).'); return }
    if (edition.logo && !TYPES_LOGO.includes(edition.logo.type)) { setErreur('Choisissez une image (JPG, PNG, WebP ou SVG).'); return }
    if (edition.logo && edition.logo.size > 5 * 1024 * 1024) { setErreur('Logo trop lourd (5 Mo au maximum).'); return }
    setEnvoi(true)
    let logo = edition.ancien
    if (edition.logo) {
      const ext = edition.logo.name.split('.').pop()?.toLowerCase() || 'png'
      const chemin = `partenaires/${crypto.randomUUID()}.${ext}`
      const { error } = await supabase.storage.from('affiches').upload(chemin, edition.logo, { contentType: edition.logo.type })
      if (error) { setEnvoi(false); setErreur("Le logo n'a pas été envoyé. Vérifiez votre connexion."); return }
      logo = chemin
    }
    const donnees = { nom: edition.nom.trim(), lien: lien || null, texte: edition.texte.trim(), logo_chemin: logo }
    const { error } = edition.id
      ? await supabase.from('partenaires').update(donnees).eq('id', edition.id)
      : await supabase.from('partenaires').insert({ ...donnees, ordre: (liste?.length ?? 0) })
    setEnvoi(false)
    if (error) { setErreur("Le partenaire n'a pas été enregistré."); return }
    if (edition.logo && edition.ancien) await supabase.storage.from('affiches').remove([edition.ancien])
    setEdition(null)
    recharger()
  }

  const retirer = async (p: Partenaire) => {
    if (!window.confirm(`Retirer « ${p.nom} » des partenaires ?`)) return
    const { error } = await supabase.from('partenaires').delete().eq('id', p.id)
    if (error) { setErreur("Le partenaire n'a pas été retiré."); return }
    if (p.logo_chemin) await supabase.storage.from('affiches').remove([p.logo_chemin])
    recharger()
  }

  const deplacer = async (i: number, sens: -1 | 1) => {
    if (!liste) return
    const l = [...liste]; const j = i + sens
    ;[l[i], l[j]] = [l[j], l[i]]
    await Promise.all(l.map((p, k) => supabase.from('partenaires').update({ ordre: k }).eq('id', p.id)))
    recharger()
  }

  return (
    <Carte className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold text-mauve">Nos partenaires</h2>
      <p className="text-sm text-gray-600 -mt-2">Affichés sur la page des 12 Heures, sous la date et avant les autres blocs. Enregistrés tout de suite.</p>
      {!liste && <Chargement />}
      {liste?.map((p, i) => (
        <div key={p.id} className="flex items-center gap-3 rounded-xl bg-mauve-pale p-2">
          <span className="w-14 h-14 shrink-0 grid place-items-center rounded-lg bg-white">
            {p.logo_chemin ? <img src={urlAffiche(p.logo_chemin)!} alt="" className="max-w-12 max-h-12 object-contain" /> : '🤝'}
          </span>
          <span className="flex-1 min-w-0">
            <b className="block truncate">{p.nom}</b>
            {p.lien && <span className="block text-xs text-gray-600 truncate">{p.lien}</span>}
            {p.lien && clics && <span className="block text-xs font-bold text-mauve">{texteClics(clics.find((c) => c.partenaire_id === p.id))}</span>}
          </span>
          <span className="flex gap-1 shrink-0">
            {i > 0 && <button type="button" aria-label="Monter" onClick={() => void deplacer(i, -1)} className="w-9 h-9 rounded-lg text-mauve hover:bg-white">↑</button>}
            {i < liste.length - 1 && <button type="button" aria-label="Descendre" onClick={() => void deplacer(i, 1)} className="w-9 h-9 rounded-lg text-mauve hover:bg-white">↓</button>}
            <button type="button" aria-label={`Modifier ${p.nom}`} onClick={() => setEdition({ id: p.id, nom: p.nom, lien: p.lien ?? '', texte: p.texte, logo: null, ancien: p.logo_chemin })} className="w-9 h-9 rounded-lg text-mauve hover:bg-white">✏️</button>
            <button type="button" aria-label={`Retirer ${p.nom}`} onClick={() => void retirer(p)} className="w-9 h-9 rounded-lg text-erreur hover:bg-white">🗑️</button>
          </span>
        </div>
      ))}
      {edition ? (
        <div className="flex flex-col gap-3 rounded-xl ring-1 ring-mauve/20 p-3">
          <Champ libelle="Nom" required maxLength={80} value={edition.nom} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} />
          <Champ libelle="Lien (facultatif)" type="url" inputMode="url" placeholder="https://…" value={edition.lien} onChange={(e) => setEdition({ ...edition, lien: e.target.value })}
            aide="Site internet ou page Facebook du partenaire." />
          <Champ libelle="Petit texte (facultatif)" maxLength={200} value={edition.texte} onChange={(e) => setEdition({ ...edition, texte: e.target.value })}
            placeholder="Ex. : Boulangerie à Mauves" />
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-sm text-gray-800">{edition.ancien ? 'Remplacer le logo' : 'Logo (facultatif)'}</span>
            <input type="file" accept={TYPES_LOGO.join(',')} onChange={(e) => setEdition({ ...edition, logo: e.target.files?.[0] ?? null })} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Bouton disabled={envoi} onClick={() => void enregistrer()}>{envoi ? 'Enregistrement…' : 'Enregistrer le partenaire'}</Bouton>
            <Bouton variante="secondaire" onClick={() => { setEdition(null); setErreur(null) }}>Annuler</Bouton>
          </div>
        </div>
      ) : (
        <Bouton variante="secondaire" className="self-start" onClick={() => setEdition({ id: null, ...vide, logo: null, ancien: null })}>+ Ajouter un partenaire</Bouton>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}
