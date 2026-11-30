import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface as Engine } from 'claude-code'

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
// What Heavy's setup is doing right now ('' = idle), shown in the menu
const busy = atom({ plugin: 'caveman-toggle', key: 'busy' } as const, '')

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
// One-time setup (npm CLI, `caveman setup`, its marketplace + plugin) runs by itself the first time Heavy is
// turned on, after one confirmation. New and restarted chats pick Heavy up.

type Ran = { ok: boolean; out: string }

// Runs a command (Windows: through cmd /c first, so npm.cmd / caveman.cmd resolve); never throws
async function sh($: Engine, argv: string[], timeoutMs = 120_000): Promise<Ran> {
  for (const a of [['cmd', '/c', ...argv], argv]) {
    try {
      const r = await $.process.run(a, { timeoutMs })
      return { ok: r.exitCode === 0, out: (r.stdout + '\n' + r.stderr).trim() }
    } catch {
      // this form could not start (no cmd on macOS / Linux, or not on PATH): try the next
    }
  }
  return { ok: false, out: argv[0] + ' could not start' }
}

async function step($: Engine, text: string) {
  await update($, busy, () => text)
  $.ui.status('🗿 ' + text)
}

// The CLI is there when npm lists it globally (does not depend on the CLI's own flags)
async function cliInstalled($: Engine) {
  return (await sh($, ['npm', 'ls', '-g', '@caveman-ai/cli', '--depth=0'])).ok
}

// 0.10.x wrote its own Bash shrink-hook entry into ~/.claude/settings.json (pointing at the CLI's index.js).
// Later versions leave hooks to `caveman enable / disable claude`, so that old entry is removed on every switch:
// left behind, it runs on every Bash call (and fails while the CLI is not installed).
async function dropLegacyHook($: Engine) {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) || ((await $.env.get('USERPROFILE')) || (await $.env.get('HOME')) || '') + '/.claude'
  const file = dir + '/settings.json'
  let text: string
  try {
    text = await $.fs.read(file)
  } catch {
    return
  }
  let s: { hooks?: { PreToolUse?: unknown[] } }
  try {
    s = JSON.parse(text)
  } catch {
    return // not valid JSON: leave the file alone
  }
  const pre = s.hooks?.PreToolUse
  if (!Array.isArray(pre)) return
  const isLegacy = (h: unknown) => { const j = JSON.stringify(h); return j.includes('@caveman-ai/cli/dist/index.js') && j.includes('shrink-hook') }
  const kept = pre.filter(h => !isLegacy(h))
  if (kept.length === pre.length) return
  s.hooks!.PreToolUse = kept
  await $.fs.write(file, JSON.stringify(s, null, 2) + '\n')
}

// Installs whatever Heavy still needs; true when everything is in place
async function ensureHeavyReady($: Engine): Promise<boolean> {
  const hasCli = await cliInstalled($)
  const plugins = (await sh($, ['claude', 'plugin', 'list'])).out
  const hasPlugin = plugins.includes('caveman@caveman')
  const isSetUp = (await $.store.get('setupDone')) === true
  if (hasCli && hasPlugin && isSetUp) return true

  const missing = [!hasCli && 'the caveman CLI (npm i -g @caveman-ai/cli)', !isSetUp && 'caveman setup', !hasPlugin && 'the caveman@caveman Claude plugin'].filter(Boolean).join(', ')
  let pick = ''
  try {
    pick = await $.ui.ask(`Heavy needs ${missing}. Heavy also routes Claude's traffic through caveman's local proxy. Install now?`, ['Install and turn on', 'Cancel'])
  } catch {
    return false
  }
  if (pick !== 'Install and turn on') return false

  const fail = async (what: string, r: Ran) => {
    await step($, '')
    $.ui.toast(`Caveman Heavy: ${what} failed - ${r.out.split('\n').slice(-2).join(' ').slice(0, 200)}`)
    return false
  }
  if (!hasCli) {
    await step($, 'installing the caveman CLI (npm)…')
    const r = await sh($, ['npm', 'i', '-g', '@caveman-ai/cli'], 600_000)
    if (!r.ok || !(await cliInstalled($))) return fail('npm i -g @caveman-ai/cli', r)
  }
  if (!isSetUp) {
    await step($, 'running caveman setup…')
    const r = await sh($, ['caveman', 'setup', '--yes'], 600_000)
    if (!r.ok) return fail('caveman setup --yes', r)
    await $.store.set('setupDone', true)
  }
  if (!hasPlugin) {
    await step($, 'adding the caveman marketplace…')
    const markets = (await sh($, ['claude', 'plugin', 'marketplace', 'list'])).out
    if (!/\bcaveman\b(?!-toggle)/.test(markets)) {
      const m = await sh($, ['claude', 'plugin', 'marketplace', 'add', 'JuliusBrussee/caveman'], 300_000)
      if (!m.ok && !/already/i.test(m.out)) return fail('claude plugin marketplace add JuliusBrussee/caveman', m)
    }
    await step($, 'installing the caveman Claude plugin…')
    const p = await sh($, ['claude', 'plugin', 'install', 'caveman@caveman', '--scope', 'user'], 300_000)
    if (!p.ok && !/already/i.test(p.out)) return fail('claude plugin install caveman@caveman', p)
  }
  await step($, '')
  return true
}

async function setHeavy($: Engine, isOn: boolean) {
  if (isOn) {
    if (!(await ensureHeavyReady($))) return
    await step($, 'turning Heavy on…')
    await dropLegacyHook($)
    await sh($, ['claude', 'plugin', 'enable', 'caveman@caveman', '--scope', 'user'])
    const r = await sh($, ['caveman', 'enable', 'claude'], 300_000)
    await step($, '')
    if (!r.ok) {
      $.ui.toast('Caveman Heavy: caveman enable claude failed - ' + r.out.slice(-200))
      return
    }
    await $.store.set('heavy', true)
    $.ui.toast('Caveman Heavy is on. Restart open chats to load it.')
    return
  }
  await step($, 'turning Heavy off…')
  await sh($, ['claude', 'plugin', 'disable', 'caveman@caveman', '--scope', 'user'])
  if (await cliInstalled($)) await sh($, ['caveman', 'disable', 'claude'], 300_000)
  await dropLegacyHook($)
  await step($, '')
  await $.store.set('heavy', false)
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
    const working = await read($, busy)
    const heavyTitle = working ? 'Heavy · ' + working : !heavy ? 'Heavy · off' : loaded ? 'Heavy · on in this chat' : 'Heavy · on · restart this chat to load'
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
