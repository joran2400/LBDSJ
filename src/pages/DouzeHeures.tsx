// Page « 12 Heures Boulistes » : visible par tout le monde, invités compris.
// Pas d'inscription, mais un formulaire de liste d'attente ouvert à tous.
import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/Auth'
import { ChampPiege, envoyerFormulairePublic } from '../components/FormulairePublic'
import { Bouton, BoutonLien, Carte, Champ, Chargement, Liste, Message, Titre } from '../components/ui'
import { dateCourte, dateLongue } from '../lib/dates'
import { pageVide, urlAffiche, usePage12h } from '../lib/douzeHeures'
import { CATEGORIES, LIBELLE_CATEGORIE } from '../lib/types'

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
                className="w-full rounded-2xl border-2 border-mauve-clair" />
              <span className="sr-only">(ouvrir l'affiche en grand)</span>
            </a>
          )}
          <Carte>
            <dl className="flex flex-col">
              {page.date_evenement && (
                <Info titre="Date">
                  <span className="first-letter:uppercase inline-block">
                    {dateLongue(page.date_evenement)}
                    {page.date_fin && page.date_fin !== page.date_evenement && ` au ${dateCourte(page.date_fin)}`}
                  </span>
                </Info>
              )}
              {page.horaires && <Info titre="Horaires">{page.horaires}</Info>}
              {page.repas && <Info titre="Repas">{page.repas}</Info>}
              {page.tirage && <Info titre="Tirage">{page.tirage}</Info>}
            </dl>
          </Carte>
          {page.blocs.map((b, i) => (
            <Carte key={i}>
              <h2 className="text-xl font-bold text-mauve mb-2">{b.titre}</h2>
              <p className="whitespace-pre-line">{b.texte}</p>
            </Carte>
          ))}
        </>
      )}

      <ListeAttente />
    </div>
  )
}

function Info({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="py-2 border-b border-mauve-clair last:border-0">
      <dt className="text-gray-700">{titre}</dt>
      <dd className="font-semibold whitespace-pre-line">{children}</dd>
    </div>
  )
}

// ---------- Formulaire de liste d'attente ----------
function ListeAttente() {
  const vide = { nom: '', prenom: '', categorie: '', email: '', club: '', telephone: '' }
  const [d, setD] = useState(vide)
  const [piege, setPiege] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [succes, setSucces] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const maj = (champs: Partial<typeof vide>) => setD({ ...d, ...champs })

  const envoyer = async (e: FormEvent) => {
    e.preventDefault()
    setErreur(null)
    if (!d.nom.trim() || !d.prenom.trim()) { setErreur('Indiquez votre nom et votre prénom.'); return }
    if (!d.email.trim() && !d.telephone.trim()) { setErreur('Indiquez au moins un e-mail ou un téléphone pour qu\'on puisse vous prévenir.'); return }
    setEnvoi(true)
    try {
      await envoyerFormulairePublic('liste_attente', d, piege)
      setSucces(true)
      setD(vide)
    } catch (err) {
      setErreur((err as Error).message)
    }
    setEnvoi(false)
  }

  return (
    <Carte className="flex flex-col gap-3 mt-2">
      <h2 className="text-xl font-bold text-mauve">Liste d'attente</h2>
      <p>Le concours est complet ? Laissez vos coordonnées : nous vous préviendrons si une place se libère.</p>
      {succes ? (
        <>
          <Message type="succes">Merci ! Vous êtes sur la liste d'attente.</Message>
          <Bouton variante="secondaire" className="self-start" onClick={() => setSucces(false)}>Inscrire une autre personne</Bouton>
        </>
      ) : (
        <form onSubmit={envoyer} className="flex flex-col gap-3 relative" noValidate>
          <ChampPiege valeur={piege} onChange={setPiege} />
          <Champ libelle="Nom" required value={d.nom} onChange={(e) => maj({ nom: e.target.value })} autoComplete="family-name" />
          <Champ libelle="Prénom" required value={d.prenom} onChange={(e) => maj({ prenom: e.target.value })} autoComplete="given-name" />
          <Liste libelle="Catégorie" value={d.categorie} onChange={(e) => maj({ categorie: e.target.value })}>
            <option value="">— Choisir —</option>
            {CATEGORIES.map((c) => <option key={c} value={LIBELLE_CATEGORIE[c]}>{LIBELLE_CATEGORIE[c]}</option>)}
          </Liste>
          <Champ libelle="Club" value={d.club} onChange={(e) => maj({ club: e.target.value })} />
          <Champ libelle="E-mail" type="email" inputMode="email" value={d.email} onChange={(e) => maj({ email: e.target.value })} autoComplete="email" />
          <Champ libelle="Téléphone" type="tel" inputMode="tel" value={d.telephone} onChange={(e) => maj({ telephone: e.target.value })} autoComplete="tel" />
          {erreur && <Message type="erreur">{erreur}</Message>}
          <Bouton type="submit" pleineLargeur disabled={envoi}>{envoi ? 'Envoi…' : 'M\'inscrire sur la liste d\'attente'}</Bouton>
        </form>
      )}
    </Carte>
  )
}
