import { AnimatePresence, motion } from 'framer-motion'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { exportExcel, exportPDF } from '../../services/exportService'
import { Button } from './ui'

/** Download button with Excel / PDF options. getDocument() returns a report document. */
export function ExportMenu({ getDocument, label = 'Download', disabled, size = 'md', variant = 'secondary' }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [align, setAlign] = useState('right')
  const ref = useRef(null)
  // Open the menu towards whichever side has room, so it never runs off a phone screen.
  const toggle = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect()
      const menuWidth = 192
      setAlign(r.right - menuWidth >= 8 ? 'right' : 'left')
    }
    setOpen((o) => !o)
  }
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [])

  const run = async (kind) => {
    setBusy(kind)
    setOpen(false)
    try {
      const doc = getDocument()
      await (kind === 'excel' ? exportExcel(doc) : exportPDF(doc))
      toast.success(`${kind === 'excel' ? 'Excel' : 'PDF'} downloaded`)
    } catch (err) {
      console.error(err)
      toast.error('Export failed. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="relative" ref={ref}>
      <Button variant={variant} size={size} icon={Download} loading={!!busy} disabled={disabled} onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
        {label}
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} z-30 mt-2 w-48 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-1 shadow-pop`}
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => run('excel')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left sm:py-2 text-sm font-semibold text-ink hover:bg-surface-2"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#15803d]" /> Excel (.xlsx)
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => run('pdf')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left sm:py-2 text-sm font-semibold text-ink hover:bg-surface-2"
            >
              <FileText className="h-4 w-4 text-danger" /> PDF report
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
