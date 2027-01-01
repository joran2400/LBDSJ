import { describe, expect, it } from 'vitest'
import page from '../../index.html?raw'
import { apercu12Heures, apercuEvenement, mettreApercu, pagePartagee } from './apercu'

const id = '59c93b79-5325-4834-8f60-9af821126b5b'

describe('aperçu des liens partagés', () => {
  it('reconnaît les pages concernées', () => {
    expect(pagePartagee(`/evenement/${id}`)).toEqual({ page: 'evenement', id })
    expect(pagePartagee(`/evenement/${id}/affiche`)).toEqual({ page: 'evenement', id })
    expect(pagePartagee('/12-heures')).toEqual({ page: '12-heures' })
    expect(pagePartagee('/evenement/nimporte')).toBeNull()
    expect(pagePartagee('/')).toBeNull()
  })

  it('met le titre, la date, l\'heure et le lieu', () => {
    const a = apercuEvenement({ titre: '16 quadrettes', date_debut: '2027-04-10', date_fin: null, heure: '08:00:00', lieu: 'Mauves' })
    expect(a.titre).toBe('16 quadrettes – samedi 10 avril 2027')
    expect(a.texte).toBe('🕗 8h · 📍 Mauves · La Boule du St Joseph')
    expect(apercu12Heures('2027-08-01').titre).toBe('12 Heures Boulistes – dimanche 1 août 2027')
  })

  it('remplace l\'aperçu général de la vraie page, sans code injecté', () => {
    const html = mettreApercu(page, { titre: 'A "<script>" $& B', texte: 'x' }, 'https://club.fr', '/12-heures')
    expect(html.match(/og:title/g)).toHaveLength(1)
    expect(html).toContain('content="A &quot;&lt;script&gt;&quot; $&amp; B"')
    expect(html).toContain('content="https://club.fr/partage.jpg"')
    expect(html).toContain('<div id="root">')
  })
})
