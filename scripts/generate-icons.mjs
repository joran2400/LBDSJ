// Génère les icônes de l'application à partir du logo du club (logo.jpg).
// Le logo n'est jamais déformé : il est seulement réduit et centré sur un fond blanc.
// Utilisation : npm run icones
import sharp from 'sharp'

const LOGO = 'logo.jpg'
const BLANC = { r: 255, g: 255, b: 255, alpha: 1 }

// taille = taille de l'icône ; marge = part laissée blanche autour du logo
async function icone(fichier, taille, marge) {
  const interieur = Math.round(taille * (1 - 2 * marge))
  const logo = await sharp(LOGO)
    .resize(interieur, interieur, { fit: 'contain', background: BLANC })
    .toBuffer()
  await sharp({ create: { width: taille, height: taille, channels: 4, background: BLANC } })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toFile(`public/${fichier}`)
  console.log('Créé : public/' + fichier)
}

await icone('pwa-192.png', 192, 0.02)
await icone('pwa-512.png', 512, 0.02)
await icone('apple-touch-icon.png', 180, 0.04)
// Icône "maskable" : Android peut la découper en rond ou en carré arrondi.
// Le logo doit rester dans la zone de sécurité (cercle de 80 % au centre).
await icone('maskable-512.png', 512, 0.12)
