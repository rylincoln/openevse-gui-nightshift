import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/svelte'

vi.mock('svelte-i18n', () => {
  const t = (k) => k
  t.subscribe = (fn) => { fn(t); return () => {} }
  const locale = { subscribe: (fn) => { fn('en'); return () => {} } }
  return { _: t, locale }
})

import RuleModal from '../RuleModal.svelte'

const scheduled = {
  alwaysOn: false, action: 'charge', days: ['monday'], startTime: '08:00', stopTime: null,
  chargeCurrent: null, limit: null, _startEventId: null, _stopEventId: null,
}
// jsdom has no `inert`, so Svelte's property write doesn't reflect to the
// attribute there; look for the property on an ancestor instead.
const inInert = (el) => {
  for (let n = el; n; n = n.parentElement) if (n.inert === true) return true
  return false
}
const describedBy = (el) =>
  (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent?.trim())

describe('RuleModal', () => {
  it('titles a rule started from Add rule as new, and an existing one as an edit', () => {
    // Always-active features from the picker already carry their global_ id.
    const fresh = render(RuleModal, { props: { open: true, isNew: true, rule: { ...scheduled, id: 'global_rfid' } } })
    expect(fresh.getByRole('heading', { name: 'charge_manager.rule_new_title' })).toBeInTheDocument()
    fresh.unmount()
    const saved = render(RuleModal, { props: { open: true, rule: { ...scheduled, id: 'r_1' } } })
    expect(saved.getByRole('heading', { name: 'charge_manager.rule_edit_title' })).toBeInTheDocument()
  })

  it('takes the schedule out of reach while the rule is always active', () => {
    const { getByRole } = render(RuleModal, { props: { open: true, rule: null } })
    const days = getByRole('group', { name: 'charge_manager.rule_days', hidden: true })
    expect(inInert(days)).toBe(true)
  })

  it('leaves the schedule usable for a scheduled rule', () => {
    const { getByRole } = render(RuleModal, { props: { open: true, rule: scheduled } })
    expect(inInert(getByRole('group', { name: 'charge_manager.rule_days' }))).toBe(false)
  })

  it('names the action and limit selects', () => {
    const { getByRole } = render(RuleModal, { props: { open: true, rule: scheduled } })
    expect(getByRole('combobox', { name: 'charge_manager.rule_action' })).toBeInTheDocument()
    expect(getByRole('combobox', { name: 'charge_manager.rule_limit' })).toBeInTheDocument()
  })

  it('ties the no-day error to the day buttons', async () => {
    const { getByRole } = render(RuleModal, { props: { open: true, rule: { ...scheduled, days: [] } } })
    await fireEvent.click(getByRole('button', { name: 'charge_manager.rule_save' }))
    const days = getByRole('group', { name: 'charge_manager.rule_days' })
    expect(describedBy(days)).toContain('charge_manager.rule_error_no_day')
    expect(getByRole('alert')).toHaveTextContent('charge_manager.rule_error_no_day')
  })

  it('ties the same-time error to the stop time', async () => {
    const { getByRole, getByLabelText } = render(RuleModal, {
      props: { open: true, rule: { ...scheduled, startTime: '08:00', stopTime: '08:00' } },
    })
    await fireEvent.click(getByRole('button', { name: 'charge_manager.rule_save' }))
    const stop = getByLabelText(/charge_manager\.rule_stop_time/)
    expect(stop).toHaveAttribute('aria-invalid', 'true')
    expect(describedBy(stop)).toContain('charge_manager.rule_error_same_time')
  })

  it('ties the missing-limit error to the limit select', async () => {
    const { getByRole } = render(RuleModal, { props: { open: true, rule: null } })
    await fireEvent.click(getByRole('button', { name: 'charge_manager.rule_save' }))
    const limit = getByRole('combobox', { name: 'charge_manager.rule_limit' })
    expect(limit).toHaveAttribute('aria-invalid', 'true')
    expect(describedBy(limit)).toContain('charge_manager.rule_error_no_limit')
  })
})

const rebootRule = {
  id: 'r_7', alwaysOn: false, action: 'reboot',
  days: ['sunday'], startTime: '03:00', stopTime: null,
  chargeCurrent: null, limit: null, _startEventId: 7, _stopEventId: null,
}

const stopCheckbox = (container) =>
  [...container.querySelectorAll('input[type="checkbox"]')]
    .find((el) => el.closest('label')?.textContent.includes('charge_manager.rule_set_stop_time'))

const rebootOption = (container) => container.querySelector('option[value="reboot"]')

describe('RuleModal — Reboot Station', () => {
  it('greys out the stop time and hides the limit for a reboot rule', () => {
    const { container, getByText, queryByText } = render(RuleModal, {
      props: { open: true, rule: rebootRule, rebootAvailable: true },
    })
    expect(stopCheckbox(container).disabled).toBe(true)
    expect(stopCheckbox(container).closest('div').className).toContain('opacity-40')
    expect(getByText('charge_manager.rule_reboot_note')).toBeInTheDocument()
    expect(queryByText('charge_manager.rule_limit')).not.toBeInTheDocument()
  })

  it('saves a reboot rule without a stop time even if one was set before', async () => {
    const onsave = vi.fn()
    const { getByText } = render(RuleModal, {
      props: { open: true, rule: { ...rebootRule, stopTime: '05:00' }, rebootAvailable: true, onsave },
    })
    await fireEvent.click(getByText('charge_manager.rule_save'))
    expect(onsave).toHaveBeenCalledTimes(1)
    expect(onsave.mock.calls[0][0]).toMatchObject({ action: 'reboot', startTime: '03:00', stopTime: null, limit: null })
  })

  it('offers Reboot Station only when the firmware supports it', () => {
    const newRule = { ...rebootRule, action: 'charge', _startEventId: null }
    const supported = render(RuleModal, { props: { open: true, rule: newRule, rebootAvailable: true } })
    expect(rebootOption(supported.container).disabled).toBe(false)
    supported.unmount()

    const unsupported = render(RuleModal, { props: { open: true, rule: newRule, rebootAvailable: false } })
    expect(rebootOption(unsupported.container).disabled).toBe(true)
  })

  it('leaves the stop time usable for other actions', () => {
    const { container } = render(RuleModal, {
      props: { open: true, rule: { ...rebootRule, action: 'charge' }, rebootAvailable: true },
    })
    expect(stopCheckbox(container).disabled).toBe(false)
  })
})
