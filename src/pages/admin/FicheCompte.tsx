// Création ou modification d'un membre (administrateur).
// Adresse /admin/comptes/nouveau  => création
// Adresse /admin/comptes/:id      => modification + actions (mot de passe, désactiver, supprimer)
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/Auth'
import { appelerFonction, supabase } from '../../lib/supabase'
import { genererMotDePasse, verifierMembre, type MembreSaisi } from '../../lib/membres'
import { CATEGORIES, LIBELLE_CATEGORIE, type Categorie, type Profil, type Role } from '../../lib/types'
import { Bouton, CaseACocher, Carte, Champ, Chargement, ChoixBoutons, Liste, Message, Titre } from '../../components/ui'

const VIDE: MembreSaisi = {
  nom: '', prenom: '', email: '', telephone: '', role: 'societaire',
  n_licence: '', categorie: '', veteran: false, peut_se_connecter: true, mot_de_passe: '',
}

export function FicheCompte() {
  const { id } = useParams()
  const creation = !id
  const naviguer = useNavigate()
  // Message transmis après une création (ex. le mot de passe provisoire à communiquer).
  const messageCreation = useLocation().state as string | undefined
  const { profil: moi, rechargerProfil } = useAuth()

  const [fiche, setFiche] = useState<Profil | null>(null)
  const [m, setM] = useState<MembreSaisi>({ ...VIDE, mot_de_passe: genererMotDePasse() })
  const [chargement, setChargement] = useState(!creation)
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [nouveauMdp, setNouveauMdp] = useState('')
  const [confirmerSuppression, setConfirmerSuppression] = useState(false)

  const estMoi = !!fiche && fiche.id === moi?.id

  // Chargement de la fiche à modifier.
  useEffect(() => {
    if (creation) return
    supabase.from('profiles').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (data) {
        const p = data as Profil
        setFiche(p)
        setM({
          nom: p.nom, prenom: p.prenom, email: p.email ?? '', telephone: p.telephone ?? '',
          role: p.role, n_licence: p.n_licence ?? '', categorie: p.categorie === 'Veteran' ? '' : p.categorie ?? '', veteran: p.veteran,
          peut_se_connecter: p.peut_se_connecter, mot_de_passe: '',
        })
      }
      setChargement(false)
    })
  }, [creation, id])

  const maj = (champs: Partial<MembreSaisi>) => setM((avant) => ({ ...avant, ...champs }))

  // Faut-il un mot de passe provisoire ? (création avec accès, ou fiche sans connexion à qui on donne un accès)
  const besoinMdp = m.peut_se_connecter && (creation || !fiche?.auth_user_id)

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null); setSucces(null)
    const probleme = verifierMembre(m, besoinMdp)
    if (probleme) { setErreur(probleme); return }
    setEnvoi(true)
    try {
      const membre = { ...m, id: fiche?.id, categorie: m.categorie || null, mot_de_passe: besoinMdp ? m.mot_de_passe : undefined }
      let resultat = await appelerFonction<Profil>('admin-comptes', { action: creation ? 'creer' : 'modifier', membre })
      // Case Vétéran : enregistrée aussi directement (l'admin a le droit de modifier les fiches),
      // pour qu'elle soit prise en compte quelle que soit la version de la fonction en ligne.
      const veteran = m.role !== 'societaire' && m.veteran
      if (resultat.veteran !== veteran) {
        const { data, error } = await supabase.from('profiles').update({ veteran }).eq('id', resultat.id).select().single()
        if (error || !data) throw new Error('La case Vétéran n’a pas pu être enregistrée. Réessayez.')
        resultat = data as Profil
      }
      if (estMoi) await rechargerProfil()
      if (creation) {
        naviguer(`/admin/comptes/${resultat.id}`, {
          replace: true,
          state: m.peut_se_connecter
            ? `Membre créé. Communiquez-lui son e-mail (${m.email}) et son mot de passe provisoire : ${m.mot_de_passe}`
            : 'Fiche créée (sans connexion).',
        })
      } else {
        setFiche(resultat)
        setSucces('Modifications enregistrées.' + (besoinMdp ? ` Mot de passe provisoire : ${m.mot_de_passe}` : ''))
      }
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  // Actions sur un compte existant.
  const action = async (corps: Record<string, unknown>, messageOk: string, apres?: () => void) => {
    setErreur(null); setSucces(null); setEnvoi(true)
    try {
      const r = await appelerFonction<Profil>('admin-comptes', corps)
      if (r && 'actif' in r) setFiche(r)
      setSucces(messageOk)
      apres?.()
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  if (chargement) return <Chargement />
  if (!creation && !fiche) return <Message type="erreur">Ce membre n'existe pas (ou plus).</Message>

  const roles: { valeur: Role; libelle: string }[] = estMoi
    ? [{ valeur: 'admin', libelle: 'Administrateur' }]
    : [{ valeur: 'societaire', libelle: 'Sociétaire' }, { valeur: 'licencie', libelle: 'Licencié' }]

  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <Titre>{creation ? 'Nouveau membre' : `${fiche!.prenom} ${fiche!.nom}`}</Titre>
      {messageCreation && !succes && <Message type="succes">{messageCreation}</Message>}

      <form onSubmit={enregistrer} className="flex flex-col gap-4" noValidate>
        <Champ libelle="Prénom" required value={m.prenom} onChange={(e) => maj({ prenom: e.target.value })} />
        <Champ libelle="Nom" required value={m.nom} onChange={(e) => maj({ nom: e.target.value })} />
        <ChoixBoutons libelle="Statut" valeur={m.role} options={roles} onChange={(role) => maj({ role })} />

        {m.role !== 'societaire' && (
          <>
            <Champ libelle="N° de licence" required={m.role === 'licencie'} value={m.n_licence}
              onChange={(e) => maj({ n_licence: e.target.value })} />
            <Liste libelle="Catégorie" required={m.role === 'licencie'} value={m.categorie}
              onChange={(e) => maj({ categorie: e.target.value as Categorie | '' })}>
              <option value="">— Choisir —</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{LIBELLE_CATEGORIE[c]}</option>)}
            </Liste>
            {fiche?.categorie === 'Veteran' && (
              <Message type="info">Ancienne catégorie « Vétéran » : la case Vétéran est cochée, choisissez maintenant sa division (M3, M4…).</Message>
            )}
            <CaseACocher libelle="Vétéran" coche={m.veteran} onChange={(v) => maj({ veteran: v })}
              aide="Cumulable avec la division : permet de s'inscrire aux concours vétérans." />
          </>
        )}

        <Champ libelle="Téléphone" type="tel" inputMode="tel" value={m.telephone}
          onChange={(e) => maj({ telephone: e.target.value })} />

        {!estMoi && (
          <CaseACocher
            libelle="Peut se connecter à l'application"
            coche={m.peut_se_connecter}
            onChange={(v) => maj({ peut_se_connecter: v })}
            aide={m.peut_se_connecter ? undefined : 'Fiche sans connexion : la personne apparaît dans la liste des membres et peut être mise dans une équipe.'}
          />
        )}
        <Champ libelle="Adresse e-mail" type="email" inputMode="email" required={m.peut_se_connecter}
          value={m.email} onChange={(e) => maj({ email: e.target.value })} />

        {besoinMdp && (
          <div className="flex flex-col gap-2">
            <Champ libelle="Mot de passe provisoire" required value={m.mot_de_passe}
              aide="La personne devra le changer à sa première connexion."
              onChange={(e) => maj({ mot_de_passe: e.target.value })} />
            <Bouton variante="secondaire" className="self-start" onClick={() => maj({ mot_de_passe: genererMotDePasse() })}>
              Générer un autre mot de passe
            </Bouton>
          </div>
        )}

        {erreur && <Message type="erreur">{erreur}</Message>}
        {succes && <Message type="succes">{succes}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi}>
          {envoi ? 'Enregistrement…' : creation ? 'Créer le membre' : 'Enregistrer les modifications'}
        </Bouton>
      </form>

      {/* ---------- Actions sur un compte existant ---------- */}
      {fiche && !estMoi && (
        <div className="flex flex-col gap-4 mt-4">
          {fiche.auth_user_id && (
            <Carte className="flex flex-col gap-3">
              <h2 className="text-lg font-extrabold text-mauve">Nouveau mot de passe provisoire</h2>
              <Champ libelle="Mot de passe" value={nouveauMdp} onChange={(e) => setNouveauMdp(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Bouton variante="secondaire" onClick={() => setNouveauMdp(genererMotDePasse())}>Générer</Bouton>
                <Bouton disabled={envoi || nouveauMdp.length < 8}
                  onClick={() => action({ action: 'mot_de_passe', id: fiche.id, mot_de_passe: nouveauMdp },
                    `Nouveau mot de passe provisoire : ${nouveauMdp} (à changer à la prochaine connexion).`)}>
                  Réinitialiser
                </Bouton>
              </div>
            </Carte>
          )}

          <Carte className="flex flex-col gap-3">
            <h2 className="text-lg font-extrabold text-mauve">{fiche.actif ? 'Désactiver le compte' : 'Compte désactivé'}</h2>
            <p>{fiche.actif
              ? 'La personne ne pourra plus se connecter, mais sa fiche et ses inscriptions sont conservées.'
              : 'La personne ne peut plus se connecter.'}</p>
            <Bouton variante={fiche.actif ? 'danger' : 'principal'} className="self-start" disabled={envoi}
              onClick={() => action({ action: 'activer', id: fiche.id, actif: !fiche.actif },
                fiche.actif ? 'Compte désactivé.' : 'Compte réactivé.')}>
              {fiche.actif ? 'Désactiver' : 'Réactiver'}
            </Bouton>
          </Carte>

          <Carte className="flex flex-col gap-3 border-red-100">
            <h2 className="text-lg font-extrabold text-erreur">Supprimer définitivement</h2>
            {!confirmerSuppression ? (
              <Bouton variante="danger" className="self-start" onClick={() => setConfirmerSuppression(true)}>
                Supprimer ce membre
              </Bouton>
            ) : (
              <>
                <Message type="erreur">
                  Êtes-vous sûr ? Les données personnelles de {fiche.prenom} {fiche.nom} seront effacées et ses
                  inscriptions apparaîtront comme « Membre supprimé ». C'est irréversible.
                </Message>
                <div className="flex flex-wrap gap-2">
                  <Bouton variante="danger" disabled={envoi}
                    onClick={() => action({ action: 'supprimer', id: fiche.id }, 'Membre supprimé.',
                      () => naviguer('/admin/comptes', { replace: true }))}>
                    Oui, supprimer
                  </Bouton>
                  <Bouton variante="secondaire" onClick={() => setConfirmerSuppression(false)}>Annuler</Bouton>
                </div>
              </>
            )}
          </Carte>
        </div>
      )}
    </div>
  )
}
