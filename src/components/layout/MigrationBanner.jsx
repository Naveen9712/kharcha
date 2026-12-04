import { HardDriveUpload, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { inspectLocalData, migrateLocalData } from '../../services/migration'
import { Button } from '../common/ui'

let dismissedThisSession = false

/** Offers to move data saved by the earlier browser-only version into the account. Never deletes it. */
export function MigrationBanner() {
  const { user } = useAuth()
  const { services, actions } = useData()
  const [local, setLocal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [hidden, setHidden] = useState(dismissedThisSession)

  useEffect(() => {
    inspectLocalData().then(setLocal)
  }, [])

  if (hidden || !local || local.migratedTo) return null
  const c = local.counts
  const parts = [c.expenses && `${c.expenses} expense${c.expenses === 1 ? '' : 's'}`, c.people && `${c.people} ${c.people === 1 ? 'person' : 'people'}`, c.debts && `${c.debts} debt${c.debts === 1 ? '' : 's'}`, c.recurring && `${c.recurring} recurring item${c.recurring === 1 ? '' : 's'}`].filter(Boolean)

  const run = async () => {
    setBusy(true)
    try {
      const r = await migrateLocalData(services, user.username)
      await actions.reload()
      toast.success(`Imported ${r.added.expenses} expenses into your account`, {
        description: `${r.added.people} people, ${r.added.debts} debts, ${r.added.recurring} recurring (paused). ${r.skipped?.expenses ? `${r.skipped.expenses} already existed.` : ''} The copy on this device was kept.`,
      })
      setLocal({ ...local, migratedTo: user.username })
    } catch (err) {
      toast.error('Import failed — nothing was changed', { description: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-4 sm:px-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-brand/30 bg-brand-soft/70 p-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-white sm:h-10 sm:w-10 dark:text-[#04201d]">
            <HardDriveUpload className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">This device has data from the offline version</p>
            <p className="text-xs text-ink-2">
              {parts.join(', ')} saved in this browser. Import {parts.length === 1 && c.expenses === 1 ? 'it' : 'them'} into your account @{user.username}? Matching categories and people are combined; nothing is overwritten or deleted.
            </p>
          </div>
        </div>
        <div className="flex gap-2 pl-12 sm:pl-0">
          <Button size="sm" icon={HardDriveUpload} loading={busy} onClick={run}>
            Import
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={X}
            onClick={() => {
              dismissedThisSession = true
              setHidden(true)
            }}
          >
            Not now
          </Button>
        </div>
      </div>
    </div>
  )
}
