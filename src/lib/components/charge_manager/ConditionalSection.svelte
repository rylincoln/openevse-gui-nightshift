<script lang="ts">
  import { _ } from 'svelte-i18n'
  import RuleCard from './RuleCard.svelte'
  import WeekStrip from './WeekStrip.svelte'
  import type { Rule } from '../../charge_manager/rules'
  import type { WeekDay } from '../../charge_manager/week'

  interface Props {
    rules?: Rule[]
    // The week as the schedule runs it, and the charger's own "now"
    week?: WeekDay[]
    now?: { day: string; minutes: number } | null
    removingId?: string | null
    // firmware's currently-active schedule event id
    activeEventId?: number | null
    busy?: boolean
    // called with rule object
    onedit?: (rule: Rule) => void
    // called with rule object
    ondelete?: (rule: Rule) => void
    // called with the rule and its new on/off value
    onenabledchange?: (rule: Rule, enabled: boolean) => void
  }
  let {
    rules = [],
    week = [],
    now = null,
    removingId = null,
    activeEventId = null,
    busy = false,
    onedit = () => {},
    ondelete = () => {},
    onenabledchange = () => {},
  }: Props = $props()
</script>

<div class="mb-4">
  <div class="mb-2 flex items-baseline justify-between">
    <h2 class="section-title">
      {$_('charge_manager.conditional_section')}
    </h2>
  </div>

  {#if rules.length === 0}
    <p class="text-sm text-text-dim">{$_('charge_manager.conditional_empty')}</p>
  {:else}
    {#if week.length}
      <WeekStrip {week} {now} />
    {/if}
    {#each rules as rule (rule.id)}
      <RuleCard
        {rule}
        active={activeEventId != null && rule.enabled !== false && rule._startEventId === activeEventId}
        removing={removingId === rule.id}
        disabled={busy}
        onedit={() => onedit(rule)}
        ondelete={() => ondelete(rule)}
        onenabledchange={(on) => onenabledchange(rule, on)}
      />
    {/each}
  {/if}
</div>
