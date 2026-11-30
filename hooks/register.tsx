import { atom, read, update } from 'claude-code'
import type { Register, Engine } from 'claude-code'

const isOn = atom({ plugin: 'caveman-toggle', key: 'isOn' } as const, false)

const RULES = `Caveman mode is ON. Answer in terse caveman style: answer first, short sentences, drop articles, filler, greetings and recaps. Keep code, commands, file paths, numbers and error text exactly as they are. Keep "not"/"never". Warnings about irreversible or risky actions stay in full sentences.`

async function toggle($: Engine) {
  const now = !(await read($, isOn))
  await update($, isOn, () => now)
  $.ui.toast(now ? '🗿 Caveman on' : 'Caveman off')
  return now
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    $.command.register({ name: 'caveman', description: 'Toggle terse caveman-style answers' })
    return next(e)
  })

  on('command.run', { name: 'caveman' }, async ($, e, next) => {
    const now = await toggle($)
    return { text: now ? 'Caveman mode on.' : 'Caveman mode off.' }
  })

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (!(await read($, isOn))) return r
    return { ...r, sections: [...r.sections, { id: 'caveman-toggle:rules', text: RULES, scope: 'session' }] }
  })

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const { Box, Button } = $.ui.resolve(e)
    const on_ = await read($, isOn)
    return (
      <Box>
        <Button key="caveman" label={on_ ? '🗿 Caveman: on' : '🗿 Caveman: off'} onPress={() => toggle($)} />
        {await next(e)}
      </Box>
    )
  })
}
