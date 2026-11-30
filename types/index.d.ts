declare module 'claude-code' {
  interface PluginState {
    'caveman-toggle': { local: CavemanLocal | null; menuOpen: boolean; startedAt: number; heavyAtStart: boolean; busy: string }
  }
}
export type CavemanLocal = { isOn: boolean; at: number }
