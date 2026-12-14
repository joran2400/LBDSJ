// Formulaire de création / modification / duplication d'un événement (administrateur).
//   /admin/evenements/nouveau?rubrique=secteurs  => création
//   /admin/evenements/nouveau?copie=ID           => duplication d'un événement existant
//   /admin/evenements/ID                         => modification
// Les droits d'inscription ne se règlent pas ici : ils viennent du TYPE choisi.
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bouton, CaseACocher, Champ, Chargement, ChoixBoutons, Message, Titre, ZoneTexte } from '../../components/ui'
import {
  COLONNES_EVENEMENT, RUBRIQUES, formulesDe, texteDivisions, oublierEvenements, publicDuType, useTypesEvenements, type Evenement, type Rubrique,
} from '../../lib/evenements'
import { supabase } from '../../lib/supabase'
import { OptionsPublication } from '../../components/Notifications'
import { prevenirInscriptions } from '../../lib/notifications'
import { apresPublication } from '../../lib/actualite'

type Saisie = {
  rubrique: Rubrique
  type_code: string
  titre: string
  date_debut: string
  date_fin: string
  heure: string
  lieu: string
  description: string
  inscriptions_ouvertes: boolean
  date_limite: string
  besoin_benevoles: boolean
  repas_midi: boolean
}

function depuisEvenement(e: Evenement): Saisie {
  return {
    rubrique: e.rubrique, type_code: e.type_code, titre: e.titre, date_debut: e.date_debut,
    date_fin: e.date_fin ?? '', heure: e.heure?.slice(0, 5) ?? '', lieu: e.lieu ?? '',
    description: e.description ?? '', inscriptions_ouvertes: e.inscriptions_ouvertes,
    date_limite: e.date_limite ?? '', besoin_benevoles: e.besoin_benevoles, repas_midi: e.repas_midi,
  }
}

export function FormulaireEvenement() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const naviguer = useNavigate()
  const types = useTypesEvenements()
  const copie = params.get('copie')
  const modification = !!id

  const rubriqueDemandee = (RUBRIQUES.find((r) => r.code === params.get('rubrique'))?.code ?? 'secteurs') as Rubrique
  const [s, setS] = useState<Saisie>({
    rubrique: rubriqueDemandee, type_code: '', titre: '', date_debut: '', date_fin: '', heure: '', lieu: '',
    description: '', inscriptions_ouvertes: false, date_limite: '', besoin_benevoles: false, repas_midi: false,
  })
  // Inscriptions ouvertes à l'ouverture du formulaire (pour prévenir quand l'admin les ouvre / ferme).
  const [ouvertesAuDepart, setOuvertesAuDepart] = useState<boolean | null>(null)
  const [prevenirInscr, setPrevenirInscr] = useState(true)
  const [chargement, setChargement] = useState(modification || !!copie)
  const [introuvable, setIntrouvable] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [publication, setPublication] = useState({ prevenir: true, aLaUne: false })

  // Chargement de l'événement à modifier ou à dupliquer.
  useEffect(() => {
    const source = id ?? copie
    if (!source) return
    supabase.from('events').select(COLONNES_EVENEMENT).eq('id', source).maybeSingle().then(({ data }) => {
      if (data) {
        setS(depuisEvenement(data as Evenement))
        if (id) setOuvertesAuDepart((data as Evenement).inscriptions_ouvertes)
      }
      else setIntrouvable(true)
      setChargement(false)
    })
  }, [id, copie])

  // Types proposés à l'admin (les formules des fédéraux — Simple F3… — ne le sont pas :
  // c'est le licencié qui choisit sa catégorie en s'inscrivant).
  const typesDeLaRubrique = (types ?? []).filter((t) => t.rubrique === s.rubrique && (t.choix_admin || t.code === s.type_code))
  const type = types?.find((t) => t.code === s.type_code)

  // Si la rubrique n'a qu'un seul type, il est choisi automatiquement.
  useEffect(() => {
    if (!types || type?.rubrique === s.rubrique) return
    const liste = types.filter((t) => t.rubrique === s.rubrique && t.choix_admin)
    setS((avant) => ({ ...avant, type_code: liste.length === 1 ? liste[0].code : '' }))
  }, [types, s.rubrique, type?.rubrique])

  const maj = (champs: Partial<Saisie>) => setS((avant) => ({ ...avant, ...champs }))

  // Choix d'un type : le titre est prérempli avec le nom du type s'il est vide (ou était le nom de l'ancien type).
  const choisirType = (code: string) => {
    const nouveau = types?.find((t) => t.code === code)
    const titreAuto = !s.titre || s.titre === type?.libelle
    maj({ type_code: code, titre: titreAuto && nouveau ? nouveau.libelle : s.titre })
  }

  const enregistrer = async (ev: FormEvent) => {
    ev.preventDefault()
    setErreur(null)
    if (!s.type_code) { setErreur('Choisissez le type d\'événement.'); return }
    if (!s.titre.trim()) { setErreur('Le titre est obligatoire.'); return }
    if (!s.date_debut) { setErreur('La date de début est obligatoire.'); return }
    if (s.date_fin && s.date_fin < s.date_debut) { setErreur('La date de fin doit être après la date de début.'); return }
    if (s.date_limite && s.date_limite > (s.date_fin || s.date_debut)) {
      setErreur('La date limite d\'inscription doit être avant la fin de l\'événement.'); return
    }

    const sansInscription = type?.format === 'aucune'
    const changementInscr = modification && ouvertesAuDepart !== null && !sansInscription && s.inscriptions_ouvertes !== ouvertesAuDepart
    const donnees = {
      type_code: s.type_code,
      rubrique: s.rubrique,
      titre: s.titre.trim(),
      date_debut: s.date_debut,
      date_fin: s.date_fin || null,
      heure: s.heure || null,
      lieu: s.lieu.trim() || null,
      description: s.description.trim() || null,
      inscriptions_ouvertes: sansInscription ? false : s.inscriptions_ouvertes,
      date_limite: sansInscription ? null : s.date_limite || null,
      besoin_benevoles: s.besoin_benevoles,
      repas_midi: !sansInscription && s.rubrique === 'secteurs' && s.repas_midi,
    }

    setEnvoi(true)
    const requete = modification
      ? supabase.from('events').update(donnees).eq('id', id!).select('id').single()
      : supabase.from('events').insert(donnees).select('id').single()
    const { data, error } = await requete
    if (error || !data) { setEnvoi(false); setErreur('L\'enregistrement a échoué. Vérifiez votre connexion et réessayez.'); return }
    // Création (ou duplication) : notification et / ou mise à la une, au choix de l'admin.
    let avertissement = modification ? null : await apresPublication('evenement', data.id, publication)
    // Inscriptions ouvertes / fermées par l'admin : notification « Inscriptions ouvertes : … ».
    if (changementInscr && prevenirInscr) {
      try { await prevenirInscriptions(data.id) } catch { avertissement = "Enregistré, mais la notification n'a pas fonctionné." }
    }
    setEnvoi(false)
    oublierEvenements()
    naviguer(`/evenement/${data.id}`, { replace: true, state: avertissement ? { avertissement } : undefined })
  }

  if (chargement || !types) return <Chargement />
  if (introuvable) return <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>{modification ? 'Modifier l\'événement' : copie ? 'Dupliquer l\'événement' : 'Nouvel événement'}</Titre>
      {copie && <Message type="info">Copie d'un événement existant : pensez à changer la date.</Message>}

      <form onSubmit={enregistrer} className="flex flex-col gap-5" noValidate>
        <ChoixBoutons libelle="Rubrique du calendrier" valeur={s.rubrique}
          options={RUBRIQUES.map((r) => ({ valeur: r.code, libelle: r.libelle }))}
          onChange={(rubrique) => maj({ rubrique })} />

        {typesDeLaRubrique.length > 1 && (
          <ChoixBoutons libelle="Type" valeur={s.type_code}
            options={typesDeLaRubrique.map((t) => ({ valeur: t.code, libelle: t.libelle }))}
            onChange={choisirType} />
        )}
        {type && (
          <Message type="info">
            {type.libelle} : {publicDuType(type)}
            {types && type.formules.length > 0 && (
              <> Les licenciés choisiront leur catégorie en s'inscrivant : {formulesDe(type, types).map((f) => f.libelle).join(' ou ')}.</>
            )}
            {texteDivisions(type) && <> Divisions : {texteDivisions(type)}.</>}
          </Message>
        )}

        <Champ libelle="Titre" required value={s.titre} onChange={(e) => maj({ titre: e.target.value })} />
        <div className="grid sm:grid-cols-2 gap-4">
          <Champ libelle="Date de début" type="date" required value={s.date_debut} onChange={(e) => maj({ date_debut: e.target.value })} />
          <Champ libelle="Date de fin (facultative)" type="date" value={s.date_fin} min={s.date_debut || undefined}
            onChange={(e) => maj({ date_fin: e.target.value })} />
          <Champ libelle="Heure" type="time" value={s.heure} onChange={(e) => maj({ heure: e.target.value })} />
          <Champ libelle="Lieu" value={s.lieu} onChange={(e) => maj({ lieu: e.target.value })} />
        </div>
        <ZoneTexte libelle="Description" rows={5} value={s.description} onChange={(e) => maj({ description: e.target.value })} />

        {type && type.format !== 'aucune' && (
          <fieldset className="flex flex-col gap-3 bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-4">
            <legend className="font-bold text-mauve px-1">Inscriptions</legend>
            <CaseACocher libelle="Inscriptions ouvertes" coche={s.inscriptions_ouvertes}
              onChange={(v) => maj({ inscriptions_ouvertes: v })}
              aide="Décochez pour fermer les inscriptions à la main." />
            <Champ libelle="Date limite d'inscription (facultative)" type="date" value={s.date_limite}
              max={s.date_fin || s.date_debut || undefined}
              aide="Après cette date, les inscriptions se ferment toutes seules."
              onChange={(e) => maj({ date_limite: e.target.value })} />
            {modification && ouvertesAuDepart !== null && s.inscriptions_ouvertes !== ouvertesAuDepart && (
              <CaseACocher libelle={`🔔 Prévenir : « Inscriptions ${s.inscriptions_ouvertes ? 'ouvertes' : 'fermées'} »`}
                coche={prevenirInscr} onChange={setPrevenirInscr}
                aide="Notification envoyée aux membres qui peuvent s'inscrire à ce concours." />
            )}
            {s.rubrique === 'secteurs' && type.format === 'equipe' && (
              <CaseACocher libelle="Demander le nombre de repas du midi" coche={s.repas_midi}
                onChange={(v) => maj({ repas_midi: v })}
                aide="Chaque équipe indique son nombre de repas (remboursé seulement si le joueur a joué le matin)." />
            )}
          </fieldset>
        )}

        <CaseACocher libelle="Besoin de bénévoles" coche={s.besoin_benevoles}
          onChange={(v) => maj({ besoin_benevoles: v })}
          aide="L'événement apparaîtra dans le Coin des bénévoles." />

        {!modification && (
          <OptionsPublication prevenir={publication.prevenir} aLaUne={publication.aLaUne} changer={setPublication} />
        )}
        {erreur && <Message type="erreur">{erreur}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi}>
          {envoi ? 'Enregistrement…' : modification ? 'Enregistrer les modifications' : 'Créer l\'événement'}
        </Bouton>
      </form>
    </div>
  )
}
