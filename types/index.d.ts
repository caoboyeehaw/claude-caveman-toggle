declare module 'claude-code' {
  interface PluginState {
    'caveman-toggle': { local: CavemanLocal | null }
  }
}
export type CavemanLocal = { isOn: boolean; at: number }
