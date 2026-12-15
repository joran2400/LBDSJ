// Page « 12 Heures Boulistes » : visible par tout le monde, invités compris.
// Pas d'inscription, mais un formulaire de liste d'attente ouvert à tous.
import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../auth/Auth'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { BoutonPartager } from '../components/BoutonPartager'
import { Bouton, BoutonLien, Carte, Champ, Chargement, Message, Titre, ZoneTexte } from '../components/ui'
import { dateCourte, dateLongue } from '../lib/dates'
import { pageVide, urlAffiche, usePage12h } from '../lib/douzeHeures'

export function DouzeHeures() {
  const { role } = useAuth()
  const { page, erreur } = usePage12h()

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Titre>12 Heures Boulistes</Titre>
      {role === 'admin' && (
        <div className="flex flex-wrap gap-2">
          <BoutonLien to="/admin/12-heures">Modifier la page</BoutonLien>
          <BoutonLien to="/admin/liste-attente" variante="secondaire">Voir la liste d'attente</BoutonLien>
        </div>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
      {!page && !erreur && <Chargement />}

      {page && pageVide(page) && <Message type="info">Les informations des 12 Heures seront bientôt publiées.</Message>}

      {page && !pageVide(page) && (
        <>
          {page.affiche_path && (
            <a href={urlAffiche(page.affiche_path)!} target="_blank" rel="noreferrer" className="block">
              <img src={urlAffiche(page.affiche_path)!} alt="Affiche des 12 Heures Boulistes"
                className="w-full rounded-2xl shadow-sm ring-1 ring-mauve/10" />
              <span className="sr-only">(ouvrir l'affiche en grand)</span>
            </a>
          )}
          {page.affiche_path && (
            <div className="self-center -mt-2">
              <BoutonPartager titre="12 Heures Boulistes – La Boule du St Joseph" libelle="Partager l'affiche"
                texte={`12 Heures Boulistes${page.date_evenement ? ` le ${dateLongue(page.date_evenement)}` : ''} à Mauves !`}
                url="/12-heures" image={urlAffiche(page.affiche_path)!} />
            </div>
          )}
          {/* Les infos clés, sur un bloc mauve */}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl shadow-lg shadow-mauve/25 bg-gradient-to-br from-mauve-nuit via-mauve-fonce to-mauve">
            {page.date_evenement && (
              <Info titre="Date" large>
                <span className="first-letter:uppercase inline-block">
                  {dateLongue(page.date_evenement)}
                  {page.date_fin && page.date_fin !== page.date_evenement && ` au ${dateCourte(page.date_fin)}`}
                </span>
              </Info>
            )}
            {page.horaires && <Info titre="Horaires">{page.horaires}</Info>}
            {page.tirage && <Info titre="Tirage">{page.tirage}</Info>}
            {page.repas && <Info titre="Repas" large>{page.repas}</Info>}
          </dl>
          {page.blocs.map((b, i) => (
            <Carte key={i}>
              <h2 className="text-lg font-extrabold text-mauve mb-2">{b.titre}</h2>
              <p className="whitespace-pre-line">{b.texte}</p>
            </Carte>
          ))}
        </>
      )}

      <ListeAttente />
    </div>
  )
}

function Info({ titre, children, large = false }: { titre: string; children: ReactNode; large?: boolean }) {
  return (
    <div className={`p-3.5 text-white ${large ? 'col-span-2' : ''}`}>
      <dt className="text-[11px] font-bold uppercase tracking-wider text-white/70">{titre}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  )
}

// ---------- Formulaire de liste d'attente ----------
// Catégories acceptées sur la liste d'attente des 12 Heures.
const CATEGORIES_12H = ['M3', 'M4', 'F2', 'F3', 'F4'] as const
const CLE_INSCRIT = 'lbdsj-liste-attente-12h-inscrit'

function ListeAttente() {
  const vide = { nom: '', prenom: '', categorie: '', adresse: '', telephone: '', societe: '', email: '' }
  const [d, setD] = useState(vide)
  const [piege, setPiege] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  // Une seule inscription par téléphone : une fois inscrit, le formulaire n'est plus proposé.
  const [succes, setSucces] = useState(() => localStorage.getItem(CLE_INSCRIT) === '1')
  const [envoi, setEnvoi] = useState(false)
  const maj = (champs: Partial<typeof vide>) => setD({ ...d, ...champs })

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!d.nom.trim() || !d.prenom.trim()) { setErreur('Indiquez votre nom et votre prénom.'); return }
    if (!d.categorie) { setErreur('Choisissez votre catégorie.'); return }
    if (!d.adresse.trim()) { setErreur('Indiquez votre adresse.'); return }
    if (!d.telephone.trim()) { setErreur('Indiquez votre numéro de téléphone portable.'); return }
    if (!d.societe.trim()) { setErreur('Indiquez votre société.'); return }
    if (!d.email.trim()) { setErreur('Indiquez votre adresse e-mail.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) { setErreur("L'adresse e-mail n'est pas valide."); return }
    setEnvoi(true)
    try {
      await envoyerFormulairePublic('liste_attente', d, piege)
      localStorage.setItem(CLE_INSCRIT, '1')
      setSucces(true)
      setD(vide)
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  return (
    <Carte className="flex flex-col gap-3 mt-2">
      <h2 className="text-lg font-extrabold text-mauve">Liste d'attente</h2>
      <p>
        Vous qui avez participé à la dernière édition, vous aurez dans votre boîte aux lettres début avril le courrier
        d'inscription pour l'édition suivante. <strong>N'oubliez pas, vous aurez jusqu'à fin mai pour répondre !!!</strong>
      </p>
      <p>
        Si vous n'avez pas participé à la dernière édition et que vous souhaitez faire la prochaine des « 12 heures »,
        si vous êtes en 3<sup>e</sup> ou 4<sup>e</sup> division, vous pouvez vous inscrire sur la liste d'attente.
        Pour cela, remplissez le formulaire ci-dessous.
      </p>
      <p>
        Début juin, les places libres (s'il y en a !!!) seront attribuées aux équipes inscrites, par ordre chronologique,
        sur la liste d'attente. Les équipes concernées recevront alors un courrier pour finaliser leur inscription.
      </p>
      {succes ? (
        <Message type="succes">Merci ! Vous êtes sur la liste d'attente.</Message>
      ) : (
        <form onSubmit={envoyer} className="flex flex-col gap-3 relative" noValidate>
          <ChampPiege valeur={piege} onChange={setPiege} />
          <Champ libelle="Nom" required value={d.nom} onChange={(e) => maj({ nom: e.target.value })} autoComplete="family-name" />
          <Champ libelle="Prénom" required value={d.prenom} onChange={(e) => maj({ prenom: e.target.value })} autoComplete="given-name" />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="font-semibold mb-1.5">Catégorie <span className="text-erreur">*</span></legend>
            <div className="grid grid-cols-5 gap-1.5 rounded-xl bg-mauve-pale p-1">
              {CATEGORIES_12H.map((c) => (
                <button key={c} type="button" aria-pressed={d.categorie === c} onClick={() => maj({ categorie: c })}
                  className={`min-h-11 rounded-lg text-sm font-bold transition ${d.categorie === c ? 'bg-mauve text-white shadow' : 'text-mauve hover:bg-white'}`}>
                  {c}
                </button>
              ))}
            </div>
          </fieldset>
          <ZoneTexte libelle="Adresse" required rows={2} maxLength={300} value={d.adresse}
            onChange={(e) => maj({ adresse: e.target.value })} autoComplete="street-address" placeholder="N°, rue, code postal, ville" />
          <Champ libelle="Téléphone portable" required type="tel" inputMode="tel" value={d.telephone} onChange={(e) => maj({ telephone: e.target.value })} autoComplete="tel" />
          <Champ libelle="Société" required value={d.societe} onChange={(e) => maj({ societe: e.target.value })} autoComplete="organization" />
          <Champ libelle="E-mail" required type="email" inputMode="email" value={d.email} onChange={(e) => maj({ email: e.target.value })} autoComplete="email" />
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Envoi…' : 'M\'inscrire sur la liste d\'attente'}</Bouton>
        </form>
      )}
    </Carte>
  )
}
