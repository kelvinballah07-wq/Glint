import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import { BottomNav, MobileTopBar } from '../components/MobileNav'
import RightPanel from '../components/RightPanel'
import { RealtimeProvider } from '../context/RealtimeContext'

function Shell() {
  const wide = useLocation().pathname.startsWith('/messages')   // messaging gets the full width and no right panel
  return (
    <div className="min-h-screen">
      <Sidebar />
      <MobileTopBar />
      <div className="md:pl-[72px] xl:pl-60">
        {wide ? (
          <main className="mx-auto max-w-[1000px] px-3 pb-20 pt-4 md:px-6 md:pb-4 md:pt-5"><Outlet /></main>
        ) : (
          <div className="mx-auto flex max-w-[1000px] justify-center gap-16 px-4 pb-24 pt-5 md:pb-10 md:pt-8">
            <main className="w-full max-w-[630px] min-w-0"><Outlet /></main>
            <RightPanel />
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  )
}

export default function AppLayout() {
  return <RealtimeProvider><Shell /></RealtimeProvider>
}
