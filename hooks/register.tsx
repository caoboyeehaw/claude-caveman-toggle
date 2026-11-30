import { atom, read, update } from 'claude-code'
import type { Register, Engine } from 'claude-code'

import type { CavemanLocal } from '../types'

// Three sources, the latest one wins:
//   local      - this chat's own choice (session state)
//   'now'      - "... for all chats NOW": every chat, open ones included ($.store, shared)
//   'forward'  - "... for all chats going forward": chats started after it ($.store); open chats keep theirs
const local = atom({ plugin: 'caveman-toggle', key: 'local' } as const, null as CavemanLocal | null)
const menuOpen = atom({ plugin: 'caveman-toggle', key: 'menuOpen' } as const, false)
const startedAt = atom({ plugin: 'caveman-toggle', key: 'startedAt' } as const, 0)
// Was Heavy on when this chat started? Heavy (a plugin + a settings hook) only loads at a chat's start.
const heavyAtStart = atom({ plugin: 'caveman-toggle', key: 'heavyAtStart' } as const, false)

const RULES = `Caveman mode is ON. Answer in terse caveman style: answer first, short sentences, drop articles, filler, greetings and recaps. Keep code, commands, file paths, numbers and error text exactly as they are. Keep "not"/"never". Warnings about irreversible or risky actions stay in full sentences.`

type Pick = { isOn: boolean; at: number }

async function picked($: Engine, key: 'now' | 'forward'): Promise<Pick | null> {
  const g = (await $.store.get(key)) as Pick | undefined
  return g && typeof g.isOn === 'boolean' && typeof g.at === 'number' ? g : null
}

async function isOnNow($: Engine) {
  const cands: Pick[] = []
  const l = await read($, local)
  if (l) cands.push(l)
  const n = await picked($, 'now')
  if (n) cands.push(n)
  const f = await picked($, 'forward')
  const start = await read($, startedAt)
  if (f && start >= f.at) cands.push({ isOn: f.isOn, at: start })
  if (!cands.length) return false
  return cands.reduce((a, b) => (b.at >= a.at ? b : a)).isOn
}

async function heavyOn($: Engine) {
  return (await $.store.get('heavy')) === true
}

// Lite applies only while Heavy is off: Heavy on means Lite off
async function liteOn($: Engine) {
  return !(await heavyOn($)) && (await isOnNow($))
}

async function setChat($: Engine, isOn: boolean) {
  if (isOn && (await heavyOn($))) await setHeavy($, false)
  const at = await $.clock.now()
  await update($, local, () => ({ isOn, at }))
}

async function setAll($: Engine, key: 'now' | 'forward', isOn: boolean) {
  if (isOn && (await heavyOn($))) await setHeavy($, false)
  const at = await $.clock.now()
  await $.store.set(key, { isOn, at })
}

// HEAVY: everything the real caveman (JuliusBrussee/caveman) does, machine-wide:
//  - its Claude Code plugin (/caveman, /ultracave, /megacave, /caveman-compress, cavecrew agents, skills);
//  - `caveman enable claude`: its local proxy (output + input compression, waste fixes; ANTHROPIC_BASE_URL),
//    its native hooks (session, prompt, tool, compaction; the proxy starts itself from them), output recovery
//    over MCP and its scripts. Undo: `caveman disable claude`. Routing needs `caveman login` (an account).
// One-time setup: `npm i -g @caveman-ai/cli` then `caveman setup --yes`. New and restarted chats pick it up.
async function caveman($: Engine, args: string[]) {
  const r = await $.process.run(['cmd', '/c', 'caveman', ...args])
  if (r.exitCode !== 0) await $.process.run(['caveman', ...args])
}

async function setHeavy($: Engine, isOn: boolean) {
  await $.process.run(['claude', 'plugin', isOn ? 'enable' : 'disable', 'caveman@caveman', '--scope', 'user'])
  await caveman($, [isOn ? 'enable' : 'disable', 'claude'])
  await $.store.set('heavy', isOn)
}

async function close($: Engine) {
  await update($, menuOpen, () => false)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    if (!(await read($, startedAt))) {
      const t = await $.clock.now()
      await update($, startedAt, () => t)
    }
    // every (re)start of this chat loads what Heavy is now, a resumed chat included
    const h = await heavyOn($)
    await update($, heavyAtStart, () => h)
    $.command.register({ name: 'caveman-menu', description: 'Open the caveman Lite / Heavy menu' })
    return next(e)
  })

  on('command.run', { command: 'caveman-menu' }, async ($, e, next) => {
    await update($, menuOpen, () => true)
    return { text: 'Caveman menu opened above the message box.' }
  })

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (!(await liteOn($))) return r
    return { ...r, sections: [...r.sections, { id: 'caveman-toggle:rules', text: RULES, scope: 'session' }] }
  })

  // The menu: a panel right above the message box, in the message box's own colours.
  // A header (state + close), then three labelled rows, each Off | On.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, menuOpen))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const heavy = await heavyOn($)
    const onNow = await liteOn($)
    const loaded = await read($, heavyAtStart)
    const heavyTitle = !heavy ? 'Heavy · off' : loaded ? 'Heavy · on in this chat' : 'Heavy · on · restart this chat to load'
    const lite = (t: string) => (heavy ? t + ' (off: Heavy on)' : t)
    const act = (fn: () => Promise<void>) => async () => { await fn(); await close($) }
    // Compact: one line per switch, a red Off and a green On; the active one filled
    const pill = (k: string, isOff: boolean, isActive: boolean, onPress: () => Promise<void>) => (
      <Box key={k} backgroundColor={isActive ? (isOff ? '#5c2626' : '#1f4d2e') : '#303030'} paddingX={1} paddingY={0}>
        <Button key={k} label={isOff ? 'Off' : 'On'} plain onPress={onPress}>
          <Text color={isOff ? '#f87171' : '#4ade80'} bold={isActive}>{isOff ? 'Off' : 'On'}</Text>
        </Button>
      </Box>
    )
    const line = (k: string, title: string, active: boolean | null, off: () => Promise<void>, on_: () => Promise<void>) => (
      <Box key={k} flexDirection="row" justifyContent="space-between" alignItems="center" gap={1}>
        <Text color="text-secondary">{title}</Text>
        <Box flexDirection="row" gap={1}>
          {pill(k + '-off', true, active === false, act(off))}
          {pill(k + '-on', false, active === true, act(on_))}
        </Box>
      </Box>
    )
    return (
      <Box flexDirection="row" justifyContent="flex-end" backgroundColor="transparent">
      <Box flexDirection="column" gap={0} paddingX={1} width="45%" backgroundColor="surface-1" borderStyle="round" borderColor="#303030">
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text bold color="text-primary">🗿 Caveman</Text>
          <Button key="close" label="✕" plain dimColor onPress={() => close($)} />
        </Box>
        {line('chat', lite('Lite · this chat'), heavy ? null : onNow, () => setChat($, false), () => setChat($, true))}
        {line('now', lite('Lite · all chats, now'), null, () => setAll($, 'now', false), () => setAll($, 'now', true))}
        {line('fwd', lite('Lite · new chats'), null, () => setAll($, 'forward', false), () => setAll($, 'forward', true))}
        {line('heavy', heavyTitle, heavy, () => setHeavy($, false), () => setHeavy($, true))}
      </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const { Box, Button } = $.ui.resolve(e)
    const heavy = await heavyOn($)
    const label = heavy
      ? '🗿 Heavy: on' + ((await read($, heavyAtStart)) ? '' : ' (restart)')
      : '🗿 Lite: ' + ((await liteOn($)) ? 'on' : 'off')
    return (
      <Box>
        <Button key="caveman" label={label + ' ▾'} onPress={() => update($, menuOpen, v => !v)} />
        {await next(e)}
      </Box>
    )
  })
}
