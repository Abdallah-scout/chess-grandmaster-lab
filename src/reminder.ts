import { tr } from './i18n'
import { db, dayOf } from './db/db'
import { useApp } from './state'

export type ReminderState = NotificationPermission | 'unsupported'
export const reminderState = (): ReminderState => ('Notification' in window ? Notification.permission : 'unsupported')
export const askPermission = async (): Promise<ReminderState> => ('Notification' in window ? Notification.requestPermission() : 'unsupported')

/** Is it time for today's reminder? Only once a day, only after the chosen time, only without training today. */
export const isDue = (time: string, now: Date, lastShown: string | null, trainedSeconds: number) => {
  if (!/^\d\d:\d\d$/.test(time) || lastShown === dayOf(now) || trainedSeconds >= 300) return false
  const [h, m] = time.split(':').map(Number)
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m
}
export function startReminder() {
  const look = async () => {
    const { reminder } = useApp.getState().settings
    if (!reminder || reminderState() !== 'granted') return
    const today = dayOf(), secs = (await db.time.where('day').equals(today).toArray()).reduce((n, t) => n + t.seconds, 0)
    if (!isDue(reminder, new Date(), localStorage.getItem('gml-reminded'), secs)) return
    localStorage.setItem('gml-reminded', today)
    const plan = await db.plans.get(today), body = plan?.blocks[0] ? tr`First on today’s plan: ${plan.blocks[0].title}.` : tr`Today’s plan is waiting.`
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(tr`Time to train`, { body, icon: '/icon-192.png' }); else new Notification(tr`Time to train`, { body, icon: '/icon-192.png' })
  }
  const t = setInterval(() => void look().catch(console.error), 60_000)
  void look().catch(console.error)
  return () => clearInterval(t)
}
