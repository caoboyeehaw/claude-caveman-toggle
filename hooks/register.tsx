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

async function setChat($: Engine, isOn: boolean) {
  const at = await $.clock.now()
  await update($, local, () => ({ isOn, at }))
}

async function setAll($: Engine, key: 'now' | 'forward', isOn: boolean) {
  const at = await $.clock.now()
  await $.store.set(key, { isOn, at })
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
    $.command.register({ name: 'caveman', description: 'Open the caveman menu (this chat / all chats)' })
    return next(e)
  })

  on('command.run', { name: 'caveman' }, async ($, e, next) => {
    await update($, menuOpen, () => true)
    return { text: 'Caveman menu opened above the message box.' }
  })

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (!(await isOnNow($))) return r
    return { ...r, sections: [...r.sections, { id: 'caveman-toggle:rules', text: RULES, scope: 'session' }] }
  })

  // The menu: a panel right above the message box, in the message box's own colours.
  // A header (state + close), then three labelled rows, each Off | On.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, menuOpen))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const onNow = await isOnNow($)
    const act = (fn: () => Promise<void>) => async () => { await fn(); await close($) }
    // A quiet segmented Off | On pair, same size on every row; the active side in the accent colour
    const seg = (k: string, label: string, isActive: boolean, onPress: () => Promise<void>) => (
      <Box key={k} width={56} justifyContent="center">
        <Button key={k} label={label} plain dimColor={!isActive} onPress={onPress}>
          <Text color={isActive ? 'text-accent' : 'text-secondary'} bold={isActive}>{label}</Text>
        </Button>
      </Box>
    )
    const row = (title: string, hint: string, k: string, off: () => Promise<void>, on_: () => Promise<void>, mark?: boolean) => (
      <Box key={k} flexDirection="row" justifyContent="space-between" paddingY={1}>
        <Box flexDirection="column">
          <Text color="text-primary">{title}</Text>
          <Text color="text-muted">{hint}</Text>
        </Box>
        <Box flexDirection="row" borderStyle="round" borderColor="border">
          {seg(k + '-off', 'Off', !!mark && !onNow, act(off))}
          {seg(k + '-on', 'On', !!mark && onNow, act(on_))}
        </Box>
      </Box>
    )
    return (
      <Box flexDirection="column" paddingX={2} paddingY={1} backgroundColor="surface-1" borderStyle="round" borderColor="border">
        <Box flexDirection="row" justifyContent="space-between">
          <Text color="text-primary" bold>🗿 Caveman <Text color={onNow ? 'text-accent' : 'text-muted'}>· {onNow ? 'on' : 'off'} in this chat</Text></Text>
          <Button key="close" label="✕" plain dimColor onPress={() => close($)} />
        </Box>
        {row('This chat', 'Only this conversation', 'chat', () => setChat($, false), () => setChat($, true), true)}
        {row('All chats · now', 'Every chat, open ones included', 'now', () => setAll($, 'now', false), () => setAll($, 'now', true))}
        {row('All chats · going forward', 'New chats only; open chats keep theirs', 'fwd', () => setAll($, 'forward', false), () => setAll($, 'forward', true))}
      </Box>
    )
  })

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const { Box, Button } = $.ui.resolve(e)
    const onNow = await isOnNow($)
    return (
      <Box>
        <Button key="caveman" label={onNow ? '🗿 Caveman: on ▾' : '🗿 Caveman: off ▾'} onPress={() => update($, menuOpen, v => !v)} />
        {await next(e)}
      </Box>
    )
  })
}
