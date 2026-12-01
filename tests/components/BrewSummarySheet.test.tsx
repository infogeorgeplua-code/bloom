import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BrewSummarySheet } from '@/components'

const base = { open: true, totalText: '2:52', coffeeG: '15', waterG: '240', tempC: '92' }

describe('BrewSummarySheet', () => {
  it('"Tu café está listo", tiempo total en num-xl y StatRow con "Temp."', () => {
    render(<BrewSummarySheet {...base} onEvaluate={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Tu café está listo' })).toBeInTheDocument()
    expect(screen.getByText('2:52')).toHaveClass('t-num-xl')
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['Café', 'Agua', 'Temp.'])
    expect(screen.queryByText('Agua a')).not.toBeInTheDocument()
  })

  it('variante inverse y solo se cierra con sus botones', () => {
    render(<BrewSummarySheet {...base} onEvaluate={() => {}} onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveClass('inverse-scope')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('"Evaluar taza", "Servir taza" y la ✕ llaman a sus acciones (George, 30 nov)', () => {
    const onEvaluate = vi.fn()
    const onServe = vi.fn()
    const onClose = vi.fn()
    render(<BrewSummarySheet {...base} onEvaluate={onEvaluate} onServe={onServe} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Evaluar taza' }))
    fireEvent.click(screen.getByRole('button', { name: 'Servir taza' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onEvaluate).toHaveBeenCalled()
    expect(onServe).toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Más tarde' })).not.toBeInTheDocument()
  })

  it('"Servir taza" va primero (principal) y "Evaluar taza" después (George, 1 dic)', () => {
    render(<BrewSummarySheet {...base} onEvaluate={() => {}} onServe={() => {}} onClose={() => {}} />)
    const names = screen.getAllByRole('button').map((b) => b.textContent?.trim()).filter((n) => n === 'Servir taza' || n === 'Evaluar taza')
    expect(names).toEqual(['Servir taza', 'Evaluar taza'])
  })

  it('sin onServe (espresso) no aparece "Servir taza"', () => {
    render(<BrewSummarySheet {...base} onEvaluate={() => {}} onClose={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Servir taza' })).not.toBeInTheDocument()
  })

  it('"Evaluar taza" puede ir deshabilitado (fase 2) y el slot de P-05 se muestra si llega', () => {
    render(<BrewSummarySheet {...base} evaluateDisabled statusLine="En tiempo · meta 2:40 – 3:00" onEvaluate={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Evaluar taza' })).toBeDisabled()
    expect(screen.getByText('En tiempo · meta 2:40 – 3:00')).toBeInTheDocument()
  })
})
