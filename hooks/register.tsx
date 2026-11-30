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

  // The menu: a panel right above the message box, in the message box's own colours
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, menuOpen))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const onNow = await isOnNow($)
    const act = (fn: () => Promise<void>) => async () => { await fn(); await close($) }
    return (
      <Box flexDirection="column" gap={1} padding={1} backgroundColor="surface-2" borderStyle="round" borderColor="border">
        <Text>🗿 Caveman is {onNow ? 'on' : 'off'} in this chat</Text>
        <Box flexDirection="row" gap={1}>
          <Button key="chat-off" label="Off in this chat" onPress={act(() => setChat($, false))} />
          <Button key="chat-on" label="On in this chat" onPress={act(() => setChat($, true))} />
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button key="now-off" label="Off for all chats NOW" onPress={act(() => setAll($, 'now', false))} />
          <Button key="now-on" label="On for all chats NOW" onPress={act(() => setAll($, 'now', true))} />
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button key="fwd-off" label="Off for all chats going forward" onPress={act(() => setAll($, 'forward', false))} />
          <Button key="fwd-on" label="On for all chats going forward" onPress={act(() => setAll($, 'forward', true))} />
        </Box>
        <Button key="close" label="Close" onPress={() => close($)} />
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
