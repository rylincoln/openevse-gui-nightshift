/** The charge rate control: its range, the rate it shows, and who is holding it down. Pure. */
import type { ClaimsTargetModel } from '../stores/claims_target'
import type { Config } from '../api/device'
import { clientid2name, hardMaxCurrent } from '../utils'
import { EvseClients } from '../vars'
import { defaultCurrent } from '../config/defaultCurrent'

export interface RateCap {
  /** The capped current, in amps. */
  amps: number
  /** EvseClients key of the client setting the cap. */
  client: string
}

/**
 * The firmware advertises the lowest of maximum current, the winning
 * current cap and the charge rate (EvseManager::setTargetState). A cap below
 * the requested rate is what the owner needs named: "Load shaper limits it
 * to 24 A".
 */
export function rateCap(target: ClaimsTargetModel | null | undefined, requested: number): RateCap | null {
  const amps = target?.properties?.max_current
  const client = target?.claims?.max_current
  if (typeof amps !== 'number' || !client || amps >= requested) return null
  return { amps, client: clientid2name(client) }
}

export interface RateRange {
  min: number
  /** How far the rate control runs. */
  max: number
  /** The rate when no client sets one: the default current (config.default_current). */
  default: number
}

/**
 * The range of the rate control. It sets a temporary override, so it runs to
 * the hardware ceiling, not to the default current (default_current, the
 * boot default set in Charge Manager), and choosing a rate never changes
 * that default (#1403). The firmware applies an override above the default
 * as a volatile pilot. Until it has read the hardware ceiling (0, see
 * hardMaxCurrent) the control stops at the default instead.
 *
 * Older firmware caps every claim at the default, so there the control keeps
 * stopping at it. There is no capability flag: `aboveDefault` is
 * scheduleReportsEnabled(), since the firmware that applies an override above
 * the default is the firmware that reports the rule on/off flag on its timers.
 */
export function rateRange(
  config: Pick<Partial<Config>, 'min_current_hard' | 'max_current_hard' | 'default_current' | 'max_current_soft'> | undefined,
  aboveDefault: boolean,
): RateRange {
  const soft = defaultCurrent(config)
  const hard = hardMaxCurrent(config, soft ?? 48)
  const max = aboveDefault ? hard : Math.min(soft ?? Infinity, hard)
  return { min: config?.min_current_hard ?? 6, max, default: Math.min(soft ?? max, max) }
}

export interface RateView {
  /** The rate the control shows, in amps. */
  amps: number
  /** The client capping the current below that rate, if one does. */
  cap: RateCap | null
}

/**
 * The rate the control shows. A manual override (the control's own) may sit
 * above the default, up to the hardware max. Any other claim's charge current
 * is what the firmware was asked for, not what it applied (a schedule rule
 * without its own current asks for the hardware max and is held at the
 * default), so the pilot it actually set is shown.
 *
 * A manual override is stored as requested, too: a controller older than
 * D9.4.2 holds it at its saved value, so the pilot is shown when it is lower.
 * The exception is a pilot held down by a named client (load shaper, load
 * sharing): then the chosen rate stays on the control and the cap is named
 * beside it, so the owner sees both what they asked for and why they get less.
 */
export function rateView(
  target: ClaimsTargetModel | null | undefined,
  pilot: number | undefined,
  range: RateRange,
): RateView {
  const asked = target?.properties?.charge_current
  if (!asked) return { amps: range.default, cap: rateCap(target, range.default) }
  const manual = target?.claims?.charge_current === EvseClients.manual.id
  const requested = Math.min(asked, manual ? range.max : range.default)
  const cap = rateCap(target, requested)
  if (cap) return { amps: requested, cap }
  const applied = Number(pilot)
  if (!(applied > 0)) return { amps: requested, cap: null }
  return { amps: Math.min(manual ? requested : range.max, applied), cap: null }
}
