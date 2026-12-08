import { useMemo, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Check, ChevronDown, Smartphone } from "lucide-react"
import { Category } from "../../types/finance"
import { CreditCard } from "../../types/card"
import { PaymentMethod, Transaction } from "../../types/transaction"
import { formatCurrencyFromNumber } from "../../utils/currency-input"

type PendingTransactionsReviewProps = {
  pendingTransactions: Transaction[]
  categories: Category[]
  cards: CreditCard[]
  onSaveTransaction: (transaction: Transaction) => void
}

type RowDraft = {
  date: string
  categoryId: string
  subcategoryId: string
  cardId: string
  paymentMethod: PaymentMethod
}

const NON_CREDIT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "pix", label: "Pix" },
  { value: "debit", label: "Débito" },
  { value: "cash", label: "Conta" },
  { value: "bank-transfer", label: "Transferência" },
  { value: "bank-slip", label: "Boleto" },
  { value: "cash-money", label: "Dinheiro" }
]

/**
 * Inline quick-review panel for transactions pending categorization (`categoryId === "alterar"`).
 * Allows editing date, category, subcategory, and card/payment method directly in-row.
 */
export function PendingTransactionsReview({
  pendingTransactions,
  categories,
  cards,
  onSaveTransaction
}: PendingTransactionsReviewProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({})

  const selectableCategories = useMemo(
    () => categories.filter((c) => c.id !== "alterar"),
    [categories]
  )

  if (pendingTransactions.length === 0) {
    return null
  }

  function getDraft(tx: Transaction): RowDraft {
    if (drafts[tx.id]) {
      return drafts[tx.id]
    }
    return {
      date: tx.date,
      categoryId: tx.categoryId,
      subcategoryId: tx.subcategoryId,
      cardId: tx.paymentMethod === "credit" ? tx.cardId || cards[0]?.id || "" : "",
      paymentMethod: tx.paymentMethod
    }
  }

  function updateDraft(tx: Transaction, patch: Partial<RowDraft>) {
    const current = getDraft(tx)
    setDrafts((prev) => ({
      ...prev,
      [tx.id]: { ...current, ...patch }
    }))
  }

  function buildUpdatedTransaction(tx: Transaction, draft: RowDraft): Transaction {
    const isCredit = draft.paymentMethod === "credit" && Boolean(draft.cardId)
    return {
      ...tx,
      date: draft.date || tx.date,
      categoryId: draft.categoryId,
      subcategoryId: draft.subcategoryId || "outros",
      paymentMethod: isCredit ? "credit" : draft.paymentMethod === "credit" ? "pix" : draft.paymentMethod,
      cardId: isCredit ? draft.cardId : undefined
    }
  }

  function handleSaveRow(tx: Transaction) {
    const draft = getDraft(tx)
    if (!draft.categoryId || draft.categoryId === "alterar") {
      return
    }
    onSaveTransaction(buildUpdatedTransaction(tx, draft))
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[tx.id]
      return next
    })
  }

  const readyRows = pendingTransactions.filter((tx) => {
    const draft = getDraft(tx)
    return Boolean(draft.categoryId) && draft.categoryId !== "alterar"
  })

  function handleSaveAllReady() {
    readyRows.forEach((tx) => {
      const draft = getDraft(tx)
      onSaveTransaction(buildUpdatedTransaction(tx, draft))
    })
    setDrafts({})
  }

  const inputClass =
    "h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100 outline-none transition focus:border-emerald-500"

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-amber-200">
          <Smartphone size={15} className="shrink-0 text-amber-400" />
          <span>
            <span className="font-semibold">{pendingTransactions.length}</span>{" "}
            {pendingTransactions.length === 1
              ? "transação capturada aguarda revisão."
              : "transações capturadas aguardam revisão."}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isOpen && readyRows.length > 1 && (
            <button
              type="button"
              onClick={handleSaveAllReady}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              <Check size={13} />
              Salvar {readyRows.length} prontas
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/30"
          >
            <span>{isOpen ? "Fechar revisão" : "Revisar agora"}</span>
            <ChevronDown
              size={14}
              className={`transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-2 border-t border-amber-500/20 pt-3">
              {pendingTransactions.map((tx) => {
                const draft = getDraft(tx)
                const selectedCategory = selectableCategories.find(
                  (c) => c.id === draft.categoryId
                )
                const subcategories = selectedCategory?.subcategories || []
                const canSave =
                  Boolean(draft.categoryId) && draft.categoryId !== "alterar"

                const paymentSelectValue =
                  draft.paymentMethod === "credit" && draft.cardId
                    ? `card:${draft.cardId}`
                    : `method:${draft.paymentMethod === "credit" ? "pix" : draft.paymentMethod}`

                return (
                  <div
                    key={tx.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 md:grid-cols-[minmax(160px,1.3fr)_130px_1fr_1fr_1fr_auto] md:items-center"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100" title={tx.label}>
                        {tx.label}
                      </p>
                      <p className="text-xs font-semibold tabular-nums text-amber-300">
                        {formatCurrencyFromNumber(tx.value)}
                      </p>
                    </div>

                    <input
                      type="date"
                      value={draft.date}
                      onChange={(e) => updateDraft(tx, { date: e.target.value })}
                      className={inputClass}
                      aria-label={`Data de ${tx.label}`}
                    />

                    <select
                      value={draft.categoryId}
                      onChange={(e) => {
                        const nextCatId = e.target.value
                        const nextCat = selectableCategories.find((c) => c.id === nextCatId)
                        const firstSub = nextCat?.subcategories[0]?.id || "outros"
                        updateDraft(tx, {
                          categoryId: nextCatId,
                          subcategoryId: firstSub
                        })
                      }}
                      className={inputClass}
                      aria-label={`Categoria de ${tx.label}`}
                    >
                      <option value="alterar">Selecionar categoria...</option>
                      {selectableCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={draft.subcategoryId}
                      disabled={subcategories.length === 0}
                      onChange={(e) => updateDraft(tx, { subcategoryId: e.target.value })}
                      className={`${inputClass} disabled:opacity-50`}
                      aria-label={`Subcategoria de ${tx.label}`}
                    >
                      {subcategories.length === 0 ? (
                        <option value="outros">Subcategoria...</option>
                      ) : (
                        subcategories.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))
                      )}
                    </select>

                    <select
                      value={paymentSelectValue}
                      onChange={(e) => {
                        const val = e.target.value
                        if (val.startsWith("card:")) {
                          updateDraft(tx, {
                            paymentMethod: "credit",
                            cardId: val.slice(5)
                          })
                        } else {
                          updateDraft(tx, {
                            paymentMethod: val.slice(7) as PaymentMethod,
                            cardId: ""
                          })
                        }
                      }}
                      className={inputClass}
                      aria-label={`Cartão ou pagamento de ${tx.label}`}
                    >
                      {cards.length > 0 && (
                        <optgroup label="Cartões de crédito">
                          {cards.map((card) => (
                            <option key={card.id} value={`card:${card.id}`}>
                              {card.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Outras formas">
                        {NON_CREDIT_METHODS.map((m) => (
                          <option key={m.value} value={`method:${m.value}`}>
                            {m.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>

                    <button
                      type="button"
                      disabled={!canSave}
                      onClick={() => handleSaveRow(tx)}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Check size={14} />
                      Salvar
                    </button>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
