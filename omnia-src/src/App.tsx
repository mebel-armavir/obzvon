import { lazy, Suspense, useEffect } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Shell from './layout/Shell'
import { useAvatar } from './store/avatarStore'
import Loader from './components/Loader'

const Home = lazy(() => import('./pages/Home'))
const AvatarStudio = lazy(() => import('./pages/AvatarStudio'))

function Pages() {
  const loc = useLocation()
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={loc.pathname}
        className="h-full"
        initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={{ opacity: 0, y: -8, filter: 'blur(6px)' }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <Suspense fallback={<Loader />}>
          <Routes location={loc}>
            <Route path="/" element={<Home />} />
            <Route path="/avatar" element={<AvatarStudio />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  )
}

export default function App() {
  const { ready, load } = useAvatar()
  useEffect(() => { load() }, [load])
  return (
    <HashRouter>
      <div className="omnia-bg" />
      {ready ? (
        <Shell>
          <Pages />
        </Shell>
      ) : (
        <Loader />
      )}
    </HashRouter>
  )
}
