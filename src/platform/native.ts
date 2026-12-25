import { App } from '@capacitor/app'
import { Preferences } from '@capacitor/preferences'
import type { Native } from './host'

/** Só é baixado dentro do app Android. */
export const capacitorNative: Native = {
  storage: {
    get: async (key) => (await Preferences.get({ key })).value,
    set: (key, value) => Preferences.set({ key, value }),
    remove: (key) => Preferences.remove({ key }),
  },
  onBack: (fn) => void App.addListener('backButton', fn),
  minimize: () => void App.minimizeApp(),
}
