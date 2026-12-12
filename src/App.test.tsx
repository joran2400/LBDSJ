// Test d'affichage : écran de connexion puis mode invité.
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FournisseurAuth } from './auth/Auth'
import App from './App'

function demarrer() {
  return render(
    <MemoryRouter>
      <FournisseurAuth>
        <App />
      </FournisseurAuth>
    </MemoryRouter>,
  )
}

describe('application', () => {
  it('affiche la connexion puis permet d\'entrer en invité', async () => {
    localStorage.clear()
    demarrer()
    const bouton = await screen.findByRole('button', { name: 'Entrer en visiteur' })
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeInTheDocument()
    fireEvent.click(bouton)
    expect(await screen.findByText('Mode invité')).toBeInTheDocument()
    // L'invité voit le calendrier et le 12 Heures, mais pas « Mes inscriptions » ni l'admin.
    expect(screen.getAllByRole('link', { name: /Calendrier/ }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: /Mes inscriptions/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Admin/ })).toBeNull()
  })

  it('refuse un e-mail vide avec un message en français', async () => {
    localStorage.clear()
    demarrer()
    fireEvent.click(await screen.findByRole('button', { name: 'Se connecter' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Indiquez votre e-mail et votre mot de passe.')
  })
})
