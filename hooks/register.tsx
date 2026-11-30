import { atom, read, update } from 'claude-code'
import type { Register, Engine } from 'claude-code'

import type { CavemanLocal } from '../types'

// This chat's own choice; the all-chats choice lives in $.store (shared by every session).
// Whichever was made last wins.
const local = atom({ plugin: 'caveman-toggle', key: 'local' } as const, null as CavemanLocal | null)

const menuOpen = atom({ plugin: 'caveman-toggle', key: 'menuOpen' } as const, false)

const RULES = `Caveman mode is ON. Answer in terse caveman style: answer first, short sentences, drop articles, filler, greetings and recaps. Keep code, commands, file paths, numbers and error text exactly as they are. Keep "not"/"never". Warnings about irreversible or risky actions stay in full sentences.`

type Global = { isOn: boolean; at: number }

async function globalOf($: Engine): Promise<Global | null> {
  const g = (await $.store.get('global')) as Global | undefined
  return g && typeof g.isOn === 'boolean' ? g : null
}

async function isOnNow($: Engine) {
  const l = await read($, local)
  const g = await globalOf($)
  if (l && (!g || l.at >= g.at)) return l.isOn
  return g ? g.isOn : false
}

async function toggleChat($: Engine) {
  const now = !(await isOnNow($))
  const at = await $.clock.now()
  await update($, local, () => ({ isOn: now, at }))
  return now
}

async function setChat($: Engine, isOn: boolean) {
  const at = await $.clock.now()
  await update($, local, () => ({ isOn, at }))
}

async function chooseAll($: Engine) {
  let pick: string
  try {
    pick = await $.ui.ask('Turn caveman on or off for all chats?', ['On for all chats', 'Off for all chats'])
  } catch {
    return
  }
  await applyAll($, pick)
}

async function applyAll($: Engine, pick: string) {
  if (pick !== 'On for all chats' && pick !== 'Off for all chats') return
  const isOn = pick === 'On for all chats'
  const at = await $.clock.now()
  await $.store.set('global', { isOn, at })
  await update($, local, () => ({ isOn, at }))
  await update($, menuOpen, () => false)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    $.command.register({ name: 'caveman', description: 'Toggle terse caveman-style answers in this chat' })
    $.command.register({ name: 'caveman-all', description: 'Turn caveman on or off in every chat' })
    return next(e)
  })

  on('command.run', { name: 'caveman' }, async ($, e, next) => {
    const now = await toggleChat($)
    return { text: now ? 'Caveman mode on (this chat).' : 'Caveman mode off (this chat).' }
  })

  on('command.run', { name: 'caveman-all' }, async ($, e, next) => {
    await chooseAll($)
    return { text: (await isOnNow($)) ? 'Caveman is on.' : 'Caveman is off.' }
  })

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (!(await isOnNow($))) return r
    return { ...r, sections: [...r.sections, { id: 'caveman-toggle:rules', text: RULES, scope: 'session' }] }
  })

  // The menu: a panel right above the message box, drawn in the message box's own colours
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, menuOpen))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const onNow = await isOnNow($)
    const close = () => update($, menuOpen, () => false)
    return (
      <Box flexDirection="column" gap={1} padding={1} backgroundColor="surface-2" borderStyle="round" borderColor="border">
        <Text>🗿 Caveman is {onNow ? 'on' : 'off'} in this chat</Text>
        <Box flexDirection="row" gap={1}>
          <Button key="here" label={onNow ? 'Off in this chat' : 'On in this chat'} onPress={async () => { await setChat($, !onNow); await close() }} />
          <Button key="all-on" label="On for all chats" onPress={() => applyAll($, 'On for all chats')} />
          <Button key="all-off" label="Off for all chats" onPress={() => applyAll($, 'Off for all chats')} />
          <Button key="close" label="Close" onPress={close} />
        </Box>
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
