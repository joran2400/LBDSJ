// Demande d'inscription à un concours officiel :  /evenement/:id/demande
//  - licencié connecté : ses informations viennent de sa fiche (capitaine), il indique les repas ;
//  - visiteur (concours ouvert à tous) : nom, prénom, club, division, téléphone, e-mail et
//    n° de licence facultatifs, repas ;
//  - administrateur : inscrit quelqu'un directement (inscription confirmée).
// La demande est confirmée ensuite par l'administrateur (par téléphone ou e-mail).
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { Bouton, BoutonLien, CaseACocher, Carte, Champ, Chargement, ChoixBoutons, Message, Titre } from '../components/ui'
import { dateLongue } from '../lib/dates'
import { DIVISIONS_OFFICIEL, FORMATIONS, inscriptionOfficielle, oublierEvenements, useEvenements } from '../lib/evenements'
import { CLE_DEMANDE } from '../lib/inscriptions'
import { creerAbonnement, notificationsPossibles } from '../lib/notifications'

type Saisie = {
  nom: string; prenom: string; club: string; division: string; telephone: string; email: string; n_licence: string; nb_repas: string
}

export function DemandeOfficiel() {
  const { id } = useParams()
  const naviguer = useNavigate()
  const { role, profil } = useAuth()
  const { evenements, erreur: erreurEv } = useEvenements()
  const admin = role === 'admin'
  const licencie = role === 'licencie'
  const [d, setD] = useState<Saisie>({
    nom: '', prenom: '', club: '', division: '', telephone: licencie ? profil?.telephone ?? '' : '', email: '', n_licence: '', nb_repas: '',
  })
  const [piege, setPiege] = useState('')
  const [prevenir, setPrevenir] = useState(() => notificationsPossibles())
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoyee, setEnvoyee] = useState(false)

  if (erreurEv) return <Message type="erreur">{erreurEv}</Message>
  if (!evenements) return <Chargement />
  const e = evenements.find((x) => x.id === id)
  if (!e || !inscriptionOfficielle(e)) return <Message type="erreur">Pas d'inscription dans l'application pour cet événement.</Message>
  if (role === 'societaire') return <Navigate to={`/evenement/${e.id}`} replace />
  if (role === 'invite' && e.inscription_officiel !== 'tous') return <Navigate to="/connexion" replace />

  const formation = FORMATIONS.find((f) => f.code === e.formation)?.libelle
  const maj = (champs: Partial<Saisie>) => setD((avant) => ({ ...avant, ...champs }))
  const maDivisionOk = !!profil?.categorie && (DIVISIONS_OFFICIEL as readonly string[]).includes(profil.categorie)

  const envoyer = async (ev: FormEvent) => {
    ev.preventDefault()
    setErreur(null)
    const repas = d.nb_repas.trim() === '' ? 0 : Number(d.nb_repas)
    if (e.repas_midi && (d.nb_repas.trim() === '' || !Number.isInteger(repas) || repas < 0 || repas > 50)) {
      setErreur('Indiquez le nombre de repas souhaités (0 si aucun).'); return
    }
    if (!licencie) {
      if (!d.nom.trim() || !d.prenom.trim()) { setErreur('Indiquez le nom et le prénom du capitaine.'); return }
      if (!d.club.trim()) { setErreur('Indiquez le club.'); return }
      if (!d.division) { setErreur('Choisissez la division.'); return }
    }
    if (d.telephone.replace(/[^0-9]/g, '').length < 10) { setErreur('Indiquez un numéro de téléphone (10 chiffres).'); return }
    if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) { setErreur("L'adresse e-mail n'est pas valide."); return }

    setEnvoi(true)
    // Visiteur : être prévenu sur ce téléphone (confirmation, tirage, menu, affiche).
    let abonnement: PushSubscriptionJSON | undefined
    if (role === 'invite' && prevenir && notificationsPossibles()) {
      try { abonnement = (await creerAbonnement({ attente: 12_000 })).toJSON() } catch { /* la demande part quand même */ }
    }
    try {
      await envoyerFormulairePublic('inscription_officiel', { ...d, nb_repas: String(repas), event_id: e.id }, piege, abonnement)
    } catch (err) {
      setEnvoi(false)
      setErreur((err as Error).message)
      return
    }
    setEnvoi(false)
    oublierEvenements()
    if (admin) {
      naviguer(`/admin/inscriptions/${e.id}`, { replace: true, state: { message: `${d.prenom} ${d.nom} est inscrit(e) (inscription confirmée).` } })
      return
    }
    if (role === 'invite') localStorage.setItem(CLE_DEMANDE(e.id), '1')
    setEnvoyee(true)
    window.scrollTo(0, 0)
  }

  if (envoyee) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl">
        <Titre>Demande envoyée</Titre>
        <Message type="succes">
          Votre demande d'inscription au concours « {e.titre} » a bien été envoyée. Elle n'est pas encore définitive :
          le club vous recontactera par téléphone{d.email.trim() || licencie ? ' ou par e-mail' : ''} pour la confirmer.
        </Message>
        <BoutonLien to={`/evenement/${e.id}`} variante="secondaire">Retour au concours</BoutonLien>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div>
        <Titre>{admin ? 'Inscrire une équipe' : 'Demande d\'inscription'}</Titre>
        <p className="text-gray-700 -mt-3">
          <span className="font-semibold">{e.titre}</span> · <span className="first-letter:uppercase inline-block">{dateLongue(e.date_debut)}</span>
          {formation && <> · {formation}</>}
        </p>
      </div>
      {!e.inscriptions_possibles && !admin && <Message type="erreur">{e.complet ? 'Ce concours est complet.' : 'Les inscriptions sont fermées.'}</Message>}
      {admin && <Message type="info">L'inscription que vous enregistrez ici est directement confirmée.</Message>}
      {!admin && (
        <Message type="info">
          {e.formation && e.formation !== 'simple' ? 'Seules les informations du capitaine sont demandées. ' : ''}
          Après l'envoi, le club vous recontactera par téléphone ou par e-mail pour confirmer l'inscription.
        </Message>
      )}

      <form onSubmit={envoyer} className="flex flex-col gap-4" noValidate>
        <ChampPiege valeur={piege} onChange={setPiege} />
        {licencie && profil ? (
          <Carte className="flex flex-col gap-1">
            <p className="text-xs font-bold uppercase tracking-wider text-mauve">{e.formation && e.formation !== 'simple' ? 'Capitaine' : 'Joueur'}</p>
            <p className="text-lg font-extrabold">{profil.prenom} {profil.nom}</p>
            <p className="text-gray-700">
              Division : <strong>{profil.categorie ?? 'non renseignée'}</strong>
              {profil.n_licence && <> · Licence {profil.n_licence}</>} · La Boule du St Joseph
            </p>
            {!maDivisionOk && (
              <Message type="erreur">Ce concours est ouvert aux divisions M3, M4, F3 et F4. Contactez l'administrateur si votre fiche n'est pas à jour.</Message>
            )}
          </Carte>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 gap-4">
              <Champ libelle={e.formation && e.formation !== 'simple' ? 'Nom du capitaine' : 'Nom'} required autoComplete="family-name"
                value={d.nom} onChange={(x) => maj({ nom: x.target.value })} />
              <Champ libelle="Prénom" required autoComplete="given-name" value={d.prenom} onChange={(x) => maj({ prenom: x.target.value })} />
            </div>
            <Champ libelle="Club" required value={d.club} onChange={(x) => maj({ club: x.target.value })} />
            <ChoixBoutons libelle="Division *" valeur={d.division}
              options={DIVISIONS_OFFICIEL.map((c) => ({ valeur: c as string, libelle: c as string }))}
              onChange={(division) => maj({ division })} />
          </>
        )}
        <Champ libelle="Téléphone" type="tel" required autoComplete="tel" inputMode="tel" value={d.telephone}
          onChange={(x) => maj({ telephone: x.target.value })}
          aide={licencie ? 'Pour vous recontacter (repris de votre fiche, modifiable).' : 'Pour vous recontacter et confirmer l\'inscription.'} />
        {!licencie && (
          <>
            <Champ libelle="E-mail (facultatif)" type="email" autoComplete="email" value={d.email} onChange={(x) => maj({ email: x.target.value })} />
            <Champ libelle="N° de licence (facultatif)" value={d.n_licence} onChange={(x) => maj({ n_licence: x.target.value })} />
          </>
        )}
        {e.repas_midi && (
          <Champ libelle="Nombre de repas souhaités" type="number" min={0} max={50} inputMode="numeric" required value={d.nb_repas}
            onChange={(x) => maj({ nb_repas: x.target.value })} aide="Pour toute l'équipe (0 si aucun repas)." />
        )}
        {role === 'invite' && notificationsPossibles() && (
          <CaseACocher libelle="🔔 Être prévenu sur ce téléphone" coche={prevenir} onChange={setPrevenir}
            aide="Confirmation de l'inscription, tirage, menu du repas et affiche." />
        )}
        {erreur && <Message type="erreur">{erreur}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi || (!admin && !e.inscriptions_possibles) || (licencie && !maDivisionOk)}>
          {envoi ? 'Envoi…' : admin ? 'Inscrire' : 'Envoyer ma demande d\'inscription'}
        </Bouton>
        <Link to={`/evenement/${e.id}`} className="self-center min-h-11 flex items-center text-mauve font-semibold underline">Annuler</Link>
      </form>
    </div>
  )
}
