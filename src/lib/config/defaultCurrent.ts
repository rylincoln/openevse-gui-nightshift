// src/lib/config/defaultCurrent.ts
// No imports: shared by the config store and the pure dashboard/monitoring
// helpers.

/** The two names the default current has had on /config. */
interface DefaultCurrentSource {
  default_current?: number
  max_current_soft?: number
}

/**
 * The default (boot) current from a /config object: `default_current`, or
 * `max_current_soft` from firmware before openevse_esp32_firmware#1412. It is
 * the current the station starts at (saved to the controller with `$SC amps`),
 * not a ceiling; the ceiling is max_current_hard (see hardMaxCurrent).
 */
export function defaultCurrent(config: DefaultCurrentSource | null | undefined): number | undefined
export function defaultCurrent<F>(config: DefaultCurrentSource | null | undefined, fallback: F): number | F
export function defaultCurrent<F>(config: DefaultCurrentSource | null | undefined, fallback?: F): number | F | undefined {
  return config?.default_current ?? config?.max_current_soft ?? fallback
}
