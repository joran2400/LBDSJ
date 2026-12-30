// Page « 12 Heures Boulistes » : visible par tout le monde, invités compris.
// Pas d'inscription, mais un formulaire de liste d'attente ouvert à tous.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/Auth'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { BoutonPartager } from '../components/BoutonPartager'
import { Bouton, BoutonLien, Carte, Champ, Chargement, Message, Titre, ZoneTexte } from '../components/ui'
import { dateCourte, dateLongue } from '../lib/dates'
import { RUBRIQUES_12H, contenu12h, pageVide, rempli12h, urlAffiche, usePage12h, type Page12h, type Rubrique12h } from '../lib/douzeHeures'
import { marquerVu, useNouveautes, useVu } from '../lib/nouveautes'
import { PointRouge } from '../components/MiseEnPage'
import { TexteRiche } from '../components/TexteRiche'
import { BlocPartenaires } from '../components/Partenaires'

export function DouzeHeures() {
  const { role } = useAuth()
  const { page, erreur } = usePage12h()
  useVu('douze_page') // contenu de la page vu : le point rouge du menu disparaît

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
      {page && pageVide(page) && <Boutons12h page={page} />}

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
          {/* Tirage, Repas, Tombola : juste sous l'affiche */}
          <Boutons12h page={page} />
          {/* Les infos clés, sur un bloc mauve */}
          {(page.date_evenement || page.horaires) && <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl shadow-lg shadow-mauve/25 bg-gradient-to-br from-mauve-nuit via-mauve-fonce to-mauve">
            {page.date_evenement && (
              <Info titre="Date" large>
                <span className="first-letter:uppercase inline-block">
                  {dateLongue(page.date_evenement)}
                  {page.date_fin && page.date_fin !== page.date_evenement && ` au ${dateCourte(page.date_fin)}`}
                </span>
              </Info>
            )}
            {page.horaires && <Info titre="Horaires" large>{page.horaires}</Info>}
          </dl>}
          {/* Nos partenaires : sous la date, avant les autres blocs (Rétro…) */}
          <BlocPartenaires />
          {page.blocs.map((b, i) => (
            <Carte key={i}>
              <h2 className="text-lg font-extrabold text-mauve mb-2">{b.titre}</h2>
              <TexteRiche texte={b.texte} className="text-base leading-relaxed" />
            </Carte>
          ))}
        </>
      )}

      <ListeAttente />
    </div>
  )
}

// ---------- Tirage, Repas, Tombola : grisés tant que l'admin ne les a pas remplis ----------
function Boutons12h({ page }: { page: Page12h }) {
  const [params, setParams] = useSearchParams()
  const nouveautes = useNouveautes()
  const ouvert = RUBRIQUES_12H.find((r) => r.code === params.get('voir') && rempli12h(page, r.code))
  const ouvrir = (r: Rubrique12h | null) => setParams(r ? { voir: r } : {}, { replace: !r })
  // Ouvert (aussi depuis une notification) : vu, le point rouge disparaît.
  useEffect(() => { if (ouvert) marquerVu(`douze_${ouvert.code}`) }, [ouvert])
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {RUBRIQUES_12H.map((r) => {
          const actif = rempli12h(page, r.code)
          const nouveau = actif && nouveautes[`douze_${r.code}`] > 0
          return (
            <button key={r.code} type="button" disabled={!actif} onClick={() => ouvrir(r.code)}
              aria-label={actif ? `${r.libelle}${nouveau ? ' (nouveau)' : ''}` : `${r.libelle} : à suivre`}
              className={`relative min-h-20 rounded-2xl flex flex-col items-center justify-center gap-0.5 font-extrabold transition ${actif
                ? 'bg-gradient-to-br from-mauve to-mauve-fonce text-white shadow-md shadow-mauve/25 active:scale-[.97]'
                : 'bg-gray-100 text-gray-400 ring-1 ring-gray-200 cursor-not-allowed'}`}>
              {nouveau && <span className="absolute top-2 right-2"><PointRouge /></span>}
              <span className={`text-2xl ${actif ? '' : 'grayscale opacity-50'}`} aria-hidden="true">{r.icone}</span>
              <span>{r.libelle}</span>
              {!actif && <span className="text-[11px] font-bold uppercase tracking-wide">À suivre</span>}
            </button>
          )
        })}
      </div>
      {ouvert && <Panneau12h page={page} code={ouvert.code} titre={`${ouvert.icone} ${ouvert.libelle}`} fermer={() => ouvrir(null)} />}
    </>
  )
}

function Panneau12h({ page, code, titre, fermer }: { page: Page12h; code: Rubrique12h; titre: string; fermer: () => void }) {
  const c = contenu12h(page, code)
  useEffect(() => {
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer() }
    document.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', touche); document.body.style.overflow = avant }
  }, [fermer])
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label={titre}>
      <div className="absolute inset-0 bg-mauve-nuit/60 anim-fondu" onClick={fermer} />
      <div className="relative w-full max-w-2xl max-h-[88dvh] overflow-y-auto bg-white rounded-t-3xl md:rounded-3xl p-5 shadow-2xl anim-fondu"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.25rem)' }}>
        <div className="flex items-center gap-3 mb-3">
          <h2 className="flex-1 text-xl font-extrabold text-mauve-nuit">{titre}</h2>
          <button type="button" onClick={fermer} aria-label="Fermer" className="w-11 h-11 rounded-full grid place-items-center text-2xl text-mauve hover:bg-mauve-pale">×</button>
        </div>
        {c.texte && <TexteRiche texte={c.texte} className="text-base leading-relaxed" />}
        {c.image && (
          <a href={urlAffiche(c.image)!} target="_blank" rel="noreferrer" className="block mt-3">
            <img src={urlAffiche(c.image)!} alt={titre} className="w-full rounded-2xl ring-1 ring-mauve/10" />
            <span className="block text-center text-sm text-mauve font-semibold mt-1">Toucher l'image pour l'agrandir</span>
          </a>
        )}
        {c.maj && <p className="mt-3 text-xs text-gray-500">Mis à jour le {new Date(c.maj).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>}
      </div>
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
