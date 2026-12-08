import { describe, expect, it } from 'vitest'
import { blocsTexte, extrait, lecteurVideo, morceaux, normaliser } from './archives'

describe('archives', () => {
  it('découpe le texte en paragraphes et listes', () => {
    const b = blocsTexte('Bonjour\nà tous\n\n- un\n- deux\n\nFin')
    expect(b.map((x) => x.type)).toEqual(['paragraphe', 'liste', 'paragraphe'])
    expect(b[0].type === 'paragraphe' && b[0].lignes.length).toBe(2)
    expect(b[1].type === 'liste' && b[1].elements.length).toBe(2)
  })

  it('reconnaît le gras et les liens, sans accepter de lien dangereux', () => {
    expect(morceaux('Bravo **Coco** !')).toEqual([
      { type: 'texte', texte: 'Bravo ' }, { type: 'gras', texte: 'Coco' }, { type: 'texte', texte: ' !' },
    ])
    expect(morceaux('Voir [le site](https://ffsb.fr).')[1]).toEqual({ type: 'lien', texte: 'le site', url: 'https://ffsb.fr' })
    expect(morceaux('www.cbd07.fr')[0]).toEqual({ type: 'lien', texte: 'www.cbd07.fr', url: 'https://www.cbd07.fr' })
    expect(morceaux('[x](javascript:alert(1))').every((m) => m.type === 'texte')).toBe(true)
  })

  it('transforme les liens de vidéos en lecteurs', () => {
    expect(lecteurVideo('https://www.youtube.com/watch?v=gm0M6Xh4As0&t=3')).toBe('https://www.youtube-nocookie.com/embed/gm0M6Xh4As0')
    expect(lecteurVideo('https://youtu.be/DzEcGGLKUKE')).toBe('https://www.youtube-nocookie.com/embed/DzEcGGLKUKE')
    expect(lecteurVideo('https://www.dailymotion.com/video/x41wbdr')).toBe('https://www.dailymotion.com/embed/video/x41wbdr')
    expect(lecteurVideo('https://exemple.fr/video')).toBeNull()
  })

  it('résume et normalise', () => {
    expect(extrait('**Gros** titre [lien](https://a.fr) fin')).toBe('Gros titre lien fin')
    expect(normaliser('Fédéral ÉVIAN')).toBe('federal evian')
  })
})
