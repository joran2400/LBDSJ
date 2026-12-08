// Visionneuse de photos plein écran : glisser à gauche / droite, flèches du clavier, Échap pour fermer.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { IconeChevron, IconeFermer } from './Icones'

export type PhotoVue = { grande: string; legende?: ReactNode }

export function Visionneuse({ photos, depart, fermer }: { photos: PhotoVue[]; depart: number; fermer: () => void }) {
  const [i, setI] = useState(depart)
  const toucheX = useRef<number | null>(null)
  const n = photos.length
  const aller = useCallback((d: number) => setI((x) => (x + d + n) % n), [n])

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermer()
      else if (e.key === 'ArrowRight') aller(1)
      else if (e.key === 'ArrowLeft') aller(-1)
    }
    document.addEventListener('keydown', touche)
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', touche)
      document.body.style.overflow = avant
    }
  }, [aller, fermer])

  // Précharge la photo suivante pour un défilement fluide.
  useEffect(() => {
    if (n > 1) new Image().src = photos[(i + 1) % n].grande
  }, [i, n, photos])

  const photo = photos[i]
  return (
    <div
      role="dialog" aria-modal="true" aria-label="Photo en grand"
      className="fixed inset-0 z-[60] bg-[#140a19] flex flex-col animate-[fondu_.15s_ease-out]"
      onTouchStart={(e) => { toucheX.current = e.touches[0].clientX }}
      onTouchEnd={(e) => {
        if (toucheX.current === null) return
        const dx = e.changedTouches[0].clientX - toucheX.current
        if (Math.abs(dx) > 50) aller(dx < 0 ? 1 : -1)
        toucheX.current = null
      }}
    >
      <div className="flex items-center justify-between px-3 py-2 text-white">
        <span className="text-sm font-semibold tabular-nums opacity-80">{n > 1 ? `${i + 1} / ${n}` : ''}</span>
        <button type="button" onClick={fermer} aria-label="Fermer" autoFocus
          className="w-11 h-11 grid place-items-center rounded-full hover:bg-white/10">
          <IconeFermer taille={26} />
        </button>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2" onClick={fermer}>
        <img key={photo.grande} src={photo.grande} alt="" onClick={(e) => e.stopPropagation()}
          className="max-w-full max-h-full object-contain rounded-md select-none" />
        {n > 1 && (
          <>
            <button type="button" aria-label="Photo précédente" onClick={(e) => { e.stopPropagation(); aller(-1) }}
              className="absolute left-2 w-11 h-11 grid place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 rotate-180">
              <IconeChevron taille={24} />
            </button>
            <button type="button" aria-label="Photo suivante" onClick={(e) => { e.stopPropagation(); aller(1) }}
              className="absolute right-2 w-11 h-11 grid place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
              <IconeChevron taille={24} />
            </button>
          </>
        )}
      </div>
      <div className="min-h-12 px-4 py-3 text-center text-white/90 text-sm">{photo.legende}</div>
    </div>
  )
}
