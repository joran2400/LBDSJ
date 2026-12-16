import { describe, expect, it } from 'vitest'
import { detecterNavigateur, etapesInstallation } from './navigateur'

const UA = {
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0',
  edgeAndroid: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 EdgA/126.0.0.0',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1',
  webview: 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36',
  facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0]',
}

describe('detecterNavigateur', () => {
  it('reconnaît chaque navigateur', () => {
    expect(detecterNavigateur(UA.samsung).nom).toBe('samsung')
    expect(detecterNavigateur(UA.chromeAndroid).nom).toBe('chrome')
    expect(detecterNavigateur(UA.firefoxAndroid).nom).toBe('firefox')
    expect(detecterNavigateur(UA.edgeAndroid).nom).toBe('edge')
    expect(detecterNavigateur(UA.safariIphone)).toMatchObject({ nom: 'safari', ios: true })
    expect(detecterNavigateur(UA.chromeIphone)).toMatchObject({ nom: 'chrome', ios: true })
  })
  it('repère les navigateurs intégrés (lecteur de QR code, Facebook…)', () => {
    expect(detecterNavigateur(UA.webview).nom).toBe('integre')
    expect(detecterNavigateur(UA.facebook).nom).toBe('integre')
  })
  it('donne des étapes d\'installation pour chacun', () => {
    for (const ua of Object.values(UA)) expect(etapesInstallation(detecterNavigateur(ua)).length).toBeGreaterThan(1)
  })
})
