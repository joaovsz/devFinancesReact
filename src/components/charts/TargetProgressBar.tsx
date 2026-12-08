import { formatCurrencyFromNumber } from "../../utils/currency-input"

type TargetProgressBarProps = {
  currentValue: number
  targetValue: number
  heroSubtitle: string
  targetLabel?: string
  variant?: "goal" | "budget"
}

/**
 * Bullet-style target progress bar (Conserto 4: Troca o ponteiro).
 * Replaces ambiguous gauges with a hero figure, percentage bar, vertical target marker, and explicit gap.
 */
export function TargetProgressBar({
  currentValue,
  targetValue,
  heroSubtitle,
  targetLabel = "meta",
  variant = "goal"
}: TargetProgressBarProps) {
  const safeTarget = Math.max(targetValue, 0)
  const safeCurrent = Math.max(currentValue, 0)
  const rawPercent = safeTarget > 0 ? Math.round((safeCurrent / safeTarget) * 100) : 0
  const clampedPercent = Math.min(Math.max(rawPercent, 0), 100)
  const remaining = safeTarget - safeCurrent
  const isOver = safeCurrent > safeTarget && safeTarget > 0

  const barColorClass =
    variant === "budget"
      ? isOver
        ? "bg-rose-500"
        : rawPercent >= 85
          ? "bg-amber-500"
          : "bg-indigo-500"
      : rawPercent >= 100
        ? "bg-emerald-500"
        : "bg-indigo-500"

  const gapText =
    safeTarget <= 0
      ? "Defina uma meta para acompanhar"
      : remaining > 0
        ? `faltam ${formatCurrencyFromNumber(remaining)}`
        : remaining === 0
          ? "meta atingida!"
          : variant === "budget"
            ? `acima em ${formatCurrencyFromNumber(Math.abs(remaining))}`
            : `superou em ${formatCurrencyFromNumber(Math.abs(remaining))}`

  const gapColorClass =
    safeTarget <= 0
      ? "text-zinc-400"
      : remaining > 0
        ? variant === "budget"
          ? "text-emerald-400"
          : "text-rose-400"
        : variant === "budget"
          ? "text-rose-400"
          : "text-emerald-400"

  // Position the target marker at 88% when within target so the gap is clearly readable, or scaled down when exceeded.
  const markerLeftPercent =
    safeTarget <= 0
      ? 100
      : isOver
        ? Math.max(55, Math.round((safeTarget / safeCurrent) * 100))
        : 100

  const fillWidthPercent =
    safeTarget <= 0
      ? 0
      : isOver
        ? 100
        : clampedPercent

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-2xl font-bold tracking-tight tabular-nums text-zinc-100 sm:text-3xl">
          {formatCurrencyFromNumber(safeCurrent)}
        </p>
        <p className="text-xs text-zinc-400">{heroSubtitle}</p>
      </div>

      <div className="pt-5 pb-5">
        <div className="relative h-8 w-full rounded-lg bg-zinc-800/80">
          <div
            className={`flex h-full items-center rounded-lg transition-all duration-500 ease-out ${barColorClass}`}
            style={{ width: `${fillWidthPercent}%` }}
          >
            {fillWidthPercent >= 26 && (
              <span className="px-2.5 text-xs font-semibold tabular-nums text-zinc-950 dark:text-white">
                {rawPercent}% da {targetLabel}
              </span>
            )}
          </div>

          {fillWidthPercent < 26 && (
            <span
              className="absolute top-1/2 -translate-y-1/2 text-xs font-semibold tabular-nums text-zinc-200"
              style={{ left: `calc(${fillWidthPercent}% + 8px)` }}
            >
              {rawPercent}% da {targetLabel}
            </span>
          )}

          {safeTarget > 0 && (
            <div
              className="absolute -top-2 -bottom-2 flex flex-col items-center"
              style={{
                left: `${markerLeftPercent}%`,
                transform: markerLeftPercent >= 96 ? "translateX(-100%)" : "translateX(-50%)"
              }}
            >
              <span className="mb-0.5 whitespace-nowrap text-[11px] font-medium tabular-nums text-zinc-300">
                {targetLabel} {formatCurrencyFromNumber(safeTarget)}
              </span>
              <span className="h-full w-0.5 bg-zinc-200" />
            </div>
          )}
        </div>

        <div className="mt-2 flex items-center justify-end">
          <span className={`text-xs font-semibold tabular-nums ${gapColorClass}`}>
            {gapText}
          </span>
        </div>
      </div>
    </div>
  )
}
