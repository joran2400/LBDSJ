// Formulaire de création / modification / duplication d'un événement (administrateur).
//   /admin/evenements/nouveau?rubrique=secteurs  => création
//   /admin/evenements/nouveau?copie=ID           => duplication d'un événement existant
//   /admin/evenements/ID                         => modification
// Les droits d'inscription ne se règlent pas ici : ils viennent du TYPE choisi.
// Rubrique « Club » : un titre, une date, des informations facultatives, qui le voit, et la réponse présent / absent.
// Secteurs, fédéraux, championnats de France : programme et tirage (documents).
// Concours officiels : inscription au choix (personne / licenciés / tout le monde), formation,
// repas, « Complet », et documents tirage, menu du repas, affiche.
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bouton, CaseACocher, Champ, Chargement, ChoixBoutons, Compteur, Message, Titre } from '../../components/ui'
import {
  COLONNES_EVENEMENT, FORMATIONS, INSCRIPTIONS_OFFICIEL, RUBRIQUES, VISIBILITES, formulesDe, texteDivisions, oublierEvenements,
  piecesDe, publicDuType, useTypesEvenements, type Evenement, type Formation, type InscriptionOfficiel, type PieceConcours,
  type Rubrique, type Visibilite,
} from '../../lib/evenements'
import { erreurEnregistrement, supabase } from '../../lib/supabase'
import { OptionsPublication } from '../../components/Notifications'
import { ChoixInvites } from '../../components/ChoixInvites'
import { prevenirClub, prevenirInscriptions, prevenirPiece } from '../../lib/notifications'
import { apresPublication } from '../../lib/actualite'
import { LE_PIECE, LIBELLE_PIECE, chargerInvites, effacerPiece, enregistrerInvites, envoyerPiece } from '../../lib/club'
import { ZoneTexteLiens } from '../../components/TexteRiche'
import { TYPES_ACCEPTES } from '../../lib/documents'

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
  repas_midi: boolean
  visibilite: Visibilite
  presence_demandee: boolean
  inscription_officiel: InscriptionOfficiel
  formation: Formation | ''
  complet: boolean
  places_max: number          // 0 = sans limite
  afficher_equipes: boolean
  presence_conjoint: boolean
  presence_accompagnants: boolean
}

// Programme / tirage : fichier choisi (à envoyer), ou fichier existant à retirer.
type Piece = { actuel: string | null; nouveau: File | null; retirer: boolean }
const PIECE_VIDE: Piece = { actuel: null, nouveau: null, retirer: false }

function depuisEvenement(e: Evenement): Saisie {
  return {
    rubrique: e.rubrique, type_code: e.type_code, titre: e.titre, date_debut: e.date_debut,
    date_fin: e.date_fin ?? '', heure: e.heure?.slice(0, 5) ?? '', lieu: e.lieu ?? '',
    description: e.description ?? '', inscriptions_ouvertes: e.inscriptions_ouvertes,
    date_limite: e.date_limite ?? '', repas_midi: e.repas_midi,
    visibilite: e.visibilite ?? 'tous', presence_demandee: e.presence_demandee ?? false,
    inscription_officiel: e.inscription_officiel ?? 'aucune', formation: e.formation ?? '', complet: e.complet ?? false,
    places_max: e.places_max ?? 0, afficher_equipes: e.afficher_equipes ?? false,
    presence_conjoint: e.presence_conjoint ?? false, presence_accompagnants: e.presence_accompagnants ?? false,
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
    description: '', inscriptions_ouvertes: false, date_limite: '', repas_midi: false,
    visibilite: 'tous', presence_demandee: false, inscription_officiel: 'aucune', formation: '', complet: false,
    places_max: 0, afficher_equipes: false, presence_conjoint: false, presence_accompagnants: false,
  })
  const [invites, setInvites] = useState<string[]>([])
  const [pieces, setPieces] = useState<Record<PieceConcours, Piece>>({ programme: PIECE_VIDE, tirage: PIECE_VIDE, menu: PIECE_VIDE, affiche: PIECE_VIDE })
  const [prevenirPieces, setPrevenirPieces] = useState(true)
  // Inscriptions ouvertes à l'ouverture du formulaire (pour prévenir quand l'admin les ouvre / ferme).
  const [ouvertesAuDepart, setOuvertesAuDepart] = useState<boolean | null>(null)
  const [prevenirInscr, setPrevenirInscr] = useState(true)
  // Événement Club modifié : prévenir (au choix de l'admin) les conviés ou seulement les présents.
  const [prevenirModif, setPrevenirModif] = useState(false)
  const [pourModif, setPourModif] = useState<'convies' | 'presents'>('convies')
  const [chargement, setChargement] = useState(modification || !!copie)
  const [introuvable, setIntrouvable] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [publication, setPublication] = useState({ prevenir: true, aLaUne: false })

  // Chargement de l'événement à modifier ou à dupliquer.
  useEffect(() => {
    const source = id ?? copie
    if (!source) return
    supabase.from('events').select(COLONNES_EVENEMENT).eq('id', source).maybeSingle().then(async ({ data }) => {
      if (data) {
        const e = data as Evenement
        setS(depuisEvenement(e))
        if (e.visibilite === 'choix') setInvites(await chargerInvites(e.id))
        if (id) {
          setOuvertesAuDepart(e.inscriptions_ouvertes)
          // Le programme et le tirage ne sont pas recopiés dans une duplication.
          setPieces({
            programme: { ...PIECE_VIDE, actuel: e.programme_chemin },
            tirage: { ...PIECE_VIDE, actuel: e.tirage_chemin },
            menu: { ...PIECE_VIDE, actuel: e.menu_chemin },
            affiche: { ...PIECE_VIDE, actuel: e.affiche_chemin },
          })
        }
      }
      else setIntrouvable(true)
      setChargement(false)
    })
  }, [id, copie])

  // Types proposés à l'admin (les formules des fédéraux — Simple F3… — ne le sont pas :
  // c'est le licencié qui choisit sa catégorie en s'inscrivant).
  const typesDeLaRubrique = (types ?? []).filter((t) => t.rubrique === s.rubrique && (t.choix_admin || t.code === s.type_code))
  const type = types?.find((t) => t.code === s.type_code)
  const club = s.rubrique === 'club'
  const officiel = s.rubrique === 'concours_officiels'
  const officielAvecInscription = officiel && s.inscription_officiel !== 'aucune'
  const listePieces = piecesDe({ rubrique: s.rubrique, repas_midi: officielAvecInscription && s.repas_midi })
  const avecPieces = listePieces.length > 0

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
    if (!s.date_debut) { setErreur(club ? 'La date est obligatoire.' : 'La date de début est obligatoire.'); return }
    if (s.date_fin && s.date_fin < s.date_debut) { setErreur('La date de fin doit être après la date de début.'); return }
    if (s.date_limite && s.date_limite > (s.date_fin || s.date_debut)) {
      setErreur('La date limite d\'inscription doit être avant la fin de l\'événement.'); return
    }
    if (club && s.visibilite === 'choix' && invites.length === 0) { setErreur('Cochez au moins une personne conviée.'); return }
    if (officielAvecInscription && !s.formation) { setErreur('Choisissez la formation : simple, double ou quadrette.'); return }

    const sansInscription = type?.format === 'aucune' && !officielAvecInscription
    const changementInscr = modification && ouvertesAuDepart !== null && !sansInscription && s.inscriptions_ouvertes !== ouvertesAuDepart
    const donnees = club
      ? {
          // Événement Club : un titre, une date et des informations facultatives.
          type_code: s.type_code, rubrique: s.rubrique, titre: s.titre.trim(), date_debut: s.date_debut,
          date_fin: null, heure: null, lieu: null, description: s.description.trim() || null, inscriptions_ouvertes: false, date_limite: null,
          repas_midi: false, visibilite: s.visibilite, presence_demandee: s.presence_demandee,
          presence_conjoint: s.presence_demandee && s.presence_conjoint,
          presence_accompagnants: s.presence_demandee && s.presence_accompagnants,
          inscription_officiel: 'aucune' as InscriptionOfficiel, formation: null, complet: false,
          places_max: null, afficher_equipes: false,
        }
      : {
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
          repas_midi: !sansInscription && (s.rubrique === 'secteurs' || officiel) && s.repas_midi,
          visibilite: 'tous' as Visibilite,
          presence_demandee: false,
          inscription_officiel: officiel ? s.inscription_officiel : 'aucune' as InscriptionOfficiel,
          formation: officielAvecInscription ? s.formation || null : null,
          complet: officielAvecInscription && s.complet,
          places_max: officielAvecInscription && s.places_max > 0 ? s.places_max : null,
          afficher_equipes: officielAvecInscription && s.afficher_equipes,
          presence_conjoint: false,
          presence_accompagnants: false,
        }

    setEnvoi(true)
    const requete = modification
      ? supabase.from('events').update(donnees).eq('id', id!).select('id').single()
      : supabase.from('events').insert(donnees).select('id').single()
    const { data, error } = await requete
    if (error || !data) { setEnvoi(false); setErreur(erreurEnregistrement(error, 'L\'enregistrement a échoué')); return }

    const problemes: string[] = []
    // Personnes conviées (avant la notification, qui leur est envoyée).
    if (club && (s.visibilite === 'choix' || modification)) {
      try { await enregistrerInvites(data.id, s.visibilite === 'choix' ? invites : []) } catch (e) { problemes.push((e as Error).message) }
    }

    // Programme et tirage : envoi des nouveaux fichiers, retrait des anciens.
    const ajoutees: PieceConcours[] = []
    if (avecPieces) {
      const colonnes: Record<string, string | null> = {}
      const aEffacer: (string | null)[] = []
      for (const piece of listePieces) {
        const p = pieces[piece]
        try {
          if (p.nouveau) {
            Object.assign(colonnes, await envoyerPiece(data.id, piece, p.nouveau))
            aEffacer.push(p.actuel)
            ajoutees.push(piece)
          } else if (p.retirer && p.actuel) {
            Object.assign(colonnes, { [`${piece}_chemin`]: null, [`${piece}_type`]: null })
            aEffacer.push(p.actuel)
          }
        } catch (e) { problemes.push((e as Error).message) }
      }
      if (Object.keys(colonnes).length) {
        const { error: e2 } = await supabase.from('events').update(colonnes).eq('id', data.id)
        if (e2) problemes.push('Un document (programme, tirage, menu ou affiche) n\'a pas été enregistré.')
        else for (const c of aEffacer) await effacerPiece(c)
      }
    }

    // Création (ou duplication) : notification et / ou mise à la une, au choix de l'admin.
    if (!modification) {
      const pb = await apresPublication('evenement', data.id, { ...publication, aLaUne: publication.aLaUne && s.visibilite === 'tous' })
      if (pb) problemes.push(pb)
    }
    // Inscriptions ouvertes / fermées par l'admin : notification « Inscriptions ouvertes : … ».
    if (changementInscr && prevenirInscr) {
      try { await prevenirInscriptions(data.id) } catch { problemes.push("la notification n'a pas fonctionné") }
    }
    // Événement Club modifié : notification « Modification : … », si l'admin l'a demandée.
    if (modification && club && prevenirModif) {
      try { await prevenirClub(data.id, 'modification', s.presence_demandee ? pourModif : 'convies') } catch { problemes.push("la notification de modification n'a pas fonctionné") }
    }
    // Programme / tirage ajouté : les inscrits sont prévenus.
    if (prevenirPieces) {
      for (const piece of ajoutees) {
        try { await prevenirPiece(data.id, piece) } catch { problemes.push(`la notification pour ${LE_PIECE[piece]} n'a pas fonctionné`) }
      }
    }
    setEnvoi(false)
    oublierEvenements()
    const avertissement = problemes.length ? `Enregistré, mais : ${problemes.join(' ; ')}` : null
    naviguer(`/evenement/${data.id}`, { replace: true, state: avertissement ? { avertissement } : undefined })
  }

  if (chargement || !types) return <Chargement />
  if (introuvable) return <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>

  const nouvellePiece = listePieces.some((p) => pieces[p].nouveau)

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>{modification ? 'Modifier l\'événement' : copie ? 'Dupliquer l\'événement' : 'Nouvel événement'}</Titre>
      {copie && <Message type="info">Copie d'un événement existant : pensez à changer la date.</Message>}

      <form onSubmit={enregistrer} className="flex flex-col gap-5" noValidate>
        <ChoixBoutons libelle="Rubrique du calendrier" valeur={s.rubrique}
          options={RUBRIQUES.map((r) => ({ valeur: r.code, libelle: r.libelle }))}
          onChange={(rubrique) => maj({ rubrique })} />

        {!club && typesDeLaRubrique.length > 1 && (
          <ChoixBoutons libelle="Type" valeur={s.type_code}
            options={typesDeLaRubrique.map((t) => ({ valeur: t.code, libelle: t.libelle }))}
            onChange={choisirType} />
        )}
        {type && !club && !officiel && (
          <Message type="info">
            {type.libelle} : {publicDuType(type)}
            {types && type.formules.length > 0 && (
              <> Les licenciés choisiront leur catégorie en s'inscrivant : {formulesDe(type, types).map((f) => f.libelle).join(' ou ')}.</>
            )}
            {texteDivisions(type) && <> Divisions : {texteDivisions(type)}.</>}
          </Message>
        )}

        <Champ libelle="Titre" required value={s.titre} onChange={(e) => maj({ titre: e.target.value })}
          placeholder={club ? 'Ex. Assemblée générale, repas du club…' : undefined} />
        {club ? (
          <>
            <Champ libelle="Date" type="date" required value={s.date_debut} onChange={(e) => maj({ date_debut: e.target.value })} />
            <ZoneTexteLiens libelle="Informations (facultatif)" rows={4} value={s.description} onChange={(v) => maj({ description: v })} />
          </>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 gap-4">
              <Champ libelle="Date de début" type="date" required value={s.date_debut} onChange={(e) => maj({ date_debut: e.target.value })} />
              <Champ libelle="Date de fin (facultative)" type="date" value={s.date_fin} min={s.date_debut || undefined}
                onChange={(e) => maj({ date_fin: e.target.value })} />
              <Champ libelle="Heure" type="time" value={s.heure} onChange={(e) => maj({ heure: e.target.value })} />
              <Champ libelle="Lieu" value={s.lieu} onChange={(e) => maj({ lieu: e.target.value })} />
            </div>
            <ZoneTexteLiens libelle="Description" rows={5} value={s.description} onChange={(v) => maj({ description: v })} />
          </>
        )}

        {club && (
          <fieldset className="flex flex-col gap-3 bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-4">
            <legend className="font-bold text-mauve px-1">Qui est convié ?</legend>
            <div className="flex flex-col gap-1" role="radiogroup" aria-label="Visible par">
              {VISIBILITES.map((v) => (
                <label key={v.code} className="flex items-center gap-3 min-h-11 cursor-pointer">
                  <input type="radio" name="visibilite" checked={s.visibilite === v.code} onChange={() => maj({ visibilite: v.code })}
                    className="w-5 h-5 accent-mauve shrink-0" />
                  <span className="font-semibold">{v.libelle}</span>
                </label>
              ))}
            </div>
            <p className="text-sm text-gray-600">
              {s.visibilite === 'tous' ? "L'événement est visible dans le calendrier par tout le monde, même sans compte."
                : "Seules les personnes conviées voient l'événement dans leur calendrier."}
            </p>
            {s.visibilite === 'choix' && <ChoixInvites choisis={invites} changer={setInvites} />}
            <CaseACocher libelle="Demander « présent » ou « absent »" coche={s.presence_demandee}
              onChange={(v) => maj({ presence_demandee: v })}
              aide={s.visibilite === 'tous'
                ? 'Les licenciés et sociétaires connectés répondent (les visiteurs voient l’événement mais ne répondent pas).'
                : 'Les personnes conviées répondent dans l’application ; vous voyez qui vient.'} />
            {s.presence_demandee && (
              <div className="flex flex-col gap-1 ml-8 pl-3 border-l-2 border-mauve/20">
                <p className="text-sm text-gray-600">Pour les personnes présentes, demander aussi :</p>
                <CaseACocher libelle="Avec conjoint ?" coche={s.presence_conjoint}
                  onChange={(v) => maj({ presence_conjoint: v })} aide="La personne répond oui ou non." />
                <CaseACocher libelle="Nombre de personnes" coche={s.presence_accompagnants}
                  onChange={(v) => maj({ presence_accompagnants: v })}
                  aide="La personne indique son nombre d'accompagnants (elle-même non comprise)." />
              </div>
            )}
          </fieldset>
        )}

        {officiel && (
          <fieldset className="flex flex-col gap-3 bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-4">
            <legend className="font-bold text-mauve px-1">Inscription dans l'application</legend>
            <div className="flex flex-col gap-1" role="radiogroup" aria-label="Qui peut s'inscrire ?">
              {INSCRIPTIONS_OFFICIEL.map((o) => (
                <label key={o.code} className="flex items-start gap-3 min-h-11 cursor-pointer py-1">
                  <input type="radio" name="inscription_officiel" checked={s.inscription_officiel === o.code}
                    onChange={() => maj({ inscription_officiel: o.code })} className="w-5 h-5 mt-0.5 accent-mauve shrink-0" />
                  <span><span className="font-semibold">{o.libelle}</span>{o.aide && <span className="block text-sm text-gray-600">{o.aide}</span>}</span>
                </label>
              ))}
            </div>
            {officielAvecInscription && (
              <>
                <ChoixBoutons libelle="Formation" valeur={s.formation}
                  options={FORMATIONS.map((f) => ({ valeur: f.code, libelle: f.libelle }))}
                  onChange={(formation) => maj({ formation })} />
                <p className="text-sm text-gray-600 -mt-1">
                  Seules les informations du capitaine sont demandées. Divisions acceptées : M3, M4, F3, F4.
                  Chaque inscription est une demande, que vous confirmez dans « Voir les inscrits ».
                </p>
                <CaseACocher libelle="Inscriptions ouvertes" coche={s.inscriptions_ouvertes}
                  onChange={(v) => maj({ inscriptions_ouvertes: v })} aide="Décochez pour fermer les inscriptions à la main." />
                <Champ libelle="Date limite d'inscription (facultative)" type="date" value={s.date_limite}
                  max={s.date_fin || s.date_debut || undefined} aide="Après cette date, les inscriptions se ferment toutes seules."
                  onChange={(e) => maj({ date_limite: e.target.value })} />
                <CaseACocher libelle="Demander le nombre de repas" coche={s.repas_midi} onChange={(v) => maj({ repas_midi: v })}
                  aide="Chaque inscrit indique combien de repas il souhaite. Le bouton « Menu » apparaît dans le détail du concours." />
                <div className="flex flex-col gap-1">
                  <p className="font-semibold">Nombre de places (équipes)</p>
                  <Compteur valeur={s.places_max} changer={(places_max) => maj({ places_max })} libelle="Places"
                    max={999} grandPas={10} vide="Sans limite" />
                  <p className="text-sm text-gray-600">Quand toutes les places sont confirmées, le concours passe en « Complet » tout seul.</p>
                </div>
                <CaseACocher libelle="👥 Afficher le nombre d'équipes inscrites" coche={s.afficher_equipes}
                  onChange={(v) => maj({ afficher_equipes: v })}
                  aide={`Tout le monde voit « ${s.places_max > 0 ? `x/${s.places_max}` : 'x'} équipes inscrites » dans le calendrier (équipes que vous avez confirmées).`} />
                <CaseACocher libelle="🚫 Complet" coche={s.complet} onChange={(v) => maj({ complet: v })}
                  aide="Affiche « Complet » et bloque les nouvelles inscriptions." />
                {modification && ouvertesAuDepart !== null && s.inscriptions_ouvertes !== ouvertesAuDepart && (
                  <CaseACocher libelle={`🔔 Prévenir : « Inscriptions ${s.inscriptions_ouvertes ? 'ouvertes' : 'fermées'} »`}
                    coche={prevenirInscr} onChange={setPrevenirInscr}
                    aide={s.inscription_officiel === 'tous' ? 'Notification envoyée à tous les téléphones abonnés.' : 'Notification envoyée aux licenciés.'} />
                )}
              </>
            )}
          </fieldset>
        )}

        {!club && !officiel && type && type.format !== 'aucune' && (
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

        {avecPieces && (
          <fieldset className="flex flex-col gap-4 bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-4">
            <legend className="font-bold text-mauve px-1">{officiel ? 'Documents' : 'Programme et tirage'}</legend>
            <p className="text-sm text-gray-600 -mt-1">
              Un document (PDF ou photo) pour chacun. Les boutons {listePieces.map((p) => `« ${LIBELLE_PIECE[p]} »`).join(', ').replace(/, ([^,]*)$/, ' et $1')} deviennent
              utilisables dès qu'il est ajouté{officiel ? ' (visibles par tout le monde)' : ''}.
            </p>
            {listePieces.map((piece) => (
              <ChampPiece key={piece} piece={piece} valeur={pieces[piece]}
                changer={(p) => setPieces((avant) => ({ ...avant, [piece]: p }))} />
            ))}
            {nouvellePiece && (
              <CaseACocher libelle="🔔 Prévenir par notification" coche={prevenirPieces} onChange={setPrevenirPieces}
                aide={type?.format === 'aucune' && !officielAvecInscription ? 'Envoyée à tous les licenciés.' : 'Envoyée aux personnes inscrites à ce concours.'} />
            )}
          </fieldset>
        )}

        {modification && club && (
          <fieldset className="flex flex-col gap-3 bg-white shadow-sm ring-1 ring-mauve/10 rounded-2xl p-4">
            <legend className="font-bold text-mauve px-1">Notification</legend>
            <CaseACocher libelle="🔔 Prévenir de la modification" coche={prevenirModif} onChange={setPrevenirModif}
              aide="Une notification « Modification : … » est envoyée à l'enregistrement. Laissez décoché pour une petite correction." />
            {prevenirModif && s.presence_demandee && (
              <ChoixBoutons libelle="Qui prévenir ?" valeur={pourModif} onChange={setPourModif}
                options={[{ valeur: 'convies', libelle: 'Tous les conviés' }, { valeur: 'presents', libelle: 'Seulement les présents' }]} />
            )}
          </fieldset>
        )}
        {!modification && (
          <OptionsPublication prevenir={publication.prevenir} aLaUne={publication.aLaUne && s.visibilite === 'tous'}
            changer={(o) => setPublication({ ...o, aLaUne: o.aLaUne && s.visibilite === 'tous' })} />
        )}
        {!modification && club && s.visibilite !== 'tous' && publication.prevenir && (
          <p className="text-sm text-gray-600 -mt-3">La notification n'est envoyée qu'aux personnes conviées.</p>
        )}
        {erreur && <Message type="erreur">{erreur}</Message>}
        <Bouton type="submit" pleineLargeur disabled={envoi}>
          {envoi ? 'Enregistrement…' : modification ? 'Enregistrer les modifications' : 'Créer l\'événement'}
        </Bouton>
      </form>
    </div>
  )
}

// Un document (programme ou tirage) : celui en place, ou le nouveau choisi.
function ChampPiece({ piece, valeur, changer }: { piece: PieceConcours; valeur: Piece; changer: (p: Piece) => void }) {
  const [erreur, setErreur] = useState<string | null>(null)
  const libelle = LIBELLE_PIECE[piece]
  const le = LE_PIECE[piece]
  const choisir = (f: File | undefined) => {
    setErreur(null)
    if (!f) return
    if (!TYPES_ACCEPTES.includes(f.type)) { setErreur('Choisissez un PDF ou une photo (JPEG, PNG).'); return }
    if (f.size > 20 * 1024 * 1024) { setErreur('Fichier trop lourd (20 Mo au maximum).'); return }
    changer({ ...valeur, nouveau: f, retirer: false })
  }
  const enPlace = valeur.actuel && !valeur.retirer && !valeur.nouveau
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold text-sm text-gray-800">{libelle}</p>
      {enPlace && <p className="text-sm font-semibold text-succes">✓ {libelle} en ligne</p>}
      {valeur.nouveau && <p className="text-sm font-semibold text-mauve break-all">Nouveau fichier : {valeur.nouveau.name}</p>}
      {valeur.retirer && <p className="text-sm font-semibold text-erreur">Sera retiré à l'enregistrement</p>}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl font-semibold bg-white text-mauve ring-1 ring-inset ring-mauve/40 hover:bg-mauve-clair cursor-pointer">
          {valeur.actuel || valeur.nouveau ? `Remplacer ${le}` : `Ajouter ${le}`}
          <input type="file" accept={TYPES_ACCEPTES.join(',')} className="sr-only" onChange={(e) => choisir(e.target.files?.[0])} />
        </label>
        {valeur.nouveau && <Bouton variante="secondaire" onClick={() => changer({ ...valeur, nouveau: null })}>Annuler</Bouton>}
        {enPlace && <Bouton variante="danger" onClick={() => changer({ ...valeur, retirer: true })}>Retirer</Bouton>}
        {valeur.retirer && <Bouton variante="secondaire" onClick={() => changer({ ...valeur, retirer: false })}>Garder</Bouton>}
      </div>
      {erreur && <Message type="erreur">{erreur}</Message>}
    </div>
  )
}
