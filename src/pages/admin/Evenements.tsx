// Liste de tous les événements (administrateur), toutes rubriques confondues.
import { useState } from 'react'
import { CarteEvenement } from '../../components/CarteEvenement'
import { BoutonLien, Chargement, ChoixBoutons, Message, Titre } from '../../components/ui'
import { RUBRIQUES, estPasse, trierParDate, useEvenements, useTypesEvenements } from '../../lib/evenements'

export function Evenements() {
  const { evenements, erreur } = useEvenements()
  const types = useTypesEvenements()
  const [filtre, setFiltre] = useState('toutes')
  const [periode, setPeriode] = useState<'avenir' | 'passes'>('avenir')

  const liste = trierParDate((evenements ?? [])
    .filter((e) => filtre === 'toutes' || e.rubrique === filtre)
    .filter((e) => (periode === 'passes' ? estPasse(e) : !estPasse(e))))
  if (periode === 'passes') liste.reverse()

  return (
    <div className="flex flex-col gap-4">
      <Titre>Événements</Titre>
      <BoutonLien to={`/admin/evenements/nouveau${filtre !== 'toutes' ? `?rubrique=${filtre}` : ''}`}>+ Nouvel événement</BoutonLien>
      <ChoixBoutons libelle="Rubrique" valeur={filtre}
        options={[{ valeur: 'toutes', libelle: 'Toutes' }, ...RUBRIQUES.map((r) => ({ valeur: r.code as string, libelle: r.libelle }))]}
        onChange={setFiltre} />
      <ChoixBoutons libelle="Période" valeur={periode}
        options={[{ valeur: 'avenir', libelle: 'À venir' }, { valeur: 'passes', libelle: 'Passés' }]}
        onChange={setPeriode} />
      {erreur && <Message type="erreur">{erreur}</Message>}
      {!evenements && !erreur && <Chargement />}
      {evenements && liste.length === 0 && <Message type="info">Aucun événement.</Message>}
      <div className="grid md:grid-cols-2 gap-3">
        {liste.map((e) => (
          <CarteEvenement key={e.id} evenement={e} type={types?.find((t) => t.code === e.type_code)} avecRubrique />
        ))}
      </div>
    </div>
  )
}
