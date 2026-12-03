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
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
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
      <Button variant={variant} size={size} icon={Download} loading={!!busy} disabled={disabled} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        {label}
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-30 mt-2 w-48 rounded-xl border border-line bg-surface p-1 shadow-pop" role="menu">
            <button type="button" role="menuitem" onClick={() => run('excel')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-ink hover:bg-surface-2">
              <FileSpreadsheet className="h-4 w-4 text-[#15803d]" /> Excel (.xlsx)
            </button>
            <button type="button" role="menuitem" onClick={() => run('pdf')} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-ink hover:bg-surface-2">
              <FileText className="h-4 w-4 text-danger" /> PDF report
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
