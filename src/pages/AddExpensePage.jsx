import { ArrowLeft, Lightbulb } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Card, EmptyState, PageHeader } from '../components/common/ui'
import { ExpenseForm } from '../components/expenses/ExpenseForm'
import { useData } from '../context/DataContext'
import { formatSerial } from '../utils/id'

export default function AddExpensePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { expenses, actions } = useData()
  const editing = id ? expenses.find((e) => e.id === id) : null

  if (id && !editing)
    return (
      <Card>
        <EmptyState title="Expense not found" description="It may have been deleted." action={<Button onClick={() => navigate('/transactions')}>Back to transactions</Button>} />
      </Card>
    )

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={editing ? `Edit expense ${formatSerial(editing.serialNo)}` : 'Add an expense'}
        description={editing ? 'Update any detail — the serial number stays the same.' : 'Record what you spent, who it was with, and how it should be split.'}
        actions={
          <Button variant="ghost" icon={ArrowLeft} onClick={() => navigate(-1)}>
            Back
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card className="p-5 sm:p-6">
          <ExpenseForm
            key={editing?.id ?? 'new'}
            initial={editing}
            allowAddAnother={!editing}
            submitLabel={editing ? 'Save changes' : 'Save expense'}
            onCancel={() => navigate(-1)}
            onSubmit={async (input, { addAnother }) => {
              if (editing) {
                await actions.updateExpense(editing.id, input)
                navigate('/transactions')
              } else {
                await actions.createExpense(input)
                if (!addAnother) navigate('/transactions')
              }
            }}
          />
        </Card>
        <aside className="hidden lg:block">
          <Card className="sticky top-24 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
              <Lightbulb className="h-4 w-4 text-owed" /> Tips
            </div>
            <ul className="flex flex-col gap-3 text-xs leading-relaxed text-ink-2">
              <li><b>Split with several friends:</b> add everyone under “Spent with”, choose Split, then equal or custom amounts.</li>
              <li><b>Settled vs not settled:</b> “Not settled” means others still owe you their share. Mark each person as paid later from the transaction.</li>
              <li><b>Subcategories:</b> press + next to Subcategory to create your own, e.g. Food › Swiggy.</li>
              <li><b>Only past or today:</b> future-dated expenses aren't allowed — use Recurring for upcoming bills.</li>
              <li><b>Shortcuts:</b> press <kbd className="rounded border border-line px-1">N</kbd> anywhere for Quick Add, <kbd className="rounded border border-line px-1">Ctrl</kbd>+<kbd className="rounded border border-line px-1">Enter</kbd> to save.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  )
}
