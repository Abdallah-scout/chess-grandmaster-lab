import { create } from 'zustand'

interface PromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export const useInstall = create<{ offer: PromptEvent | null; installed: boolean }>(() => ({ offer: null, installed: false }))

export function watchInstall() {
  useInstall.setState({ installed: standalone() })
  // The browser offers this once, early, so it has to be kept until the button is pressed.
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useInstall.setState({ offer: e as PromptEvent }) })
  addEventListener('appinstalled', () => useInstall.setState({ offer: null, installed: true }))
  // Asks the browser not to clear training data when storage runs low. Firefox would open a question at once, so it is left out.
  if (!/firefox/i.test(navigator.userAgent)) void navigator.storage?.persist?.().catch(() => false)
}
export async function install() {
  const { offer } = useInstall.getState()
  if (!offer) return
  await offer.prompt(); await offer.userChoice
  useInstall.setState({ offer: null })
}
