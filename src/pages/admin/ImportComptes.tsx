// Import de plusieurs membres depuis un fichier CSV (tableur enregistré au format CSV).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { appelerFonction } from '../../lib/supabase'
import { COLONNES_IMPORT, lireImportCsv, verifierMembre, type MembreSaisi } from '../../lib/membres'
import { LIBELLE_CATEGORIE, LIBELLE_ROLE } from '../../lib/types'
import { Bouton, Carte, Message, Titre } from '../../components/ui'

type Resultat = { ligne: number; ok: boolean; message: string }

export function ImportComptes() {
  const naviguer = useNavigate()
  const [membres, setMembres] = useState<MembreSaisi[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const [resultats, setResultats] = useState<Resultat[] | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const lireFichier = async (fichier: File | undefined) => {
    setErreur(null); setResultats(null); setMembres([])
    if (!fichier) return
    const texte = await fichier.text()
    const r = lireImportCsv(texte)
    if (r.erreur) setErreur(r.erreur)
    else setMembres(r.membres)
  }

  // Problèmes détectés ligne par ligne avant l'envoi.
  const problemes = membres.map((m) => verifierMembre(m, true))
  const nbOk = problemes.filter((p) => !p).length

  const importer = async () => {
    setEnvoi(true); setErreur(null)
    try {
      const aEnvoyer = membres.filter((_, i) => !problemes[i]).map((m) => ({ ...m, categorie: m.categorie || null }))
      const r = await appelerFonction<{ resultats: Resultat[] }>('admin-comptes', { action: 'importer', membres: aEnvoyer })
      setResultats(r.resultats)
    } catch (e) {
      setErreur((e as Error).message)
    }
    setEnvoi(false)
  }

  // Liste à garder pour transmettre les mots de passe provisoires.
  const aEnvoyer = membres.filter((_, i) => !problemes[i])

  return (
    <div className="flex flex-col gap-4">
      <Titre>Importer des membres</Titre>

      <Carte>
        <p className="mb-2">Préparez un tableau (Excel ou LibreOffice) avec, en première ligne, ces titres de colonnes :</p>
        <p className="font-mono bg-mauve-clair rounded-lg p-2 break-all">{COLONNES_IMPORT.join(';')}</p>
        <ul className="list-disc ml-6 mt-2">
          <li>« role » : sociétaire ou licencié ;</li>
          <li>« categorie » : M3, M4, F3 ou F4 (obligatoire pour un licencié) ;</li>
          <li>« date_naissance » : JJ/MM/AAAA, <strong>obligatoire pour un licencié</strong> (la case vétéran est alors calculée toute seule) ;</li>
          <li>« veteran » : oui si le licencié est vétéran, seulement si sa date de naissance n'est pas connue ;</li>
          <li>sans e-mail, la personne est créée <strong>sans connexion</strong> ;</li>
          <li>sans mot de passe, un mot de passe provisoire est créé automatiquement.</li>
        </ul>
        <p className="mt-2">Puis « Enregistrer sous… » au format <strong>CSV</strong>.</p>
      </Carte>

      <label className="flex flex-col gap-1 font-semibold">
        Choisir le fichier CSV
        <input type="file" accept=".csv,text/csv" onChange={(e) => lireFichier(e.target.files?.[0])}
          className="min-h-11 text-base file:min-h-11 file:mr-3 file:px-4 file:rounded-xl file:border-0 file:ring-1 file:ring-mauve file:bg-white file:text-mauve file:font-semibold" />
      </label>

      {erreur && <Message type="erreur">{erreur}</Message>}

      {membres.length > 0 && !resultats && (
        <>
          <p className="font-semibold">{membres.length} ligne(s) lue(s), dont {nbOk} prête(s) à importer.</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-mauve text-white text-left">
                  <th className="p-2">Nom</th><th className="p-2">Statut</th><th className="p-2">E-mail</th>
                  <th className="p-2">Mot de passe</th><th className="p-2">Vérification</th>
                </tr>
              </thead>
              <tbody>
                {membres.map((m, i) => (
                  <tr key={i} className="border-b border-mauve-clair align-top">
                    <td className="p-2">{m.nom} {m.prenom}</td>
                    <td className="p-2">{LIBELLE_ROLE[m.role]}{m.categorie && ` (${LIBELLE_CATEGORIE[m.categorie]}${m.veteran ? ', vétéran' : ''})`}</td>
                    <td className="p-2 break-all">{m.email || 'sans connexion'}</td>
                    <td className="p-2 font-mono">{m.mot_de_passe}</td>
                    <td className={`p-2 font-semibold ${problemes[i] ? 'text-erreur' : 'text-succes'}`}>{problemes[i] ?? 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Bouton pleineLargeur disabled={envoi || nbOk === 0} onClick={importer}>
            {envoi ? 'Import en cours…' : `Importer ${nbOk} membre(s)`}
          </Bouton>
        </>
      )}

      {resultats && (
        <>
          <Message type="info">
            Import terminé : {resultats.filter((r) => r.ok).length} créé(s), {resultats.filter((r) => !r.ok).length} en erreur.
            Notez ou imprimez les mots de passe provisoires ci-dessous.
          </Message>
          <ul className="flex flex-col gap-2">
            {resultats.map((r) => (
              <li key={r.ligne} className={`border-2 rounded-xl p-2 ${r.ok ? 'border-green-200' : 'border-red-200'}`}>
                <span className={r.ok ? 'text-succes font-semibold' : 'text-erreur font-semibold'}>{r.message}</span>
                {r.ok && aEnvoyer[r.ligne - 1]?.mot_de_passe && (
                  <span> — e-mail : {aEnvoyer[r.ligne - 1].email}, mot de passe : <span className="font-mono">{aEnvoyer[r.ligne - 1].mot_de_passe}</span></span>
                )}
              </li>
            ))}
          </ul>
          <Bouton variante="secondaire" className="self-start pas-imprimer" onClick={() => window.print()}>Imprimer</Bouton>
        </>
      )}
    </div>
  )
}
