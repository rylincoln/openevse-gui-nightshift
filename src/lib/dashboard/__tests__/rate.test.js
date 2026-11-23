import { describe, it, expect } from 'vitest'
import { rateCap, rateRange, rateView } from '../rate'
import { EvseClients } from '../../vars'

const target = (max_current, client) => ({
  properties: { state: 'active', charge_current: 32, max_current },
  claims: { state: EvseClients.manual.id, max_current: client },
})

describe('rateCap', () => {
  it('names the client capping the current below the requested rate', () => {
    expect(rateCap(target(24, EvseClients.shaper.id), 32)).toEqual({ amps: 24, client: 'shaper' })
    expect(rateCap(target(16, EvseClients.loadsharing.id), 32)).toEqual({ amps: 16, client: 'loadsharing' })
  })
  it('is null when the cap is at or above the requested rate', () => {
    expect(rateCap(target(32, EvseClients.shaper.id), 32)).toBeNull()
    expect(rateCap(target(40, EvseClients.shaper.id), 32)).toBeNull()
  })
  it('is null when no client caps the current', () => {
    expect(rateCap({ properties: { charge_current: 32 }, claims: { state: 1 } }, 32)).toBeNull()
    expect(rateCap(null, 32)).toBeNull()
  })
})

describe('rateRange', () => {
  const config = { min_current_hard: 6, max_current_soft: 32, max_current_hard: 48 }
  it('runs to the hardware max on firmware that applies an override above the default', () => {
    expect(rateRange(config, true)).toEqual({ min: 6, max: 48, default: 32 })
  })
  it('stops at the default current on firmware that caps every claim there', () => {
    expect(rateRange(config, false)).toEqual({ min: 6, max: 32, default: 32 })
  })
  it('stops at the default until the hardware max has been read', () => {
    expect(rateRange({ max_current_soft: 32, max_current_hard: 0 }, true)).toEqual({ min: 6, max: 32, default: 32 })
  })
  it('falls back to the hardware max when no default is set', () => {
    expect(rateRange({ max_current_hard: 40 }, false)).toEqual({ min: 6, max: 40, default: 40 })
  })
})

describe('rateView', () => {
  const range = { min: 6, max: 40, default: 16 }
  const claim = (charge_current, client, extra = {}) => ({
    properties: { charge_current, ...extra.properties },
    claims: { charge_current: client, ...extra.claims },
  })
  it('shows the default when no client sets a rate', () => {
    expect(rateView({ properties: {}, claims: {} }, 16, range)).toEqual({ amps: 16, cap: null })
    expect(rateView(null, undefined, range)).toEqual({ amps: 16, cap: null })
  })
  it('shows a manual override above the default', () => {
    expect(rateView(claim(40, EvseClients.manual.id), 40, range).amps).toBe(40)
  })
  it('shows the applied pilot when the controller holds a manual override lower', () => {
    expect(rateView(claim(40, EvseClients.manual.id), 16, range).amps).toBe(16)
  })
  it('shows the applied pilot when another claim asks for more than the default', () => {
    expect(rateView(claim(40, EvseClients.timer.id), 16, range).amps).toBe(16)
  })
  it('holds another claim to the default when no pilot is reported', () => {
    expect(rateView(claim(40, EvseClients.timer.id), 0, range).amps).toBe(16)
  })
  it('keeps the chosen rate and names the client when one caps the current', () => {
    const capped = claim(32, EvseClients.manual.id, {
      properties: { max_current: 24 },
      claims: { max_current: EvseClients.shaper.id },
    })
    expect(rateView(capped, 24, range)).toEqual({ amps: 32, cap: { amps: 24, client: 'shaper' } })
  })
})
