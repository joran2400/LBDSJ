// Admin : affiche A4 d'un événement, remplie toute seule, à personnaliser puis à imprimer, télécharger ou partager.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AtelierAffiche } from '../../components/AtelierAffiche'
import { Carte, Champ, Chargement, Message, Titre, ZoneTexte } from '../../components/ui'
import { STYLE_CLUB, blocDate, dessinerEvenement, type Element, type TexteAffiche } from '../../lib/affiche'
import { heure } from '../../lib/dates'
import { useEvenements, type Evenement } from '../../lib/evenements'

export function AfficheEvenement() {
  const { id } = useParams()
  const { evenements, erreur } = useEvenements()
  useEffect(() => { document.title = 'Affiche – Boule du St Joseph' }, [])
  if (erreur) return <Message type="erreur">{erreur}</Message>
  if (!evenements) return <Chargement />
  const e = evenements.find((x) => x.id === id)
  if (!e) return <Message type="erreur">Cet événement n'existe pas ou a été supprimé.</Message>
  return <Atelier key={e.id} e={e} />
}

function Atelier({ e }: { e: Evenement }) {
  // Événement Club réservé : sa page ne s'ouvre pas pour tout le monde, le QR code mène à l'accueil.
  const ouvertATous = e.rubrique !== 'club' || e.visibilite === 'tous'
  const chemin = ouvertATous ? `/evenement/${e.id}` : '/'
  const [style, setStyle] = useState(STYLE_CLUB)
  const [elements, setElements] = useState<Element[]>([])
  const [t, setT] = useState<TexteAffiche>(() => ({
    dates: blocDate(e.date_debut, e.date_fin), titre: e.titre, horaire: e.heure ? `À partir de ${heure(e.heure)}` : '',
    lieu: e.lieu ?? '', details: '', lien: new URL(chemin, window.location.origin).href,
    invitation: ouvertATous ? 'Scannez : infos et inscription' : "Scannez : l'appli du club",
  }))
  const champ = (cle: 'titre' | 'horaire' | 'lieu' | 'invitation', libelle: string, max: number) => (
    <Champ libelle={libelle} maxLength={max} value={t[cle]} onChange={(x) => setT({ ...t, [cle]: x.target.value })} />
  )
  return (
    <div className="flex flex-col gap-4 max-w-4xl">
      <Titre>Affiche à imprimer</Titre>
      <AtelierAffiche donnees={t} dessiner={dessinerEvenement} style={style} setStyle={setStyle} elements={elements} setElements={setElements}
        titre={t.titre} chemin={chemin} nom={`affiche-${e.titre.normalize('NFD').replace(/[^\w]+/g, '-').slice(0, 40)}-${e.date_debut}.jpg`}>
        <Carte className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-mauve">✏️ Textes</h2>
          <p className="text-sm text-gray-600 -mt-2">Ils changent seulement l'affiche, pas l'événement. Rien n'est enregistré : téléchargez l'affiche pour la garder.</p>
          {champ('titre', 'Titre', 80)}
          {champ('horaire', 'Horaire', 60)}
          {champ('lieu', 'Lieu', 80)}
          <ZoneTexte libelle="Texte libre (facultatif)" maxLength={300} value={t.details} onChange={(x) => setT({ ...t, details: x.target.value })}
            placeholder={'Ex. : Entrée + café + vin compris : 14 €\nRéservation obligatoire'} />
          {champ('invitation', 'Sous le QR code', 40)}
        </Carte>
      </AtelierAffiche>
    </div>
  )
}
