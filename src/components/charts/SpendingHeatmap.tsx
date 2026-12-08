type HeatmapDay = {
  dateKey: string
  dayLabel: string
  amount: number
}

type HeatmapWeek = {
  weekNumber: number
  label: string
  days: HeatmapDay[]
}

type SpendingHeatmapProps = {
  weeks: HeatmapWeek[]
  formatCurrency: (value: number) => string
}

const WEEKDAY_COLUMNS = [
  { key: 1, label: "seg" },
  { key: 2, label: "ter" },
  { key: 3, label: "qua" },
  { key: 4, label: "qui" },
  { key: 5, label: "sex" },
  { key: 6, label: "sáb" },
  { key: 0, label: "dom" }
]

const MONO_LEVEL_CLASSES = [
  "bg-zinc-900/90 text-zinc-600",
  "bg-indigo-950/80 text-indigo-300/80",
  "bg-indigo-900/80 text-indigo-200",
  "bg-indigo-700/90 text-indigo-100",
  "bg-indigo-500 text-white"
]

function getWeekdayIndex(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number)
  return new Date(year, (month || 1) - 1, day || 1).getDay()
}

/**
 * Single-hue monochromatic heatmap (Conserto 6: Uma cor só).
 * Uses 5 shades of indigo with a discrete "menos -> mais" legend and highlights the peak cell.
 */
export function SpendingHeatmap({ weeks, formatCurrency }: SpendingHeatmapProps) {
  const allDays = weeks.flatMap((w) => w.days)
  if (allDays.length === 0) {
    return null
  }

  type PeakDay = {
    dateKey: string
    weekLabel: string
    weekdayLabel: string
    amount: number
  }

  let peakDay: PeakDay | null = null
  for (const week of weeks) {
    for (const day of week.days) {
      if (day.amount > 0 && (!peakDay || day.amount > peakDay.amount)) {
        const wd = getWeekdayIndex(day.dateKey)
        const col = WEEKDAY_COLUMNS.find((c) => c.key === wd)
        peakDay = {
          dateKey: day.dateKey,
          weekLabel: week.label,
          weekdayLabel: col?.label ?? day.dayLabel,
          amount: day.amount
        }
      }
    }
  }

  const maxAmount = Math.max(...allDays.map((d) => d.amount), 0)

  const gridRows = weeks.map((week) => {
    const byWeekday = new Map<number, HeatmapDay>()
    for (const day of week.days) {
      byWeekday.set(getWeekdayIndex(day.dateKey), day)
    }

    return {
      weekNumber: week.weekNumber,
      label: week.label,
      cells: WEEKDAY_COLUMNS.map((col) => byWeekday.get(col.key) ?? null)
    }
  })

  function getLevel(amount: number): number {
    if (amount <= 0 || maxAmount <= 0) {
      return 0
    }
    const ratio = amount / maxAmount
    if (ratio >= 0.8) return 4
    if (ratio >= 0.55) return 3
    if (ratio >= 0.3) return 2
    return 1
  }

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-zinc-200">
            Mapa de calor de gastos do ciclo
          </p>
          {peakDay && (
            <p className="text-[11px] text-zinc-400">
              Pico em{" "}
              <span className="font-semibold text-indigo-300">
                {peakDay.weekdayLabel} ({peakDay.weekLabel})
              </span>
              : {formatCurrency(peakDay.amount)}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
          <span>menos</span>
          {MONO_LEVEL_CLASSES.map((cls, idx) => (
            <span
              key={idx}
              className={`h-3 w-3 rounded-sm border border-zinc-800 ${cls.split(" ")[0]}`}
            />
          ))}
          <span>mais</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[360px]">
          <div className="mb-1 grid grid-cols-[56px_repeat(7,minmax(0,1fr))] gap-1 text-center text-[11px] text-zinc-500">
            <span />
            {WEEKDAY_COLUMNS.map((col) => (
              <span key={col.key}>{col.label}</span>
            ))}
          </div>

          <div className="flex flex-col gap-1">
            {gridRows.map((row) => (
              <div
                key={row.weekNumber}
                className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] items-center gap-1"
              >
                <span className="truncate text-[11px] text-zinc-400">{row.label}</span>
                {row.cells.map((cell, idx) => {
                  if (!cell) {
                    return (
                      <div
                        key={idx}
                        className="h-7 rounded-md border border-zinc-900 bg-zinc-950/40"
                      />
                    )
                  }

                  const level = getLevel(cell.amount)
                  const isPeak =
                    peakDay !== null &&
                    peakDay.dateKey === cell.dateKey &&
                    cell.amount > 0

                  return (
                    <div
                      key={cell.dateKey}
                      title={`${cell.dayLabel}: ${formatCurrency(cell.amount)}`}
                      className={`relative flex h-7 items-center justify-center rounded-md text-[10px] font-medium tabular-nums transition ${
                        MONO_LEVEL_CLASSES[level]
                      } ${
                        isPeak
                          ? "ring-2 ring-zinc-100 ring-offset-1 ring-offset-zinc-950"
                          : "border border-zinc-800/40"
                      }`}
                    >
                      {isPeak ? (
                        <span className="font-bold tracking-tight">pico</span>
                      ) : cell.amount > 0 ? (
                        <span>{Math.round(cell.amount)}</span>
                      ) : (
                        <span>–</span>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
