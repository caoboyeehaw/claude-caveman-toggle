declare module 'claude-code' {
  interface PluginState {
    'caveman-toggle': { local: CavemanLocal | null; menuOpen: boolean }
  }
}
export type CavemanLocal = { isOn: boolean; at: number }
