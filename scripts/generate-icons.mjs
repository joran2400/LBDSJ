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

// Image des liens partagés (WhatsApp, Facebook) : logo au centre, car elle est parfois coupée en carré.
const fond = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7B2D8E"/><stop offset="1" stop-color="#3E1449"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <rect x="380" y="40" width="440" height="440" rx="48" fill="#fff"/>
  <text x="600" y="570" text-anchor="middle" font-family="Arial, sans-serif" font-size="54" font-weight="bold" fill="#fff">La Boule du St Joseph</text>
</svg>`)
await sharp(fond)
  .composite([{ input: await sharp(LOGO).resize(400, 400, { fit: 'contain', background: BLANC }).toBuffer(), left: 400, top: 60 }])
  .jpeg({ quality: 85 })
  .toFile('public/partage.jpg')
console.log('Créé : public/partage.jpg')
