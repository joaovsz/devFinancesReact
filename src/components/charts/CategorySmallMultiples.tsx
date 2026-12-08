import { useState } from "react"

type CategoryTimelinePoint = {
  monthKey: string
  categories: Record<string, number>
}

type CategorySmallMultiplesProps = {
  timeline: CategoryTimelinePoint[]
  categoryIds: string[]
  otherCategoryId: string
  selectedCategoryId?: string
  onSelectCategory?: (categoryId: string) => void
  getCategoryName: (categoryId: string) => string
  getMonthLabel: (monthKey: string) => string
  formatCurrency: (value: number) => string
}

const SPARKLINE_WIDTH = 100
const SPARKLINE_HEIGHT = 64
const PAD_X = 0
const PAD_Y = 8

/**
 * Interactive Small Multiples grid (Conserto 3: Quebra a pilha).
 * Hovering a card scrubs month-by-month values; clicking selects the category for subcategory drilldown.
 */
export function CategorySmallMultiples({
  timeline,
  categoryIds,
  otherCategoryId,
  selectedCategoryId,
  onSelectCategory,
  getCategoryName,
  getMonthLabel,
  formatCurrency
}: CategorySmallMultiplesProps) {
  const [hoveredPoint, setHoveredPoint] = useState<{
    categoryId: string
    monthIndex: number
  } | null>(null)

  if (timeline.length === 0 || categoryIds.length === 0) {
    return null
  }

  const topIdSet = new Set(categoryIds)
  const firstMonthLabel = getMonthLabel(timeline[0].monthKey)
  const lastMonthLabel = getMonthLabel(timeline[timeline.length - 1].monthKey)

  const cards = categoryIds.map((categoryId, idx) => {
    const values = timeline.map((month) => {
      if (categoryId !== otherCategoryId) {
        return month.categories[categoryId] || 0
      }

      return Object.entries(month.categories).reduce(
        (sum, [id, amount]) => (topIdSet.has(id) ? sum : sum + amount),
        0
      )
    })

    const firstVal = values[0] ?? 0
    const lastVal = values[values.length - 1] ?? 0
    const totalVal = values.reduce((sum, v) => sum + v, 0)
    const maxVal = Math.max(...values, 1)

    const deltaPercent =
      firstVal > 0
        ? Math.round(((lastVal - firstVal) / firstVal) * 100)
        : lastVal > 0
          ? 100
          : 0

    const isPrimary = idx === 0
    const isRising = deltaPercent > 5
    const isFalling = deltaPercent < -5

    const strokeColor = isRising
      ? "#f43f5e"
      : isFalling
        ? "#10b981"
        : isPrimary
          ? "#818cf8"
          : "#a1a1aa"

    const fillColor = isRising
      ? "rgba(244, 63, 94, 0.14)"
      : isFalling
        ? "rgba(16, 185, 129, 0.14)"
        : isPrimary
          ? "rgba(129, 140, 248, 0.16)"
          : "rgba(161, 161, 170, 0.10)"

    const deltaClass = isRising
      ? "text-rose-400"
      : isFalling
        ? "text-emerald-400"
        : "text-zinc-400"

    const usableWidth = SPARKLINE_WIDTH - PAD_X * 2
    const usableHeight = SPARKLINE_HEIGHT - PAD_Y * 2

    const points = values.map((val, i) => {
      const x =
        values.length === 1
          ? SPARKLINE_WIDTH / 2
          : PAD_X + (i / (values.length - 1)) * usableWidth
      const y = PAD_Y + usableHeight - (val / maxVal) * usableHeight
      return { x, y, val, monthKey: timeline[i].monthKey }
    })

    const linePath = points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ")

    const lastPoint = points[points.length - 1]
    const firstPoint = points[0]
    const areaPath =
      points.length > 0
        ? `${linePath} L ${lastPoint.x.toFixed(1)} ${(SPARKLINE_HEIGHT - PAD_Y).toFixed(1)} L ${firstPoint.x.toFixed(1)} ${(SPARKLINE_HEIGHT - PAD_Y).toFixed(1)} Z`
        : ""

    const activeMonthIndex =
      hoveredPoint?.categoryId === categoryId ? hoveredPoint.monthIndex : null
    const activePoint =
      activeMonthIndex !== null ? points[activeMonthIndex] ?? lastPoint : lastPoint
    const activeMonthLabel =
      activeMonthIndex !== null
        ? getMonthLabel(timeline[activeMonthIndex].monthKey)
        : "último mês"

    const isSelected = selectedCategoryId === categoryId
    const isClickable = Boolean(onSelectCategory) && categoryId !== otherCategoryId

    return {
      categoryId,
      name: getCategoryName(categoryId),
      values,
      points,
      activePoint,
      activeMonthLabel,
      totalVal,
      deltaPercent,
      deltaClass,
      strokeColor,
      fillColor,
      linePath,
      areaPath,
      isSelected,
      isClickable
    }
  })

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <div
          key={card.categoryId}
          role={card.isClickable ? "button" : undefined}
          tabIndex={card.isClickable ? 0 : undefined}
          onClick={() => {
            if (card.isClickable && onSelectCategory) {
              onSelectCategory(card.categoryId)
            }
          }}
          onKeyDown={(event) => {
            if (
              card.isClickable &&
              onSelectCategory &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault()
              onSelectCategory(card.categoryId)
            }
          }}
          onMouseLeave={() =>
            setHoveredPoint((prev) =>
              prev?.categoryId === card.categoryId ? null : prev
            )
          }
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            card.isSelected
              ? "border-indigo-500/70 bg-indigo-500/5 ring-1 ring-indigo-500/30"
              : "border-zinc-800/80 bg-zinc-900/50 hover:border-zinc-700"
          } ${card.isClickable ? "cursor-pointer" : ""}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-100">{card.name}</p>
              <p className={`mt-0.5 text-base font-bold tabular-nums ${card.deltaClass}`}>
                {card.deltaPercent > 0 ? `+${card.deltaPercent}%` : `${card.deltaPercent}%`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold tabular-nums text-zinc-100">
                {formatCurrency(card.activePoint?.val ?? 0)}
              </p>
              <p className="text-[11px] text-zinc-400">{card.activeMonthLabel}</p>
            </div>
          </div>

          <div className="mt-2">
            <div
              className="relative h-16 w-full"
              onMouseMove={(event) => {
                if (card.points.length <= 1) return
                const rect = event.currentTarget.getBoundingClientRect()
                const relX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
                const monthIndex = Math.round(relX * (card.points.length - 1))
                setHoveredPoint({ categoryId: card.categoryId, monthIndex })
              }}
            >
              <svg
                viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
                preserveAspectRatio="none"
                className="h-full w-full overflow-visible"
                aria-hidden="true"
              >
                <line
                  x1={0}
                  y1={SPARKLINE_HEIGHT - PAD_Y}
                  x2={SPARKLINE_WIDTH}
                  y2={SPARKLINE_HEIGHT - PAD_Y}
                  stroke="#27272a"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                {card.areaPath && <path d={card.areaPath} fill={card.fillColor} />}
                {card.linePath && (
                  <path
                    d={card.linePath}
                    fill="none"
                    stroke={card.strokeColor}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>

              {hoveredPoint?.categoryId === card.categoryId && card.activePoint && (
                <div
                  className="pointer-events-none absolute top-2 bottom-2 w-px border-l border-dashed border-zinc-500"
                  style={{ left: `${card.activePoint.x}%` }}
                />
              )}

              {card.activePoint && (
                <span
                  className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-zinc-950"
                  style={{
                    left: `${card.activePoint.x}%`,
                    top: `${(card.activePoint.y / SPARKLINE_HEIGHT) * 100}%`,
                    backgroundColor: card.strokeColor
                  }}
                />
              )}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
              <span>{firstMonthLabel}</span>
              <span>Total: {formatCurrency(card.totalVal)}</span>
              <span>{lastMonthLabel}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
