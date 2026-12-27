// Administration des inscriptions.
//   /admin/inscriptions        => liste des événements avec inscription
//   /admin/inscriptions/:id    => inscrits d'un événement, exports, impression
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Bouton, BoutonLien, Carte, Chargement, ChoixBoutons, Message, Titre } from '../../components/ui'
import { dateCourte, dateLongue } from '../../lib/dates'
import { FORMATIONS, avecInscription, estPasse, formulesDe, inscriptionOfficielle, trierParDate, useEvenements, useTypesEvenements, type Evenement } from '../../lib/evenements'
import {
  COLONNES_INSCRIPTION, annulerInscription, deciderDemande, feuillesExport, joueursTries, nomComplet, nomFichier,
  telechargerCsv, telechargerExcel, type Feuille, type Inscription,
} from '../../lib/inscriptions'
import { LIBELLE_CATEGORIE } from '../../lib/types'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/Auth'
import { ecrireVu, lireVu, useVu } from '../../lib/nouveautes'

// ---------------------------------------------------------------------
// Liste des événements
// ---------------------------------------------------------------------
export function AdminInscriptions() {
  const { evenements } = useEvenements()
  const types = useTypesEvenements()
  const [compteurs, setCompteurs] = useState<Record<string, number>>({})
  const [aConfirmer, setAConfirmer] = useState<Record<string, number>>({})
  const [nouveaux, setNouveaux] = useState<Record<string, number>>({})
  const { profil } = useAuth()
  const depuis = useVu('admin_inscriptions')
  const [periode, setPeriode] = useState<'avenir' | 'passes'>('avenir')

  useEffect(() => {
    // Nombre d'inscriptions par événement (l'admin peut tout lire).
    // Point rouge : inscriptions arrivées depuis la dernière ouverture de cet événement.
    supabase.from('registrations').select('event_id, created_at, cree_par, statut').then(({ data }) => {
      const c: Record<string, number> = {}
      const n: Record<string, number> = {}
      const a: Record<string, number> = {}
      for (const r of data ?? []) {
        c[r.event_id] = (c[r.event_id] ?? 0) + 1
        if (r.statut === 'attente') a[r.event_id] = (a[r.event_id] ?? 0) + 1
        if (r.cree_par !== profil?.id && r.created_at > lireVu(`insc:${r.event_id}`, depuis ?? undefined)) n[r.event_id] = (n[r.event_id] ?? 0) + 1
      }
      setCompteurs(c)
      setNouveaux(n)
      setAConfirmer(a)
    })
  }, [profil?.id, depuis])

  if (!evenements || !types) return <Chargement />
  const inscriptionsDans = (e: Evenement) => avecInscription(e, types.find((t) => t.code === e.type_code))
  const liste = trierParDate(evenements.filter(inscriptionsDans).filter((e) => (periode === 'passes') === estPasse(e)))
  if (periode === 'passes') liste.reverse()

  return (
    <div className="flex flex-col gap-4">
      <Titre>Inscriptions</Titre>
      <ChoixBoutons libelle="Période" valeur={periode}
        options={[{ valeur: 'avenir', libelle: 'À venir' }, { valeur: 'passes', libelle: 'Passés' }]} onChange={setPeriode} />
      {liste.length === 0 && <Message type="info">Aucun événement avec inscription.</Message>}
      <ul className="grid md:grid-cols-2 gap-3">
        {liste.map((e) => (
          <li key={e.id}>
            <Link to={`/admin/inscriptions/${e.id}`} className={`relative block bg-white shadow-sm rounded-2xl p-4 ${nouveaux[e.id] ? 'ring-2 ring-erreur' : 'ring-1 ring-mauve/10 hover:ring-mauve/30'}`}>
              {!!nouveaux[e.id] && (
                <span className="absolute top-3 right-3 rounded-full bg-erreur text-white text-xs font-bold px-2 py-0.5">
                  {nouveaux[e.id]} nouvelle{nouveaux[e.id] > 1 ? 's' : ''}
                </span>
              )}
              <p className="font-bold text-mauve first-letter:uppercase">{dateLongue(e.date_debut)}</p>
              <p className="text-lg font-extrabold">{e.titre}</p>
              <p className="text-gray-700">{types.find((t) => t.code === e.type_code)?.libelle}</p>
              <p className="font-semibold mt-1">
                {compteurs[e.id] ?? 0} inscription(s)
                {!!aConfirmer[e.id] && <span className="ml-2 rounded-full bg-amber-100 text-amber-900 text-xs font-bold px-2 py-0.5">{aConfirmer[e.id]} à confirmer</span>}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------
// Inscrits d'un événement
// ---------------------------------------------------------------------
export function AdminInscriptionsEvenement() {
  const { id } = useParams()
  const message = (useLocation().state as { message?: string } | null)?.message
  const { evenements } = useEvenements()
  const types = useTypesEvenements()
  const [inscriptions, setInscriptions] = useState<Inscription[] | null>(null)
  const [onglet, setOnglet] = useState<'joueurs' | 'repas'>('joueurs')
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  // Ouvert : ses nouvelles inscriptions sont vues (le point rouge de la liste disparaît).
  useEffect(() => { if (id) ecrireVu(`insc:${id}`); return () => { if (id) ecrireVu(`insc:${id}`) } }, [id])

  const charger = useCallback(() => {
    supabase.from('registrations').select(COLONNES_INSCRIPTION).eq('event_id', id!).order('created_at')
      .then(({ data, error }) => {
        if (error) setErreur('Impossible de charger les inscriptions.')
        else setInscriptions(data as Inscription[])
      })
  }, [id])
  useEffect(charger, [charger])

  const e = evenements?.find((x) => x.id === id)
  const type = types?.find((t) => t.code === e?.type_code)
  if (!evenements || !types || (!inscriptions && !erreur)) return <Chargement />
  if (!e || !type) return <Message type="erreur">Cet événement n'existe plus.</Message>

  const liste = inscriptions ?? []
  const formules = formulesDe(type, types)
  const officiel = inscriptionOfficielle(e)
  const feuilles = feuillesExport(type, liste, formules, officiel)
  const libelleFormule = (code: string | null) => formules.find((f) => f.code === code)?.libelle
  const societaires = type.format === 'societaire'
  const nbJoueurs = societaires ? liste.filter((i) => i.joue).length : liste.reduce((s, i) => s + i.registration_players.length, 0)
  const totalRepas = liste.reduce((s, i) => s + i.nb_repas, 0)

  const desinscrire = async (inscriptionId: string) => {
    setErreur(null)
    try {
      await annulerInscription(inscriptionId)
      setASupprimer(null)
      charger()
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  // Boutons d'action d'une inscription
  const actions = (i: Inscription) => (
    <div className="flex flex-wrap gap-2 pas-imprimer">
      <BoutonLien to={`/admin/inscriptions/${e.id}/${i.id}`} variante="secondaire">Modifier</BoutonLien>
      {aSupprimer === i.id ? (
        <>
          <Bouton variante="danger" onClick={() => desinscrire(i.id)}>Confirmer la désinscription</Bouton>
          <Bouton variante="secondaire" onClick={() => setASupprimer(null)}>Annuler</Bouton>
        </>
      ) : (
        <Bouton variante="danger" onClick={() => setASupprimer(i.id)}>Désinscrire</Bouton>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <Link to="/admin/inscriptions" className="self-start min-h-11 flex items-center text-mauve font-semibold underline pas-imprimer">← Toutes les inscriptions</Link>
      <div>
        <Titre>Inscrits : {e.titre}</Titre>
        <p className="first-letter:uppercase text-gray-700 -mt-3">{dateLongue(e.date_debut)}{type.libelle !== e.titre && ` · ${type.libelle}`}</p>
      </div>
      {message && <Message type="succes">{message}</Message>}
      {erreur && <Message type="erreur">{erreur}</Message>}

      <Carte className="flex flex-wrap gap-x-6 gap-y-1 text-base">
        {officiel ? (
          <>
            <p><strong>{liste.filter((i) => i.statut === 'confirmee').length}</strong> confirmée(s)</p>
            <p><strong>{liste.filter((i) => i.statut === 'attente').length}</strong> à confirmer</p>
            {e.repas_midi && <p><strong>{totalRepas}</strong> repas</p>}
            {(e.complet || e.plein) && <p className="font-bold text-erreur">Complet</p>}
          </>
        ) : societaires ? (
          <>
            <p><strong>{nbJoueurs}</strong> joueur(s)</p>
            <p><strong>{totalRepas}</strong> repas au total</p>
          </>
        ) : (
          <>
            <p><strong>{liste.length}</strong> {type.joueurs_max === 1 ? 'joueur(s)' : 'équipe(s)'}</p>
            {type.joueurs_max !== 1 && <p><strong>{nbJoueurs}</strong> joueurs</p>}
            {(e.repas_midi || totalRepas > 0) && <p><strong>{totalRepas}</strong> repas du midi</p>}
            {formules.map((f) => (
              <p key={f.code}>{f.libelle} : <strong>{liste.filter((i) => i.type_code === f.code).length}</strong></p>
            ))}
          </>
        )}
      </Carte>

      <div className="flex flex-wrap gap-2 pas-imprimer">
        <BoutonLien to={officiel ? `/evenement/${e.id}/demande` : `/admin/inscriptions/${e.id}/ajouter`}>+ Inscrire quelqu'un</BoutonLien>
        <Bouton variante="secondaire" onClick={() => telechargerExcel(feuilles, nomFichier(e))}>Télécharger (Excel)</Bouton>
        {feuilles.map((f) => (
          <Bouton key={f.nom} variante="secondaire" onClick={() => telechargerCsv(f, nomFichier(e, f.nom))}>
            {feuilles.length > 1 ? `CSV « ${f.nom} »` : 'Télécharger (CSV)'}
          </Bouton>
        ))}
        <Bouton variante="secondaire" onClick={() => window.print()}>Imprimer</Bouton>
      </div>

      {liste.length === 0 && <Message type="info">Personne n'est encore inscrit.</Message>}

      {/* ---------- Affichage à l'écran ---------- */}
      <div className="print:hidden flex flex-col gap-3">
        {societaires && liste.length > 0 && (
          <ChoixBoutons libelle="Liste" valeur={onglet}
            options={[{ valeur: 'joueurs', libelle: `Joueurs (${nbJoueurs})` }, { valeur: 'repas', libelle: `Repas (${totalRepas})` }]}
            onChange={setOnglet} />
        )}

        {officiel && liste.map((i, n) => <CarteDemande key={i.id} inscription={i} numero={n + 1} apres={charger} formation={e.formation} />)}

        {!officiel && !societaires && liste.map((i, n) => (
          <Carte key={i.id} className="flex flex-col gap-2">
            <p className="font-bold text-mauve">
              {type.joueurs_max === 1 ? `Joueur ${n + 1}` : `Équipe ${n + 1}`}
              {libelleFormule(i.type_code) && (
                <span className="ml-2 inline-flex rounded-full bg-mauve text-white text-sm px-2.5 py-0.5 align-middle">{libelleFormule(i.type_code)}</span>
              )}
            </p>
            <ul className="flex flex-col gap-1">
              {joueursTries(i).map((j) => (
                <li key={j.id}>
                  <span className="font-semibold">{nomComplet(j)}</span>
                  {j.capitaine && i.registration_players.length > 1 && (
                    <span className="ml-1.5 inline-flex rounded-full bg-mauve-clair text-mauve-fonce text-xs font-bold px-2 py-0.5 align-middle">Capitaine</span>
                  )}
                  <span className="text-gray-700">
                    {j.categorie && ` · ${LIBELLE_CATEGORIE[j.categorie]}`}
                    {j.veteran && ' · vétéran'}
                    {j.n_licence && ` · licence ${j.n_licence}`}
                    {!j.profile_id && j.nom !== 'Membre supprimé' && ` · ${j.club || 'autre club'}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-gray-700">
              Inscrit le {dateCourte(i.created_at.slice(0, 10))}{i.nb_repas > 0 && ` · ${i.nb_repas} repas du midi`}
            </p>
            {actions(i)}
          </Carte>
        ))}

        {societaires && liste
          .filter((i) => (onglet === 'joueurs' ? i.joue : i.nb_repas > 0))
          .map((i) => {
            const j = joueursTries(i)[0]
            return (
              <Carte key={i.id} className="flex flex-col gap-2">
                <p className="font-bold text-base">{j ? nomComplet(j) : '—'}</p>
                <p>{i.joue ? 'Joue' : 'Ne joue pas'} · {i.nb_repas} repas</p>
                {actions(i)}
              </Carte>
            )
          })}
      </div>

      {/* ---------- Version imprimée : les tableaux d'export ---------- */}
      <div className="hidden print:block">
        {feuilles.map((f) => <TableauFeuille key={f.nom} feuille={f} />)}
      </div>
    </div>
  )
}

function TableauFeuille({ feuille }: { feuille: Feuille }) {
  return (
    <section className="mb-6 break-inside-avoid">
      <h2 className="text-lg font-extrabold mb-2">{feuille.nom}</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>{feuille.titres.map((t) => <th key={t} className="border border-gray-500 p-1 text-left">{t}</th>)}</tr>
        </thead>
        <tbody>
          {feuille.lignes.map((l, n) => (
            <tr key={n}>{l.map((v, k) => <td key={k} className="border border-gray-500 p-1">{v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

// Concours officiel : une demande (capitaine), avec son contact et Confirmer / Refuser.
function CarteDemande({ inscription: i, numero, apres, formation }: {
  inscription: Inscription; numero: number; apres: () => void; formation: string | null
}) {
  const [refus, setRefus] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const j = joueursTries(i)[0]
  const attente = i.statut === 'attente'
  const agir = async (f: () => Promise<void>) => {
    setOccupe(true); setErreur(null)
    try { await f(); apres() } catch (err) { setErreur((err as Error).message) }
    setOccupe(false)
  }
  const libelleFormation = FORMATIONS.find((f) => f.code === formation)?.libelle
  return (
    <Carte className={`flex flex-col gap-2 ${attente ? '!ring-2 !ring-amber-300' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-bold text-mauve">{libelleFormation && libelleFormation !== 'Simple' ? `Équipe ${numero}` : `Joueur ${numero}`}</p>
        <span className={`rounded-full text-xs font-bold px-2.5 py-0.5 ${attente ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-900'}`}>
          {attente ? 'À confirmer' : 'Confirmée'}
        </span>
      </div>
      {j && (
        <p>
          <span className="font-semibold">{nomComplet(j)}</span>
          {libelleFormation && libelleFormation !== 'Simple' && <span className="text-gray-600"> (capitaine)</span>}
          <span className="text-gray-700">
            {' · '}{j.profile_id ? 'LBDSJ (licencié du club)' : j.club || 'autre club'}
            {j.categorie && ` · ${LIBELLE_CATEGORIE[j.categorie]}`}
            {j.n_licence && ` · licence ${j.n_licence}`}
          </span>
        </p>
      )}
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        {i.telephone && <a href={`tel:${i.telephone.replace(/[^0-9+]/g, '')}`} className="font-semibold text-mauve underline">📞 {i.telephone}</a>}
        {i.email && <a href={`mailto:${i.email}`} className="font-semibold text-mauve underline break-all">✉️ {i.email}</a>}
      </p>
      <p className="text-gray-700">Demande du {dateCourte(i.created_at.slice(0, 10))}{i.nb_repas > 0 && ` · ${i.nb_repas} repas`}</p>
      <div className="flex flex-wrap gap-2 pas-imprimer">
        {attente && !refus && <Bouton disabled={occupe} onClick={() => agir(() => deciderDemande(i.id, 'confirmer'))}>✓ Confirmer</Bouton>}
        {!refus && (
          <Bouton variante="danger" disabled={occupe} onClick={() => setRefus(true)}>{attente ? 'Refuser' : 'Désinscrire'}</Bouton>
        )}
        {refus && (
          <>
            <Bouton variante="danger" disabled={occupe}
              onClick={() => agir(() => (attente ? deciderDemande(i.id, 'refuser') : annulerInscription(i.id)))}>
              {attente ? 'Oui, refuser la demande' : 'Oui, désinscrire'}
            </Bouton>
            <Bouton variante="secondaire" onClick={() => setRefus(false)}>Annuler</Bouton>
          </>
        )}
      </div>
      {attente && <p className="text-sm text-gray-600">Confirmer ou refuser prévient la personne par notification (si elle les a activées).</p>}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </Carte>
  )
}
