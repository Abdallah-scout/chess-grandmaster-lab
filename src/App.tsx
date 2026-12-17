import { tr } from './i18n'
import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { asset } from './site'
import { Icon } from './ui/icons'
import { LanguagePicker } from './ui/Language'
import { startReminder } from './reminder'
import { initAudio } from './ui/audio'
import { useApp } from './state'
import { Skeleton } from './ui/Skeleton'
import { XpBar, XpFloat, LevelUp, Unlocks } from './ui/Rewards'
import { startRewards } from './training/rewards'

initAudio() // nothing sounds before the first click or key

const P = {
  Dashboard: lazy(() => import('./pages/Dashboard')), Play: lazy(() => import('./pages/Play')), Analysis: lazy(() => import('./pages/Analysis')), Games: lazy(() => import('./pages/Games')), Review: lazy(() => import('./pages/GameReview')),
  Coach: lazy(() => import('./pages/Coach')), Tactics: lazy(() => import('./pages/Tactics')), Due: lazy(() => import('./pages/Due')), Calculation: lazy(() => import('./pages/Calculation')), Visualization: lazy(() => import('./pages/Visualization')),
  Openings: lazy(() => import('./pages/Openings')), Strategy: lazy(() => import('./pages/Strategy')), Endgames: lazy(() => import('./pages/Endgames')), Progress: lazy(() => import('./pages/Progress')), Program: lazy(() => import('./pages/Program')),
  Assessment: lazy(() => import('./pages/Assessment')), Settings: lazy(() => import('./pages/Settings')), Notes: lazy(() => import('./pages/Notes')), Install: lazy(() => import('./pages/Install')), Achievements: lazy(() => import('./pages/Achievements')),
}
const NAV: [string, [string, string][]][] = [
  [tr`Today`, [['/', tr`Dashboard`], ['/review', tr`Reviews due`], ['/program', tr`Program`]]],
  [tr`Board`, [['/play', tr`Play`], ['/analysis', tr`Analysis`], ['/games', tr`My games`], ['/coach', tr`Coach`]]],
  [tr`Academy`, [['/tactics', tr`Tactics`], ['/calculation', tr`Calculation`], ['/visualization', tr`Visualization`], ['/openings', tr`Openings`], ['/strategy', tr`Positional play`], ['/endgames', tr`Endgames`]]],
  [tr`You`, [['/progress', tr`Progress`], ['/achievements', tr`Achievements`], ['/notes', tr`Lessons`], ['/assessment', tr`Assessment`], ['/settings', tr`Settings`], ['/install', tr`Get the app`]]],
]

class Boundary extends Component<{ children: ReactNode; at: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidUpdate(p: { at: string }) { if (p.at !== this.props.at && this.state.error) this.setState({ error: null }) }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="panel stack" role="alert"><h1>{tr`This page stopped working`}</h1><p>{this.state.error.message}</p><p className="note">{tr`Your saved data is not affected.`}</p><div className="row"><button className="btn main" onClick={() => this.setState({ error: null })}>{tr`Try again`}</button><button className="btn" onClick={() => location.reload()}>{tr`Reload the app`}</button></div></div>
  }
}

function Shell() {
  const { pathname } = useLocation()
  const { ready, error, toasts, profile } = useApp()
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); const t = NAV.flatMap((n) => n[1]).find((n) => n[0] === pathname)?.[1]; document.title = t && pathname !== '/' ? tr`${t} | Chess Grandmaster Lab` : 'Chess Grandmaster Lab' }, [pathname])
  return (
    <div className="shell">
      <header className={`side${menu ? ' open' : ''}`}>
        <NavLink to="/" className="brand"><img src={asset('favicon.svg')} alt="" />{tr`Grandmaster Lab`}</NavLink>
        <XpBar />
        <nav aria-label={tr`Main`}>{NAV.map(([t, ls]) => <div key={t}><h2>{t}</h2><ul>{ls.map(([to, n]) => <li key={to}><NavLink to={to} end={to === '/'}><Icon of={to} />{n}</NavLink></li>)}</ul></div>)}</nav>
        <LanguagePicker />
      </header>
      <main id="main">
        <div className="page" key={pathname}>
        {error && <p className="feedback bad" role="alert">{tr`The local database could not be opened: ${error} Training works, but nothing will be saved. Private windows often block storage.`}</p>}
        {!ready ? <Skeleton shape="page" label={tr`Opening your training book.`} /> : (
          <Boundary at={pathname}>
            <Suspense fallback={<Skeleton shape="board" label={tr`Setting up the board.`} />}>
              <Routes>
                <Route path="/" element={profile.onboarded ? <P.Dashboard /> : <Navigate to="/assessment" replace />} />
                <Route path="/play" element={<P.Play />} /><Route path="/analysis" element={<P.Analysis />} /><Route path="/games" element={<P.Games />} /><Route path="/games/:id" element={<P.Review />} />
                <Route path="/coach" element={<P.Coach />} /><Route path="/tactics" element={<P.Tactics />} /><Route path="/review" element={<P.Due />} /><Route path="/calculation" element={<P.Calculation />} /><Route path="/visualization" element={<P.Visualization />} />
                <Route path="/openings" element={<P.Openings />} /><Route path="/strategy" element={<P.Strategy />} /><Route path="/endgames" element={<P.Endgames />} /><Route path="/progress" element={<P.Progress />} /><Route path="/program" element={<P.Program />} />
                <Route path="/assessment" element={<P.Assessment />} /><Route path="/settings" element={<P.Settings />} /><Route path="/achievements" element={<P.Achievements />} /><Route path="/notes" element={<P.Notes />} /><Route path="/install" element={<P.Install />} />
                <Route path="*" element={<div className="stack"><h1>{tr`No such page`}</h1><p>{tr`Pick a section from the menu.`}</p></div>} />
              </Routes>
            </Suspense>
          </Boundary>
        )}
        </div>
      </main>
      <nav className="bottom" aria-label={tr`Quick`}>
        <XpFloat place="bottom" /><NavLink to="/" end><Icon of="/" />{tr`Today`}</NavLink><NavLink to="/play"><Icon of="/play" />{tr`Play`}</NavLink><NavLink to="/tactics"><Icon of="/tactics" />{tr`Tactics`}</NavLink><NavLink to="/coach"><Icon of="/coach" />{tr`Coach`}</NavLink>
        <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon of={menu ? 'close' : 'more'} />{menu ? tr`Close` : tr`More`}</button>
      </nav>
      <LevelUp /><Unlocks />
      <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className={`toast${t.out ? ' out' : ''}`}>{t.text}<span className="toast-bar" /></div>)}</div>
    </div>
  )
}
export function App() {
  const load = useApp((s) => s.load)
  useEffect(() => { let stop = () => {}, on = true; void load().then(() => { if (on) { stop = startReminder(); startRewards() } }); return () => { on = false; stop() } }, [load])
  return <BrowserRouter basename={import.meta.env.BASE_URL}><Shell /></BrowserRouter>
}
