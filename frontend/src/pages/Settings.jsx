import { useSearchParams } from 'react-router-dom'
import { Bell, Palette, ShieldCheck, UserCog } from 'lucide-react'
import AccountSettings, { card } from '../components/settings/AccountSettings'
import PrivacySettings from '../components/settings/PrivacySettings'
import NotificationSettings from '../components/settings/NotificationSettings'
import ThemePicker from '../components/ThemePicker'

const TABS = [{ k: 'account', label: 'Account', icon: UserCog }, { k: 'privacy', label: 'Privacy', icon: ShieldCheck }, { k: 'notifications', label: 'Notifications', icon: Bell }, { k: 'appearance', label: 'Appearance', icon: Palette }]

export default function Settings() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.k === params.get('tab')) ? params.get('tab') : 'account'
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Settings</h1>
      <div role="tablist" aria-label="Settings sections" className="mt-4 flex gap-1 overflow-x-auto border-b border-black/10 dark:border-night-line">
        {TABS.map(({ k, label, icon: Icon }) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams({ tab: k })} className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === k ? 'border-glint text-glint' : 'border-transparent text-ink-soft dark:text-white/50'}`}><Icon size={16} />{label}</button>
        ))}
      </div>
      <div className="mt-5" role="tabpanel">
        {tab === 'account' && <AccountSettings />}
        {tab === 'privacy' && <PrivacySettings />}
        {tab === 'notifications' && <NotificationSettings />}
        {tab === 'appearance' && <section className={card}><h2 className="font-semibold">Theme</h2><p className="mb-3 mt-1 text-sm text-ink-soft dark:text-white/60">Choose how Glint looks. System follows your device.</p><ThemePicker /></section>}
      </div>
      <p className="mt-8 text-center text-xs text-ink-soft dark:text-white/40">Glint · build {__BUILD_TIME__}</p>
    </div>
  )
}
