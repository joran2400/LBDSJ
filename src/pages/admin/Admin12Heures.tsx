// Administration de la page « 12 Heures Boulistes » : affiche, date, horaires,
// repas, tirage, et blocs de texte libres (titre + texte) à ajouter / supprimer.
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bouton, CaseACocher, Carte, Champ, Chargement, Message, Titre, ZoneTexte } from '../../components/ui'
import { prevenirLibre } from '../../lib/notifications'
import { urlAffiche, usePage12h, type Bloc, type Page12h } from '../../lib/douzeHeures'
import { supabase } from '../../lib/supabase'

export function Admin12Heures() {
  const naviguer = useNavigate()
  const { page, erreur: erreurChargement } = usePage12h()
  const [p, setP] = useState<Page12h | null>(null)
  const [fichier, setFichier] = useState<File | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [prevenir, setPrevenir] = useState(false)

  useEffect(() => { if (page) setP(page) }, [page])

  if (erreurChargement) return <Message type="erreur">{erreurChargement}</Message>
  if (!p) return <Chargement />

  const maj = (champs: Partial<Page12h>) => { setP({ ...p, ...champs }); setSucces(null) }
  const majBloc = (i: number, champs: Partial<Bloc>) => maj({ blocs: p.blocs.map((b, k) => (k === i ? { ...b, ...champs } : b)) })
  const deplacer = (i: number, sens: -1 | 1) => {
    const blocs = [...p.blocs]
    ;[blocs[i], blocs[i + sens]] = [blocs[i + sens], blocs[i]]
    maj({ blocs })
  }

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null); setSucces(null)
    if (p.date_fin && p.date_evenement && p.date_fin < p.date_evenement) { setErreur('La date de fin doit être après la date de début.'); return }
    if (p.blocs.some((b) => !b.titre.trim())) { setErreur('Chaque bloc d\'information doit avoir un titre.'); return }
    setEnvoi(true)
    let affiche = p.affiche_path
    try {
      // 1) Nouvelle affiche : on téléverse l'image, puis on supprime l'ancienne.
      if (fichier) {
        if (fichier.size > 10 * 1024 * 1024) throw new Error('L\'image est trop lourde (10 Mo maximum).')
        const extension = fichier.name.split('.').pop()?.toLowerCase() || 'jpg'
        const chemin = `affiche-${Date.now()}.${extension}`
        const { error } = await supabase.storage.from('affiches').upload(chemin, fichier, { contentType: fichier.type })
        if (error) throw new Error('Le téléversement de l\'affiche a échoué (formats acceptés : JPG, PNG, WebP).')
        if (p.affiche_path) await supabase.storage.from('affiches').remove([p.affiche_path])
        affiche = chemin
      }
      // 2) Enregistrement des informations.
      const { error } = await supabase.from('twelve_hours_page').update({
        affiche_path: affiche,
        date_evenement: p.date_evenement || null,
        date_fin: p.date_fin || null,
        horaires: p.horaires?.trim() || null,
        repas: p.repas?.trim() || null,
        tirage: p.tirage?.trim() || null,
        blocs: p.blocs.map((b) => ({ titre: b.titre.trim(), texte: b.texte.trim() })),
      }).eq('id', 1)
      if (error) throw new Error('L\'enregistrement a échoué. Essayez de vous déconnecter puis de vous reconnecter.')
      setP({ ...p, affiche_path: affiche })
      setFichier(null)
      let texte = 'Page enregistrée.'
      if (prevenir) {
        try {
          await prevenirLibre({ titre: '12 Heures Boulistes', texte: 'Nouvelles informations sur la page des 12 Heures.', url: '/12-heures', pour: 'tous' })
        } catch { texte = 'Page enregistrée, mais la notification n’a pas fonctionné.' }
        setPrevenir(false)
      }
      setSucces(texte)
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  const retirerAffiche = async () => {
    if (!p.affiche_path) return
    await supabase.storage.from('affiches').remove([p.affiche_path])
    await supabase.from('twelve_hours_page').update({ affiche_path: null }).eq('id', 1)
    setP({ ...p, affiche_path: null })
    setSucces('Affiche retirée.')
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Bouton variante="secondaire" className="self-start" onClick={() => naviguer('/12-heures')}>← Voir la page</Bouton>
      <Titre>Modifier la page 12 Heures</Titre>

      <form onSubmit={enregistrer} className="flex flex-col gap-4" noValidate>
        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">Affiche</h2>
          {p.affiche_path && !fichier && (
            <>
              <img src={urlAffiche(p.affiche_path)!} alt="Affiche actuelle" className="max-h-80 object-contain self-start rounded-xl" />
              <Bouton variante="danger" className="self-start" onClick={retirerAffiche}>Retirer l'affiche</Bouton>
            </>
          )}
          {fichier && <img src={URL.createObjectURL(fichier)} alt="Nouvelle affiche" className="max-h-80 object-contain self-start rounded-xl" />}
          <label className="flex flex-col gap-1 font-semibold">
            {p.affiche_path ? 'Remplacer l\'affiche (image JPG, PNG ou WebP)' : 'Choisir l\'affiche (image JPG, PNG ou WebP)'}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
              className="min-h-11 text-base file:min-h-11 file:mr-3 file:px-4 file:rounded-xl file:border-0 file:ring-1 file:ring-mauve file:bg-white file:text-mauve file:font-semibold" />
          </label>
        </Carte>

        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">Informations</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <Champ libelle="Date" type="date" value={p.date_evenement ?? ''} onChange={(e) => maj({ date_evenement: e.target.value })} />
            <Champ libelle="Date de fin (facultative)" type="date" value={p.date_fin ?? ''} onChange={(e) => maj({ date_fin: e.target.value })} />
          </div>
          <ZoneTexte libelle="Horaires" rows={2} value={p.horaires ?? ''} onChange={(e) => maj({ horaires: e.target.value })} />
          <ZoneTexte libelle="Repas" rows={2} value={p.repas ?? ''} onChange={(e) => maj({ repas: e.target.value })} />
          <ZoneTexte libelle="Tirage" rows={2} value={p.tirage ?? ''} onChange={(e) => maj({ tirage: e.target.value })} />
        </Carte>

        <h2 className="text-lg font-extrabold text-mauve">Autres informations</h2>
        {p.blocs.length === 0 && <p>Ajoutez autant de blocs que nécessaire (règlement, lots, inscriptions…).</p>}
        {p.blocs.map((b, i) => (
          <Carte key={i} className="flex flex-col gap-3">
            <Champ libelle={`Titre du bloc ${i + 1}`} value={b.titre} onChange={(e) => majBloc(i, { titre: e.target.value })} />
            <ZoneTexte libelle="Texte" rows={4} value={b.texte} onChange={(e) => majBloc(i, { texte: e.target.value })} />
            <div className="flex flex-wrap gap-2">
              {i > 0 && <Bouton variante="secondaire" onClick={() => deplacer(i, -1)}>↑ Monter</Bouton>}
              {i < p.blocs.length - 1 && <Bouton variante="secondaire" onClick={() => deplacer(i, 1)}>↓ Descendre</Bouton>}
              <Bouton variante="danger" onClick={() => maj({ blocs: p.blocs.filter((_, k) => k !== i) })}>Supprimer ce bloc</Bouton>
            </div>
          </Carte>
        ))}
        <Bouton variante="secondaire" className="self-start" onClick={() => maj({ blocs: [...p.blocs, { titre: '', texte: '' }] })}>
          + Ajouter un bloc
        </Bouton>

        <CaseACocher libelle="🔔 Prévenir par notification" coche={prevenir} onChange={setPrevenir}
          aide="Envoyée à tous les téléphones qui ont activé les notifications." />
        {erreur && <Message type="erreur">{erreur}</Message>}
        {succes && <Message type="succes">{succes}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer la page'}</Bouton>
      </form>
    </div>
  )
}
