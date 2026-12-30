// Admin : sondages. Créer une question (2 à 8 choix, une ou plusieurs réponses, public, date de fin),
// prévenir par notification, suivre les résultats et qui a voté quoi, fermer ou supprimer.
import { useState, type FormEvent } from 'react'
import { CarteSondage } from '../../components/CarteSondage'
import { ChoixInvites } from '../../components/ChoixInvites'
import { Bouton, CaseACocher, Carte, Champ, Chargement, ChoixBoutons, Message, Titre } from '../../components/ui'
import { aujourdhui } from '../../lib/dates'
import {
  VISIBILITES_SONDAGE, changerSondage, creerSondage, estOuvert, prevenirSondage, supprimerSondage, texteEnvoi, useSondages, votesDetail,
  type Sondage, type VisibiliteSondage, type VoteDetail,
} from '../../lib/sondages'

export function Sondages() {
  const { sondages, recharger } = useSondages()
  const [nouveau, setNouveau] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  if (!sondages) return <Chargement />
  const ouverts = sondages.filter((s) => estOuvert(s))
  const termines = sondages.filter((s) => !estOuvert(s))
  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>Sondages</Titre>
      <p className="text-gray-700 -mt-2">Les sondages ouverts s'affichent sur l'accueil des personnes conviées.</p>
      {info && <Message type="info">{info}</Message>}
      {nouveau
        ? <FormulaireSondage annuler={() => setNouveau(false)} fini={(m) => { setNouveau(false); setInfo(m); recharger() }} />
        : <Bouton onClick={() => { setInfo(null); setNouveau(true) }}>+ Nouveau sondage</Bouton>}
      {ouverts.length > 0 && <h2 className="text-lg font-extrabold text-mauve-nuit mt-2">En cours</h2>}
      {ouverts.map((s) => <FicheSondage key={s.id} sondage={s} recharger={recharger} />)}
      {termines.length > 0 && <h2 className="text-lg font-extrabold text-mauve-nuit mt-2">Terminés</h2>}
      {termines.map((s) => <FicheSondage key={s.id} sondage={s} recharger={recharger} />)}
      {sondages.length === 0 && !nouveau && <Message type="info">Aucun sondage pour le moment.</Message>}
    </div>
  )
}

function FicheSondage({ sondage: s, recharger }: { sondage: Sondage; recharger: () => void }) {
  const [votes, setVotes] = useState<VoteDetail[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoiNotif, setEnvoiNotif] = useState<string | null>(null)
  const ouvert = estOuvert(s)
  const renvoyer = async () => {
    setErreur(null); setEnvoiNotif('Envoi…')
    try { setEnvoiNotif(texteEnvoi(await prevenirSondage(s.id))) } catch (e) { setEnvoiNotif(null); setErreur(`La notification n'a pas fonctionné : ${(e as Error).message}`) }
  }
  const action = async (f: () => Promise<void>) => {
    setErreur(null)
    try { await f(); recharger() } catch (e) { setErreur((e as Error).message) }
  }
  return (
    <Carte className="flex flex-col gap-3">
      <CarteSondage sondage={s} admin />
      <p className="text-sm text-gray-600">Pour : {VISIBILITES_SONDAGE.find((v) => v.code === s.visibilite)?.libelle}</p>
      <details onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && !votes) void votesDetail(s.id).then(setVotes) }}
        className="rounded-xl bg-mauve-pale px-3 py-2">
        <summary className="font-bold text-mauve cursor-pointer min-h-8">Qui a voté quoi ?</summary>
        {!votes ? <Chargement /> : (
          <ul className="mt-1 text-sm flex flex-col gap-0.5">
            {votes.map((v) => (
              <li key={v.profile_id}>
                <b>{v.prenom} {v.nom}</b> : {v.choix ? v.choix.map((i) => s.choix[i]).join(', ') : <span className="text-gray-500">pas encore voté</span>}
              </li>
            ))}
          </ul>
        )}
      </details>
      <div className="flex flex-wrap gap-2">
        {ouvert
          ? <Bouton variante="secondaire" onClick={() => void action(() => changerSondage(s.id, { ferme: true }))}>Fermer le sondage</Bouton>
          : <Bouton variante="secondaire" onClick={() => void action(() => changerSondage(s.id, { ferme: false, date_fin: s.date_fin && s.date_fin < aujourdhui() ? null : s.date_fin }))}>Rouvrir</Bouton>}
        {ouvert && <Bouton variante="secondaire" disabled={envoiNotif === 'Envoi…'} onClick={() => void renvoyer()}>🔔 Renvoyer la notification</Bouton>}
        <Bouton variante="danger" onClick={() => { if (window.confirm('Supprimer ce sondage et tous ses votes ?')) void action(() => supprimerSondage(s.id)) }}>Supprimer</Bouton>
      </div>
      {envoiNotif && envoiNotif !== 'Envoi…' && <Message type="info">{envoiNotif}</Message>}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}

function FormulaireSondage({ annuler, fini }: { annuler: () => void; fini: (message: string) => void }) {
  const [question, setQuestion] = useState('')
  const [choix, setChoix] = useState(['', ''])
  const [multiple, setMultiple] = useState(false)
  const [visibilite, setVisibilite] = useState<VisibiliteSondage>('membres')
  const [invites, setInvites] = useState<string[]>([])
  const [dateFin, setDateFin] = useState('')
  const [prevenir, setPrevenir] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    const liste = choix.map((c) => c.trim()).filter(Boolean)
    if (!question.trim()) { setErreur('Écrivez la question.'); return }
    if (liste.length < 2) { setErreur('Indiquez au moins 2 choix.'); return }
    if (new Set(liste.map((c) => c.toLowerCase())).size !== liste.length) { setErreur('Deux choix sont identiques.'); return }
    if (visibilite === 'choix' && invites.length === 0) { setErreur('Cochez au moins une personne conviée.'); return }
    if (dateFin && dateFin < aujourdhui()) { setErreur('La date de fin est déjà passée.'); return }
    setEnvoi(true)
    try {
      const pb = await creerSondage({ question: question.trim(), choix: liste, multiple, visibilite, date_fin: dateFin || null }, invites, prevenir)
      fini(pb)
    } catch (err) { setErreur((err as Error).message); setEnvoi(false) }
  }

  return (
    <Carte>
      <form onSubmit={envoyer} className="flex flex-col gap-4" noValidate>
        <h2 className="text-lg font-extrabold text-mauve">Nouveau sondage</h2>
        <Champ libelle="Question" required maxLength={200} value={question} onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ex. : Quel menu pour le repas de début de saison ?" />
        <div className="flex flex-col gap-2">
          <p className="font-semibold text-sm text-gray-800">Choix (2 à 8)</p>
          {choix.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input value={c} maxLength={80} aria-label={`Choix ${i + 1}`} placeholder={`Choix ${i + 1}`}
                onChange={(e) => setChoix(choix.map((x, j) => (j === i ? e.target.value : x)))}
                className="flex-1 min-h-11 px-3 rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-mauve" />
              {choix.length > 2 && (
                <button type="button" aria-label={`Retirer le choix ${i + 1}`} onClick={() => setChoix(choix.filter((_, j) => j !== i))}
                  className="w-11 h-11 rounded-xl text-xl text-erreur hover:bg-red-50">×</button>
              )}
            </div>
          ))}
          {choix.length < 8 && (
            <button type="button" onClick={() => setChoix([...choix, ''])} className="self-start text-sm font-semibold text-mauve underline min-h-9">+ Ajouter un choix</button>
          )}
        </div>
        <CaseACocher libelle="Plusieurs réponses possibles" coche={multiple} onChange={setMultiple} />
        <ChoixBoutons libelle="Qui peut voter ?" valeur={visibilite} onChange={setVisibilite}
          options={VISIBILITES_SONDAGE.map((v) => ({ valeur: v.code, libelle: v.libelle }))} />
        {visibilite === 'choix' && <ChoixInvites choisis={invites} changer={setInvites} />}
        <Champ libelle="Date de fin (facultative)" type="date" value={dateFin} min={aujourdhui()} onChange={(e) => setDateFin(e.target.value)}
          aide="Le sondage se ferme tout seul après ce jour. Sinon, fermez-le à la main." />
        <CaseACocher libelle="🔔 Prévenir par notification" coche={prevenir} onChange={setPrevenir}
          aide="Notification « Nouveau sondage » envoyée aux personnes qui peuvent voter." />
        {erreur && <Message type="erreur">{erreur}</Message>}
        <div className="flex flex-wrap gap-2">
          <Bouton type="submit" disabled={envoi}>{envoi ? 'Création…' : 'Créer le sondage'}</Bouton>
          <Bouton variante="secondaire" onClick={annuler}>Annuler</Bouton>
        </div>
      </form>
    </Carte>
  )
}
