import { lazy, Suspense, useEffect } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Shell from './layout/Shell'
import { useAvatar } from './store/avatarStore'
import { useData } from './store/dataStore'
import Loader from './components/Loader'

const P = {
  Home: lazy(() => import('./pages/Home')),
  Finance: lazy(() => import('./pages/Finance')),
  Business: lazy(() => import('./pages/Business')),
  Goals: lazy(() => import('./pages/Goals')),
  Planner: lazy(() => import('./pages/Planner')),
  Habits: lazy(() => import('./pages/Habits')),
  Routine: lazy(() => import('./pages/Routine')),
  Focus: lazy(() => import('./pages/Focus')),
  Skills: lazy(() => import('./pages/Skills')),
  Projects: lazy(() => import('./pages/Projects')),
  Ideas: lazy(() => import('./pages/Ideas')),
  Knowledge: lazy(() => import('./pages/Knowledge')),
  Future: lazy(() => import('./pages/Future')),
  Analytics: lazy(() => import('./pages/Analytics')),
  Insights: lazy(() => import('./pages/Insights')),
  Avatar: lazy(() => import('./pages/AvatarStudio')),
  Settings: lazy(() => import('./pages/Settings')),
}
const ROUTES: [string, keyof typeof P][] = [
  ['/', 'Home'], ['/finance', 'Finance'], ['/business', 'Business'], ['/goals', 'Goals'], ['/planner', 'Planner'], ['/habits', 'Habits'],
  ['/routine', 'Routine'], ['/focus', 'Focus'], ['/skills', 'Skills'], ['/projects', 'Projects'], ['/ideas', 'Ideas'], ['/knowledge', 'Knowledge'],
  ['/future', 'Future'], ['/analytics', 'Analytics'], ['/insights', 'Insights'], ['/avatar', 'Avatar'], ['/settings', 'Settings'],
]

function Pages() {
  const loc = useLocation()
  const reduce = useAvatar((s) => s.app.reduceMotion)
  return (
    <AnimatePresence mode="wait">
      <motion.div key={loc.pathname} className="min-h-full"
        initial={reduce ? false : { opacity: 0, y: 10, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={reduce ? undefined : { opacity: 0, y: -8, filter: 'blur(6px)' }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
        <Suspense fallback={<Loader />}>
          <Routes location={loc}>
            {ROUTES.map(([path, k]) => { const C = P[k]; return <Route key={path} path={path} element={<C />} /> })}
            <Route path="*" element={<P.Home />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  )
}

export default function App() {
  const { ready, load } = useAvatar()
  const loaded = useData((s) => s.loaded)
  const loadData = useData((s) => s.load)
  useEffect(() => { load(); loadData() }, [load, loadData])
  return (
    <HashRouter>
      <div className="omnia-bg" />
      {ready && loaded ? <Shell><Pages /></Shell> : <Loader />}
    </HashRouter>
  )
}
