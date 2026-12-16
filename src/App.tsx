import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { asset } from './site'
import { startReminder } from './reminder'
import { useApp } from './state'

const P = {
  Dashboard: lazy(() => import('./pages/Dashboard')), Play: lazy(() => import('./pages/Play')), Analysis: lazy(() => import('./pages/Analysis')), Games: lazy(() => import('./pages/Games')), Review: lazy(() => import('./pages/GameReview')),
  Coach: lazy(() => import('./pages/Coach')), Tactics: lazy(() => import('./pages/Tactics')), Due: lazy(() => import('./pages/Due')), Calculation: lazy(() => import('./pages/Calculation')), Visualization: lazy(() => import('./pages/Visualization')),
  Openings: lazy(() => import('./pages/Openings')), Strategy: lazy(() => import('./pages/Strategy')), Endgames: lazy(() => import('./pages/Endgames')), Progress: lazy(() => import('./pages/Progress')), Program: lazy(() => import('./pages/Program')),
  Assessment: lazy(() => import('./pages/Assessment')), Settings: lazy(() => import('./pages/Settings')), Notes: lazy(() => import('./pages/Notes')),
}
const NAV: [string, [string, string][]][] = [
  ['Today', [['/', 'Dashboard'], ['/review', 'Reviews due'], ['/program', 'Program']]],
  ['Board', [['/play', 'Play'], ['/analysis', 'Analysis'], ['/games', 'My games'], ['/coach', 'Coach']]],
  ['Academy', [['/tactics', 'Tactics'], ['/calculation', 'Calculation'], ['/visualization', 'Visualization'], ['/openings', 'Openings'], ['/strategy', 'Positional play'], ['/endgames', 'Endgames']]],
  ['You', [['/progress', 'Progress'], ['/notes', 'Lessons'], ['/assessment', 'Assessment'], ['/settings', 'Settings']]],
]

class Boundary extends Component<{ children: ReactNode; at: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidUpdate(p: { at: string }) { if (p.at !== this.props.at && this.state.error) this.setState({ error: null }) }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="panel stack" role="alert"><h1>This page stopped working</h1><p>{this.state.error.message}</p><p className="note">Your saved data is not affected.</p><div className="row"><button className="btn main" onClick={() => this.setState({ error: null })}>Try again</button><button className="btn" onClick={() => location.reload()}>Reload the app</button></div></div>
  }
}

function Shell() {
  const { pathname } = useLocation()
  const { ready, error, toast, profile } = useApp()
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); const t = NAV.flatMap((n) => n[1]).find((n) => n[0] === pathname)?.[1]; document.title = t && pathname !== '/' ? `${t} | Chess Grandmaster Lab` : 'Chess Grandmaster Lab' }, [pathname])
  return (
    <div className="shell">
      <header className={`side${menu ? ' open' : ''}`}>
        <NavLink to="/" className="brand"><img src={asset('favicon.svg')} alt="" />Grandmaster Lab</NavLink>
        <nav aria-label="Main">{NAV.map(([t, ls]) => <div key={t}><h2>{t}</h2><ul>{ls.map(([to, n]) => <li key={to}><NavLink to={to} end={to === '/'}>{n}</NavLink></li>)}</ul></div>)}</nav>
      </header>
      <main id="main">
        {error && <p className="feedback bad" role="alert">The local database could not be opened: {error} Training works, but nothing will be saved. Private windows often block storage.</p>}
        {!ready ? <p className="note">Opening your training book.</p> : (
          <Boundary at={pathname}>
            <Suspense fallback={<p className="note">Setting up the board.</p>}>
              <Routes>
                <Route path="/" element={profile.onboarded ? <P.Dashboard /> : <Navigate to="/assessment" replace />} />
                <Route path="/play" element={<P.Play />} /><Route path="/analysis" element={<P.Analysis />} /><Route path="/games" element={<P.Games />} /><Route path="/games/:id" element={<P.Review />} />
                <Route path="/coach" element={<P.Coach />} /><Route path="/tactics" element={<P.Tactics />} /><Route path="/review" element={<P.Due />} /><Route path="/calculation" element={<P.Calculation />} /><Route path="/visualization" element={<P.Visualization />} />
                <Route path="/openings" element={<P.Openings />} /><Route path="/strategy" element={<P.Strategy />} /><Route path="/endgames" element={<P.Endgames />} /><Route path="/progress" element={<P.Progress />} /><Route path="/program" element={<P.Program />} />
                <Route path="/assessment" element={<P.Assessment />} /><Route path="/settings" element={<P.Settings />} /><Route path="/notes" element={<P.Notes />} />
                <Route path="*" element={<div className="stack"><h1>No such page</h1><p>Pick a section from the menu.</p></div>} />
              </Routes>
            </Suspense>
          </Boundary>
        )}
      </main>
      <nav className="bottom" aria-label="Quick">
        <NavLink to="/" end>Today</NavLink><NavLink to="/play">Play</NavLink><NavLink to="/tactics">Tactics</NavLink><NavLink to="/coach">Coach</NavLink>
        <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? 'Close' : 'More'}</button>
      </nav>
      {toast && <div className="toast" role="status">{toast.text}</div>}
    </div>
  )
}
export function App() {
  const load = useApp((s) => s.load)
  useEffect(() => { let stop = () => {}, on = true; void load().then(() => { if (on) stop = startReminder() }); return () => { on = false; stop() } }, [load])
  return <BrowserRouter basename={import.meta.env.BASE_URL}><Shell /></BrowserRouter>
}
