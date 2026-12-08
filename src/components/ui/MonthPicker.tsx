import { useEffect, useRef, useState } from "react"
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { getCurrentMonthKey, getMonthLabel } from "../../utils/projections"

const MONTH_SHORT_LABELS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez"
]

type MonthPickerProps = {
  value: string
  onChange: (monthKey: string) => void
  onReset?: () => void
  align?: "left" | "right"
  className?: string
  ariaLabel?: string
  title?: string
}

/**
 * Standardized month picker matching the Header's operational month selector.
 */
export function MonthPicker({
  value,
  onChange,
  onReset,
  align = "right",
  className = "",
  ariaLabel = "Selecionar mês",
  title = "Selecionar mês"
}: MonthPickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(
    () => Number(value.split("-")[0]) || new Date().getFullYear()
  )
  const containerRef = useRef<HTMLDivElement | null>(null)
  const isCurrentMonth = value === getCurrentMonthKey()

  const activeMonthLabel = (() => {
    const label = getMonthLabel(value).replace(" de ", " ")
    return label.charAt(0).toUpperCase() + label.slice(1)
  })()

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  function toggleOpen() {
    setIsOpen((current) => {
      const next = !current
      if (next) {
        const parsedYear = Number(value.split("-")[0])
        setPickerYear(
          Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : new Date().getFullYear()
        )
      }
      return next
    })
  }

  return (
    <div
      ref={containerRef}
      className={`relative flex h-10 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 shadow-sm transition hover:border-zinc-700 focus-within:border-emerald-500/80 focus-within:ring-2 focus-within:ring-emerald-500/20 sm:px-3 ${className}`.trim()}
      title={title}
    >
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left md:w-[170px] md:flex-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <CalendarDays size={15} className="shrink-0 text-zinc-400" />
          <span className="truncate text-sm font-medium text-zinc-100">
            {activeMonthLabel}
          </span>
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-zinc-400 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {onReset && (
        <>
          <div className="h-4 w-px shrink-0 bg-zinc-800" />
          <button
            type="button"
            onClick={() => {
              onReset()
              setIsOpen(false)
            }}
            disabled={isCurrentMonth}
            className="h-6 shrink-0 rounded-md border border-zinc-800 bg-zinc-950 px-2 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:bg-zinc-800/60 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            title="Voltar para o mês corrente"
          >
            Hoje
          </button>
        </>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className={`absolute ${
            align === "left" ? "left-0" : "right-0"
          } top-full z-30 mt-2 w-[264px] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-800 bg-zinc-900 p-3 shadow-2xl shadow-zinc-950/40`}
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <button
              type="button"
              onClick={() => setPickerYear((year) => year - 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
              aria-label="Ano anterior"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-semibold tabular-nums text-zinc-100">
              {pickerYear}
            </span>
            <button
              type="button"
              onClick={() => setPickerYear((year) => year + 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
              aria-label="Próximo ano"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            {MONTH_SHORT_LABELS.map((monthLabel, index) => {
              const monthKey = `${pickerYear}-${String(index + 1).padStart(2, "0")}`
              const isSelected = monthKey === value
              const isCurrent = monthKey === getCurrentMonthKey()
              return (
                <button
                  key={monthKey}
                  type="button"
                  onClick={() => {
                    onChange(monthKey)
                    setIsOpen(false)
                  }}
                  className={`h-9 rounded-lg border text-xs font-medium transition ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                      : isCurrent
                        ? "border-indigo-500/50 bg-zinc-950 text-indigo-300 hover:border-indigo-400"
                        : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
                  }`}
                >
                  {monthLabel}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
