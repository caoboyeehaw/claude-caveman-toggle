declare module 'claude-code' {
  interface PluginState {
    'caveman-toggle': { isOn: boolean }
  }
}
export type CavemanState = { isOn: boolean }
