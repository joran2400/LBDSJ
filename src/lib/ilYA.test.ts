import { describe, expect, it } from 'vitest'
import { memesJours } from './ilYA'

describe('« Il y a… ans »', () => {
  it('donne le même jour de chaque année passée, la plus récente d\'abord', () => {
    const l = memesJours('2027-08-05')
    expect(l[0]).toBe('2026-08-05')
    expect(l[l.length - 1]).toBe('2012-08-05')
  })
  it('le 29 février, seulement les années bissextiles', () => {
    expect(memesJours('2028-02-29')).toEqual(['2024-02-29', '2020-02-29', '2016-02-29', '2012-02-29'])
  })
})
