type CategoryComparisonItem = {
  id: string
  name: string
  current: number
  previous: number
}

type CategoryComparisonDumbbellProps = {
  items: CategoryComparisonItem[]
  currentLabel: string
  previousLabel: string
  formatCurrency: (value: number) => string
}

/**
 * Dumbbell dot-plot comparison (Conserto 5: Sai do radar).
 * Compares current vs previous period per category on a shared horizontal scale with explicit right-aligned deltas.
 */
export function CategoryComparisonDumbbell({
  items,
  currentLabel,
  previousLabel,
  formatCurrency
}: CategoryComparisonDumbbellProps) {
  if (items.length === 0) {
    return null
  }

  const maxAmount = Math.max(
    ...items.flatMap((item) => [item.current, item.previous]),
    1
  )

  // Sort by largest absolute difference descending so the biggest movers appear first
  const sortedItems = [...items].sort(
    (a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous)
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-zinc-200">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
            {currentLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-500" />
            {previousLabel}
          </span>
        </div>
        <span className="text-[11px] uppercase tracking-wide text-zinc-500">
          diferença
        </span>
      </div>

      <div className="flex flex-col gap-3">
        {sortedItems.map((item) => {
          const diff = item.current - item.previous
          const currentPos = Math.round((item.current / maxAmount) * 100)
          const previousPos = Math.round((item.previous / maxAmount) * 100)
          const leftPos = Math.min(currentPos, previousPos)
          const spanWidth = Math.abs(currentPos - previousPos)

          const isIncrease = diff > 0.01
          const isDecrease = diff < -0.01
          const connectorClass = isIncrease
            ? "bg-rose-500/80"
            : isDecrease
              ? "bg-emerald-500/80"
              : "bg-zinc-600"

          const diffTextClass = isIncrease
            ? "text-rose-400"
            : isDecrease
              ? "text-emerald-400"
              : "text-zinc-500"

          const formattedDiff =
            Math.abs(diff) < 0.01
              ? formatCurrency(0)
              : `${diff > 0 ? "+" : "-"}${formatCurrency(Math.abs(diff))}`

          const percentDelta =
            item.previous > 0
              ? Math.round((diff / item.previous) * 100)
              : item.current > 0
                ? 100
                : 0

          return (
            <div
              key={item.id}
              className="grid grid-cols-[minmax(120px,170px)_1fr_auto] items-center gap-3 text-xs sm:grid-cols-[minmax(150px,210px)_1fr_140px]"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-zinc-200" title={item.name}>
                  {item.name}
                </p>
                <p className="truncate text-[11px] tabular-nums text-zinc-500">
                  {formatCurrency(item.previous)} → {formatCurrency(item.current)}
                </p>
              </div>

              <div className="relative flex h-6 items-center">
                <div className="h-px w-full bg-zinc-800" />
                {spanWidth > 0 && (
                  <div
                    className={`absolute h-1 rounded-full ${connectorClass}`}
                    style={{
                      left: `${leftPos}%`,
                      width: `${spanWidth}%`
                    }}
                  />
                )}
                <span
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-zinc-500 ring-2 ring-zinc-950"
                  style={{ left: `${previousPos}%` }}
                  title={`${previousLabel}: ${formatCurrency(item.previous)}`}
                />
                <span
                  className="absolute h-3 w-3 -translate-x-1/2 rounded-full bg-indigo-400 ring-2 ring-zinc-950"
                  style={{ left: `${currentPos}%` }}
                  title={`${currentLabel}: ${formatCurrency(item.current)}`}
                />
              </div>

              <div className={`text-right font-semibold tabular-nums ${diffTextClass}`}>
                <span>{formattedDiff}</span>
                {Math.abs(diff) >= 0.01 && (
                  <span className="ml-1 text-[11px] font-normal opacity-80">
                    ({percentDelta > 0 ? `+${percentDelta}%` : `${percentDelta}%`})
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-[minmax(120px,170px)_1fr_auto] items-center gap-3 pt-1 text-[10px] tabular-nums text-zinc-500 sm:grid-cols-[minmax(150px,210px)_1fr_140px]">
        <span />
        <div className="flex justify-between">
          <span>{formatCurrency(0)}</span>
          <span>{formatCurrency(maxAmount / 2)}</span>
          <span>{formatCurrency(maxAmount)}</span>
        </div>
        <span />
      </div>
    </div>
  )
}
