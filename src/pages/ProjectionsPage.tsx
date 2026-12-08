import { SelectHTMLAttributes, useEffect, useMemo, useState } from "react"
import { ChevronDown, Settings2, X } from "lucide-react"
import ReactEChartsCore from "echarts-for-react/lib/core"
import type { EChartsOption } from "echarts"
import { echarts } from "../utils/echarts"
import { NumberTicker } from "../components/magic/NumberTicker"
import { formatCurrency } from "../components/Transactions"
import { DismissibleInfoCard } from "../components/ui/DismissibleInfoCard"
import { MonthPicker } from "../components/ui/MonthPicker"
import { useTransactionStore } from "../store/useTransactionStore"
import { selectTotalMonthlyContribution, useGoalStore } from "../store/useGoalStore"
import { fetchBrazilHolidaysByYear } from "../services/calendar"
import { getWorkingMonthMetrics } from "../utils/business-days"
import { WeeklyDailyExpenses } from "../components/projections/WeeklyDailyExpenses"
import { CategorySmallMultiples } from "../components/charts/CategorySmallMultiples"
import { CategoryComparisonDumbbell } from "../components/charts/CategoryComparisonDumbbell"
import { defaultCategories } from "../data/categories"
import {
  addMonths,
  buildCategorySpendingTimeline,
  buildProjectionTimeline,
  getCategoryBreakdownForMonth,
  getCltProjectedRevenueForMonth,
  getCurrentMonthKey,
  getDailySpendPaceProjection,
  getInstallmentProgress,
  getInstallmentRemainingCount,
  getMonthLabel,
  getPjProjectedRevenueForMonth,
  getSubcategoryBreakdownForMonth,
  INSTALLMENTS_CATEGORY_ID,
  MANUAL_ADJUSTMENT_CATEGORY_ID,
  monthKeyToIndex
} from "../utils/projections"

const CATEGORY_NAME_BY_ID = Object.fromEntries(
  defaultCategories.map((category) => [category.id, category.name])
)
const SUBCATEGORY_NAME_BY_ID: Record<string, Record<string, string>> = Object.fromEntries(
  defaultCategories.map((category) => [
    category.id,
    Object.fromEntries(category.subcategories.map((sub) => [sub.id, sub.name]))
  ])
)
const OTHER_CATEGORIES_ID = "__others__"
const MAX_CATEGORY_SERIES = 6

function getSubcategoryDisplayName(categoryId: string, subcategoryId: string) {
  return SUBCATEGORY_NAME_BY_ID[categoryId]?.[subcategoryId] || subcategoryId
}

function getCategoryDisplayName(categoryId: string) {
  if (categoryId === INSTALLMENTS_CATEGORY_ID) {
    return "Parcelamentos"
  }

  if (categoryId === MANUAL_ADJUSTMENT_CATEGORY_ID) {
    return "Ajuste de fatura"
  }

  if (categoryId === OTHER_CATEGORIES_ID) {
    return "Outras categorias"
  }

  return CATEGORY_NAME_BY_ID[categoryId] || categoryId
}

const selectClassName =
  "w-full appearance-none rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 pr-9 text-sm text-zinc-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"

function SelectField(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...props} className={`${selectClassName} ${props.className || ""}`.trim()} />
      <ChevronDown
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500"
      />
    </div>
  )
}

type ProjectionsPageProps = {
  embedded?: boolean
}

const OUTLIER_CAP_STORAGE_KEY = "devfinances-daily-pace-outlier-cap"

type OutlierCapSettings = {
  enabled: boolean
  value: number
}

function loadOutlierCapSettings(): OutlierCapSettings {
  if (typeof window === "undefined") {
    return { enabled: false, value: 0 }
  }

  try {
    const raw = window.localStorage.getItem(OUTLIER_CAP_STORAGE_KEY)
    if (!raw) {
      return { enabled: false, value: 0 }
    }

    const parsed = JSON.parse(raw)
    return {
      enabled: Boolean(parsed.enabled),
      value: Number(parsed.value) || 0
    }
  } catch {
    return { enabled: false, value: 0 }
  }
}

export const ProjectionsPage = ({ embedded = false }: ProjectionsPageProps) => {
  const cards = useTransactionStore((state) => state.cards)
  const transactions = useTransactionStore((state) => state.transactions)
  const fixedCosts = useTransactionStore((state) => state.fixedCosts)
  const installmentPlans = useTransactionStore((state) => state.installmentPlans)
  const contractConfig = useTransactionStore((state) => state.contractConfig)
  const goalsMonthlyContribution = useGoalStore(selectTotalMonthlyContribution)
  const currentMonthKey = getCurrentMonthKey()
  const [targetMonth, setTargetMonth] = useState(currentMonthKey)
  const [visibleMonths, setVisibleMonths] = useState(6)
  const [categoryMonthsWindow, setCategoryMonthsWindow] = useState(6)
  const [isMobile, setIsMobile] = useState(false)
  const [holidaysByYear, setHolidaysByYear] = useState<Record<number, string[]>>({})
  const [calendarError, setCalendarError] = useState("")
  const [outlierCap, setOutlierCap] = useState<OutlierCapSettings>(() => loadOutlierCapSettings())
  const [isOutlierModalOpen, setIsOutlierModalOpen] = useState(false)
  const [outlierValueDraft, setOutlierValueDraft] = useState("")

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    window.localStorage.setItem(OUTLIER_CAP_STORAGE_KEY, JSON.stringify(outlierCap))
  }, [outlierCap])

  const monthKeys = useMemo(
    () => Array.from({ length: 12 }).map((_, index) => addMonths(targetMonth, index)),
    [targetMonth]
  )
  const yearsInScope = useMemo(
    () =>
      Array.from(new Set(monthKeys.map((monthKey) => Number(monthKey.split("-")[0])))),
    [monthKeys]
  )

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    const mediaQuery = window.matchMedia("(max-width: 767px)")
    const updateMode = () => {
      const mobile = mediaQuery.matches
      setIsMobile(mobile)
    }

    updateMode()
    mediaQuery.addEventListener("change", updateMode)

    return () => {
      mediaQuery.removeEventListener("change", updateMode)
    }
  }, [])

  useEffect(() => {
    let ignore = false

    if (!contractConfig.useHolidayApi) {
      setHolidaysByYear({})
      setCalendarError("")
      return () => {
        ignore = true
      }
    }

    async function loadHolidays() {
      try {
        const entries = await Promise.all(
          yearsInScope.map(async (year) => {
            const holidays = await fetchBrazilHolidaysByYear(year)
            return [year, holidays.map((holiday) => holiday.date)] as const
          })
        )
        if (!ignore) {
          setHolidaysByYear(Object.fromEntries(entries))
          setCalendarError("")
        }
      } catch {
        if (!ignore) {
          setHolidaysByYear({})
          setCalendarError("Falha ao consultar API de feriados. Cálculo local ativo.")
        }
      }
    }

    loadHolidays()

    return () => {
      ignore = true
    }
  }, [contractConfig.useHolidayApi, yearsInScope])

  const monthlyWorkMetrics = useMemo(
    () =>
      monthKeys.map((monthKey) => {
        const year = Number(monthKey.split("-")[0])
        const holidaysForMonth =
          (holidaysByYear[year] || [])
            .filter((date) => date.startsWith(monthKey))
            .map((date) => ({ date, name: "Feriado" })) || []

        return getWorkingMonthMetrics({
          monthKey,
          holidays: holidaysForMonth,
          hoursPerWorkday: contractConfig.hoursPerWorkday,
          hourlyRate: contractConfig.hourlyRate
        })
      }),
    [
      monthKeys,
      holidaysByYear,
      contractConfig.hoursPerWorkday,
      contractConfig.hourlyRate
    ]
  )

  const projectedRevenueByMonth = useMemo(
    () =>
      Object.fromEntries(
        monthlyWorkMetrics.map((metrics) => [
          metrics.monthKey,
          contractConfig.incomeMode === "pj"
            ? getPjProjectedRevenueForMonth({
                contractConfig,
                monthKey: metrics.monthKey,
                holidays:
                  (holidaysByYear[Number(metrics.monthKey.split("-")[0])] || [])
                    .filter((date) => date.startsWith(metrics.monthKey))
                    .map((date) => ({ date, name: "Feriado" }))
              })
            : getCltProjectedRevenueForMonth(contractConfig, metrics.monthKey)
        ])
      ),
    [monthlyWorkMetrics, contractConfig, holidaysByYear]
  )

  const timeline = useMemo(
    () =>
      buildProjectionTimeline({
        cards,
        transactions,
        fixedCosts,
        installmentPlans,
        goalsMonthlyContribution,
        targetMonth,
        monthsForward: 12,
        projectedRevenueByMonth
      }),
    [
      cards,
      transactions,
      fixedCosts,
      installmentPlans,
      goalsMonthlyContribution,
      targetMonth,
      projectedRevenueByMonth
    ]
  )

  const firstMonth = timeline[0]
  const firstMonthWork = monthlyWorkMetrics[0]
  const usesHistoricalCostAverage =
    firstMonth ? firstMonth.averageHistoricalCosts !== null : false
  const dailySpendPaceInsight = useMemo(() => {
    if (targetMonth !== currentMonthKey) {
      return null
    }

    return getDailySpendPaceProjection({
      transactions,
      monthKey: targetMonth,
      projectedRevenue: firstMonth?.projectedRevenue || 0,
      cards,
      fixedCosts,
      installmentPlans,
      goalsMonthlyContribution,
      outlierCapValue: outlierCap.enabled ? outlierCap.value : null
    })
  }, [
    targetMonth,
    currentMonthKey,
    transactions,
    firstMonth,
    cards,
    fixedCosts,
    installmentPlans,
    goalsMonthlyContribution,
    outlierCap
  ])
  const projectedYearTotal = useMemo(
    () => timeline.reduce((sum, item) => sum + item.projectedLeftover, 0),
    [timeline]
  )
  const visibleTimeline = useMemo(
    () => timeline.slice(0, visibleMonths),
    [timeline, visibleMonths]
  )
  const categoryMonthKeys = useMemo(
    () =>
      Array.from({ length: categoryMonthsWindow }).map((_, index) =>
        addMonths(targetMonth, -(categoryMonthsWindow - 1 - index))
      ),
    [targetMonth, categoryMonthsWindow]
  )
  const categorySpendingTimeline = useMemo(
    () =>
      buildCategorySpendingTimeline({
        cards,
        transactions,
        fixedCosts,
        installmentPlans,
        monthKeys: categoryMonthKeys,
        contractConfig
      }),
    [cards, transactions, fixedCosts, installmentPlans, categoryMonthKeys, contractConfig]
  )
  const categoryChartSeriesIds = useMemo(() => {
    const totalsByCategory: Record<string, number> = {}
    categorySpendingTimeline.forEach((month) => {
      Object.entries(month.categories).forEach(([categoryId, amount]) => {
        totalsByCategory[categoryId] = (totalsByCategory[categoryId] || 0) + amount
      })
    })

    const sortedCategoryIds = Object.entries(totalsByCategory)
      .sort((left, right) => right[1] - left[1])
      .map(([categoryId]) => categoryId)

    const topCategoryIds = sortedCategoryIds.slice(0, MAX_CATEGORY_SERIES)
    return sortedCategoryIds.length > MAX_CATEGORY_SERIES
      ? [...topCategoryIds, OTHER_CATEGORIES_ID]
      : topCategoryIds
  }, [categorySpendingTimeline])

  // Compare only the last 2 COMPLETED months (excluding fixed costs & the in-progress current month)
  const lastClosedMonthKey = useMemo(() => addMonths(getCurrentMonthKey(), -1), [])
  const previousClosedMonthKey = useMemo(() => addMonths(getCurrentMonthKey(), -2), [])

  const closedMonthsCategoryTotals = useMemo(() => {
    const prevMap = getCategoryBreakdownForMonth({
      cards,
      transactions,
      fixedCosts: [],
      installmentPlans: [],
      monthKey: previousClosedMonthKey,
      contractConfig
    })
    const currMap = getCategoryBreakdownForMonth({
      cards,
      transactions,
      fixedCosts: [],
      installmentPlans: [],
      monthKey: lastClosedMonthKey,
      contractConfig
    })

    const allCategoryIds = Array.from(
      new Set([...Object.keys(prevMap), ...Object.keys(currMap)])
    )
      .filter(
        (id) => id !== INSTALLMENTS_CATEGORY_ID && id !== MANUAL_ADJUSTMENT_CATEGORY_ID
      )
      .map((id) => ({
        id,
        name: getCategoryDisplayName(id),
        previous: prevMap[id] || 0,
        current: currMap[id] || 0
      }))
      .filter((item) => item.previous > 0 || item.current > 0)
      .sort((a, b) => b.current + b.previous - (a.current + a.previous))

    return allCategoryIds
  }, [cards, transactions, previousClosedMonthKey, lastClosedMonthKey, contractConfig])

  const drillableClosedCategories = useMemo(
    () =>
      closedMonthsCategoryTotals.filter(
        (item) =>
          item.id !== INSTALLMENTS_CATEGORY_ID && item.id !== MANUAL_ADJUSTMENT_CATEGORY_ID
      ),
    [closedMonthsCategoryTotals]
  )

  const [selectedClosedCategoryId, setSelectedClosedCategoryId] = useState<string>("")

  const effectiveClosedCategoryId = useMemo(() => {
    if (selectedClosedCategoryId === "__all__") {
      return "__all__"
    }
    if (
      selectedClosedCategoryId &&
      drillableClosedCategories.some((c) => c.id === selectedClosedCategoryId)
    ) {
      return selectedClosedCategoryId
    }
    return drillableClosedCategories[0]?.id ?? "__all__"
  }, [selectedClosedCategoryId, drillableClosedCategories])

  const closedComparisonItems = useMemo(() => {
    if (effectiveClosedCategoryId === "__all__") {
      return closedMonthsCategoryTotals
    }

    const prevSubs = getSubcategoryBreakdownForMonth({
      cards,
      transactions,
      fixedCosts: [],
      monthKey: previousClosedMonthKey,
      categoryId: effectiveClosedCategoryId,
      contractConfig
    })
    const currSubs = getSubcategoryBreakdownForMonth({
      cards,
      transactions,
      fixedCosts: [],
      monthKey: lastClosedMonthKey,
      categoryId: effectiveClosedCategoryId,
      contractConfig
    })

    return Array.from(new Set([...Object.keys(prevSubs), ...Object.keys(currSubs)]))
      .map((subId) => ({
        id: subId,
        name: getSubcategoryDisplayName(effectiveClosedCategoryId, subId),
        previous: prevSubs[subId] || 0,
        current: currSubs[subId] || 0
      }))
      .filter((item) => item.previous > 0 || item.current > 0)
  }, [
    effectiveClosedCategoryId,
    closedMonthsCategoryTotals,
    cards,
    transactions,
    previousClosedMonthKey,
    lastClosedMonthKey,
    contractConfig
  ])

  const closedComparisonHighlight = useMemo(() => {
    if (closedComparisonItems.length === 0) {
      return null
    }
    let topIncrease: { name: string; diff: number } | null = null
    let topDecrease: { name: string; diff: number } | null = null

    for (const item of closedComparisonItems) {
      const diff = item.current - item.previous
      if (diff > 0.01 && (!topIncrease || diff > topIncrease.diff)) {
        topIncrease = { name: item.name, diff }
      }
      if (diff < -0.01 && (!topDecrease || diff < topDecrease.diff)) {
        topDecrease = { name: item.name, diff }
      }
    }

    return { topIncrease, topDecrease }
  }, [closedComparisonItems])
  const installmentTimelineRows = useMemo(() => {
    if (monthKeys.length === 0) {
      return []
    }

    const windowStartIndex = monthKeyToIndex(monthKeys[0])
    const windowEndIndex = monthKeyToIndex(monthKeys[monthKeys.length - 1])

    return installmentPlans
      .map((plan) => {
        const planStartIndex = monthKeyToIndex(plan.startMonth)
        const planEndIndex = planStartIndex + plan.totalInstallments - 1

        if (planEndIndex < windowStartIndex || planStartIndex > windowEndIndex) {
          return null
        }

        return {
          id: plan.id,
          name: plan.name,
          installmentValue: plan.installmentValue,
          totalInstallments: plan.totalInstallments,
          remainingCount: getInstallmentRemainingCount(plan, targetMonth),
          startIndex: Math.max(planStartIndex, windowStartIndex) - windowStartIndex,
          endIndex: Math.min(planEndIndex, windowEndIndex) - windowStartIndex,
          endMonthKey: `${Math.floor(planEndIndex / 12)}-${String((planEndIndex % 12) + 1).padStart(2, "0")}`
        }
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((left, right) => left.endIndex - right.endIndex || left.startIndex - right.startIndex)
  }, [installmentPlans, monthKeys, targetMonth])
function formatShortMonthLabel(monthKey: string) {
  if (!monthKey) return ""
  const [year, month] = monthKey.split("-")
  const date = new Date(Number(year), Number(month) - 1, 1)
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "2-digit"
  })
    .format(date)
    .replace(" de ", "/")
    .replace(".", "")
}

  const activeMonthlyInstallmentsTotal = useMemo(
    () =>
      installmentTimelineRows.reduce(
        (sum, row) => (row.startIndex === 0 ? sum + row.installmentValue : sum),
        0
      ),
    [installmentTimelineRows]
  )

  const installmentGanttOption = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        formatter: (params: unknown) => {
          const { dataIndex, seriesName } = params as { dataIndex: number; seriesName: string }
          if (seriesName !== "Ativo") {
            return ""
          }

          const row = installmentTimelineRows[dataIndex]
          if (!row) {
            return ""
          }

          return `${row.name}<br/>${formatCurrency(row.installmentValue)}/mês · ${row.totalInstallments}x total · ${row.remainingCount} restante(s)`
        }
      },
      grid: { left: 16, right: 112, top: 8, bottom: 24, containLabel: true },
      xAxis: {
        type: "value",
        min: 0,
        max: monthKeys.length,
        interval: 1,
        axisLabel: {
          color: "#a1a1aa",
          fontSize: 11,
          formatter: (value: number) => formatShortMonthLabel(monthKeys[value] || "")
        },
        splitLine: { lineStyle: { color: "#27272a" } }
      },
      yAxis: {
        type: "category",
        data: installmentTimelineRows.map((row) => row.name),
        axisLabel: { color: "#a1a1aa", fontSize: 11 },
        axisLine: { lineStyle: { color: "#3f3f46" } }
      },
      series: [
        {
          name: "offset",
          type: "bar",
          stack: "gantt",
          silent: true,
          tooltip: { show: false },
          itemStyle: { color: "transparent" },
          data: installmentTimelineRows.map((row) => row.startIndex)
        },
        {
          name: "Ativo",
          type: "bar",
          stack: "gantt",
          barWidth: 14,
          label: {
            show: true,
            position: "right",
            color: "#d4d4d8",
            fontSize: 11,
            formatter: (params: unknown) => {
              const { dataIndex } = params as { dataIndex: number }
              const row = installmentTimelineRows[dataIndex]
              if (!row) return ""
              return `${formatCurrency(row.installmentValue)} · ${row.remainingCount}x`
            }
          },
          data: installmentTimelineRows.map((row) => ({
            value: row.endIndex - row.startIndex + 1,
            itemStyle: {
              color: row.remainingCount <= 2 ? "#10b981" : "#818cf8",
              borderRadius: 4
            }
          }))
        }
      ]
    }),
    [installmentTimelineRows, monthKeys]
  )
  const installmentDropInsight = useMemo(() => {
    let bestDrop = 0
    let bestMonthKey = ""

    for (let index = 1; index < timeline.length; index += 1) {
      const previous = timeline[index - 1]
      const current = timeline[index]
      const drop = previous.installmentsTotal - current.installmentsTotal
      if (drop > bestDrop) {
        bestDrop = drop
        bestMonthKey = current.monthKey
      }
    }

    if (bestDrop <= 0 || !bestMonthKey) {
      return null
    }

    return {
      monthKey: bestMonthKey,
      dropAmount: bestDrop
    }
  }, [timeline])
  const installmentEndingInsight = useMemo(() => {
    const currentEnding = installmentPlans
      .filter((plan) => {
        const progress = getInstallmentProgress(plan, targetMonth)
        return progress.isActive && progress.currentInstallment === plan.totalInstallments
      })
      .map((plan) => ({
        id: plan.id,
        name: plan.name,
        value: plan.installmentValue
      }))

    const nextMonthKey = addMonths(targetMonth, 1)
    const nextEnding = installmentPlans
      .filter((plan) => {
        const progress = getInstallmentProgress(plan, nextMonthKey)
        return progress.isActive && progress.currentInstallment === plan.totalInstallments
      })
      .map((plan) => ({
        id: plan.id,
        name: plan.name,
        value: plan.installmentValue
      }))

    return {
      currentMonthKey: targetMonth,
      nextMonthKey,
      currentEnding,
      nextEnding,
      currentEndingTotal: currentEnding.reduce((sum, item) => sum + item.value, 0),
      nextEndingTotal: nextEnding.reduce((sum, item) => sum + item.value, 0)
    }
  }, [installmentPlans, targetMonth])

  const cashflowChartOption = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      color: ["#f43f5e", "#10b981", "#22d3ee"],
      tooltip: {
        trigger: "axis",
        valueFormatter: (value) => formatCurrency(Number(value || 0))
      },
      legend: {
        top: 0,
        textStyle: { color: "#a1a1aa", fontSize: 11 }
      },
      grid: {
        left: 12,
        right: 12,
        top: 40,
        bottom: 12,
        containLabel: true
      },
      xAxis: {
        type: "category",
        data: visibleTimeline.map((item) => getMonthLabel(item.monthKey)),
        axisLabel: { color: "#a1a1aa", fontSize: 11 },
        axisLine: { lineStyle: { color: "#3f3f46" } }
      },
      yAxis: {
        type: "value",
        axisLabel: {
          color: "#a1a1aa",
          formatter: (value: number) => `R$ ${Math.round(value).toLocaleString("pt-BR")}`
        },
        splitLine: { lineStyle: { color: "#27272a" } }
      },
      series: [
        {
          name: "Compromissos",
          type: "line",
          smooth: true,
          data: visibleTimeline.map((item) => item.committedCosts),
          lineStyle: { width: 2 },
          symbolSize: 6
        },
        {
          name: contractConfig.incomeMode === "pj" ? "Receita PJ" : "Receita CLT",
          type: "line",
          smooth: true,
          data: visibleTimeline.map((item) => item.projectedRevenue),
          lineStyle: { width: 2.5 },
          symbolSize: 6
        },
        {
          name: "Sobra estimada",
          type: "line",
          smooth: true,
          data: visibleTimeline.map((item) => item.projectedLeftover),
          areaStyle: { opacity: 0.12 },
          lineStyle: { width: 2.5 },
          symbolSize: 6
        }
      ]
    }),
    [visibleTimeline, contractConfig.incomeMode]
  )

  const cumulativeBalanceChartOption = useMemo<EChartsOption>(
    () => {
      const lastIndex = visibleTimeline.length - 1
      return {
        backgroundColor: "transparent",
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          valueFormatter: (value) => formatCurrency(Number(value || 0))
        },
        grid: {
          left: 12,
          right: 12,
          top: 28,
          bottom: 12,
          containLabel: true
        },
        xAxis: {
          type: "category",
          data: visibleTimeline.map((item) => getMonthLabel(item.monthKey)),
          axisLabel: { color: "#a1a1aa", fontSize: 11 },
          axisLine: { lineStyle: { color: "#3f3f46" } }
        },
        yAxis: {
          type: "value",
          axisLabel: {
            color: "#a1a1aa",
            formatter: (value: number) => `R$ ${Math.round(value).toLocaleString("pt-BR")}`
          },
          splitLine: { lineStyle: { color: "#27272a" } }
        },
        series: [
          {
            name: "Saldo acumulado",
            type: "bar",
            barMaxWidth: 36,
            data: visibleTimeline.map((item, idx) => ({
              value: item.cumulativeBalance,
              itemStyle: {
                borderRadius: [6, 6, 0, 0],
                color:
                  idx === lastIndex
                    ? item.cumulativeBalance >= 0
                      ? "#818cf8"
                      : "#f43f5e"
                    : "rgba(161, 161, 170, 0.35)"
              },
              label:
                idx === 0 || idx === lastIndex
                  ? {
                      show: true,
                      position: item.cumulativeBalance >= 0 ? "top" : "bottom",
                      color: idx === lastIndex ? "#c7d2fe" : "#a1a1aa",
                      fontSize: 11,
                      fontWeight: idx === lastIndex ? 600 : 400,
                      formatter: () => formatCurrency(item.cumulativeBalance)
                    }
                  : { show: false }
            }))
          }
        ]
      }
    },
    [visibleTimeline]
  )

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-3 md:gap-5 md:p-5">
      {!embedded && (
        <DismissibleInfoCard
          storageKey="info-card-projections"
          title="Como usar Projeções"
          description="Projeções simulam os próximos meses com base no histórico e no planejamento."
          items={[
            "Selecione o mês inicial para recalcular a janela de 12 meses.",
            "Acompanhe os gastos diários semana a semana navegando pelas setas.",
            "Veja compromissos (incluindo aportes de metas), receita projetada e saldo acumulado no gráfico.",
            "Funciona para PJ e CLT, respeitando o modo de renda configurado no planejamento."
          ]}
        />
      )}
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        {!embedded && (
          <div>
            <h1 className="text-xl font-semibold text-zinc-100">Projeções</h1>
            <p className="text-sm text-zinc-400">
              Evolução mensal baseada nas sobras reais das transações e nos compromissos do Planejamento.
            </p>
          </div>
        )}
        <MonthPicker
          value={targetMonth}
          onChange={setTargetMonth}
          onReset={() => setTargetMonth(currentMonthKey)}
          ariaLabel="Mês inicial da projeção"
          title="Mês inicial da projeção"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs uppercase tracking-wide text-zinc-400">Sobra do mês (estimada)</div>
            {targetMonth === currentMonthKey && (
              <button
                type="button"
                onClick={() => {
                  setOutlierValueDraft(outlierCap.value ? String(outlierCap.value) : "")
                  setIsOutlierModalOpen(true)
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                  outlierCap.enabled
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
                title="Ajustar cálculo de sobra por gasto diário"
              >
                <Settings2 size={11} />
                Limite de gasto
              </button>
            )}
          </div>
          <NumberTicker
            className={`mt-1 text-xl font-semibold ${
              (firstMonth?.projectedLeftover || 0) >= 0 ? "text-emerald-300" : "text-amber-300"
            }`}
            value={firstMonth?.projectedLeftover || 0}
            format={formatCurrency}
          />
          {usesHistoricalCostAverage && (
            <p className="mt-1 text-xs text-zinc-500">
              Receita menos a média de gastos dos últimos 3 meses.
            </p>
          )}
          {dailySpendPaceInsight && dailySpendPaceInsight.daysElapsed > 0 && (
            <p className="mt-1 text-[11px] leading-snug text-zinc-500">
              Gastando {formatCurrency(dailySpendPaceInsight.averageDailyExpense)}/dia, seu saldo no fim do mês
              será de{" "}
              <span
                className={
                  dailySpendPaceInsight.projectedBalance >= 0 ? "text-emerald-400" : "text-amber-400"
                }
              >
                {formatCurrency(dailySpendPaceInsight.projectedBalance)}
              </span>
              {outlierCap.enabled && dailySpendPaceInsight.outlierExpensesCount > 0 && (
                <>
                  {" "}
                  (excluindo {dailySpendPaceInsight.outlierExpensesCount === 1
                    ? "1 gasto pontual"
                    : `${dailySpendPaceInsight.outlierExpensesCount} gastos pontuais`}{" "}
                  acima de {formatCurrency(outlierCap.value)} da média diária, mas descontado do saldo)
                </>
              )}
              .
            </p>
          )}
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
          <div className="text-xs uppercase tracking-wide text-zinc-400">
            {usesHistoricalCostAverage ? "Gastos médios (mês)" : "Compromissos (mês)"}
          </div>
          <NumberTicker className="mt-1 text-xl font-semibold text-zinc-100" value={firstMonth?.committedCosts || 0} format={formatCurrency} />
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
          <div className="text-xs uppercase tracking-wide text-zinc-400">
            {contractConfig.incomeMode === "pj" ? "Receita PJ (mês)" : "Receita CLT (mês)"}
          </div>
          <NumberTicker className="mt-1 text-xl font-semibold text-zinc-100" value={firstMonth?.projectedRevenue || 0} format={formatCurrency} />
          <p className="mt-1 text-xs text-zinc-500">
            {contractConfig.incomeMode === "pj"
              ? `${firstMonthWork?.businessDays || 0} dias úteis · ${firstMonthWork?.workableHours || 0}h`
              : `Salário líquido mensal: ${formatCurrency(contractConfig.cltNetSalary)}`}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
          <div className="text-xs uppercase tracking-wide text-zinc-400">Resultado 12 meses</div>
          <NumberTicker className={`mt-1 text-xl font-semibold ${projectedYearTotal >= 0 ? "text-emerald-300" : "text-amber-300"}`} value={projectedYearTotal} format={formatCurrency} />
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
        <div className="text-xs uppercase tracking-wide text-zinc-400">Virada dos parcelamentos</div>
        <div className="mt-2 space-y-3">
          {installmentEndingInsight.currentEnding.length > 0 ? (
            <div>
              <p className="text-sm text-zinc-200">
                Em <span className="font-semibold text-zinc-100">{getMonthLabel(installmentEndingInsight.currentMonthKey)}</span>, acabam{" "}
                <span className="font-semibold text-emerald-300">
                  {formatCurrency(installmentEndingInsight.currentEndingTotal)}/mês
                </span>
                .
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                {installmentEndingInsight.currentEnding.map((item) => item.name).join(" · ")}.
              </p>
            </div>
          ) : (
            <p className="text-sm text-zinc-400">
              Nenhuma parcela termina em {getMonthLabel(installmentEndingInsight.currentMonthKey)}.
            </p>
          )}

          {installmentEndingInsight.nextEnding.length > 0 && (
            <div>
              <p className="text-sm text-zinc-200">
                No mês seguinte, <span className="font-semibold text-zinc-100">{getMonthLabel(installmentEndingInsight.nextMonthKey)}</span>, deixam de pesar{" "}
                <span className="font-semibold text-emerald-300">
                  {formatCurrency(installmentEndingInsight.nextEndingTotal)}/mês
                </span>
                .
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                {installmentEndingInsight.nextEnding.map((item) => item.name).join(" · ")}.
              </p>
            </div>
          )}

          {!installmentEndingInsight.nextEnding.length && installmentDropInsight && (
            <p className="text-sm text-zinc-400">
              Próxima queda relevante em{" "}
              <span className="font-semibold text-zinc-200">
                {getMonthLabel(installmentDropInsight.monthKey)}
              </span>{" "}
              com redução de{" "}
              <span className="font-semibold text-emerald-300">
                {formatCurrency(installmentDropInsight.dropAmount)}/mês
              </span>
              .
            </p>
          )}
        </div>
      </div>

      <WeeklyDailyExpenses
        transactions={transactions}
        cards={cards}
        targetMonth={targetMonth}
        outlierCap={outlierCap}
        onOpenOutlierModal={() => {
          setOutlierValueDraft(outlierCap.value ? String(outlierCap.value) : "")
          setIsOutlierModalOpen(true)
        }}
      />

      {calendarError && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {calendarError}
        </div>
      )}

      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
        <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">
            Evolução mensal ({isMobile ? "resumo mensal" : "gráfico"})
          </h2>
          <div className="grid grid-cols-1 gap-2 md:flex">
            <SelectField
              className="h-9 py-2 text-xs"
              value={String(visibleMonths)}
              onChange={(event) => setVisibleMonths(Number(event.target.value))}
            >
              <option value="3">3 meses</option>
              <option value="6">6 meses</option>
              <option value="12">12 meses</option>
            </SelectField>
          </div>
        </div>
        {!isMobile ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3">
              <p className="mb-1 text-xs font-medium text-zinc-300">
                Fluxo mensal (Receita, Compromissos e Sobra)
              </p>
              <ReactEChartsCore
                echarts={echarts}
                option={cashflowChartOption}
                style={{ height: 260, width: "100%" }}
                notMerge
                lazyUpdate
              />
            </div>
            <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3">
              <p className="mb-1 text-xs font-medium text-zinc-300">
                Saldo acumulado (eixo próprio)
              </p>
              <ReactEChartsCore
                echarts={echarts}
                option={cumulativeBalanceChartOption}
                style={{ height: 260, width: "100%" }}
                notMerge
                lazyUpdate
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5">
            {visibleTimeline.map((item) => (
              <div
                key={item.monthKey}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2 border-b border-zinc-800/70 pb-1.5">
                  <span className="text-xs font-semibold capitalize text-zinc-100">
                    {getMonthLabel(item.monthKey)}
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      item.projectedLeftover >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    Sobra: {formatCurrency(item.projectedLeftover)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <p className="text-zinc-500">Receita</p>
                    <p className="font-semibold tabular-nums text-zinc-200">
                      {formatCurrency(item.projectedRevenue)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Compromissos</p>
                    <p className="font-semibold tabular-nums text-zinc-200">
                      {formatCurrency(item.committedCosts)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-zinc-500">Saldo acum.</p>
                    <p
                      className={`font-semibold tabular-nums ${
                        item.cumulativeBalance >= 0 ? "text-indigo-300" : "text-rose-400"
                      }`}
                    >
                      {formatCurrency(item.cumulativeBalance)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
        <div className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Gastos por categoria ao longo dos meses</h2>
            <p className="text-xs text-zinc-500">
              Composição real dos gastos (transações, custos fixos e parcelas) até {getMonthLabel(targetMonth)}.
            </p>
          </div>
          <SelectField
            className="h-9 py-2 text-xs"
            value={String(categoryMonthsWindow)}
            onChange={(event) => setCategoryMonthsWindow(Number(event.target.value))}
          >
            <option value="3">3 meses</option>
            <option value="6">6 meses</option>
            <option value="12">12 meses</option>
          </SelectField>
        </div>
        {categorySpendingTimeline.some((month) => Object.keys(month.categories).length > 0) ? (
          <div className="flex flex-col gap-5">
            <CategorySmallMultiples
              timeline={categorySpendingTimeline}
              categoryIds={categoryChartSeriesIds}
              otherCategoryId={OTHER_CATEGORIES_ID}
              selectedCategoryId={effectiveClosedCategoryId}
              onSelectCategory={(categoryId) => {
                if (drillableClosedCategories.some((c) => c.id === categoryId)) {
                  setSelectedClosedCategoryId(categoryId)
                }
              }}
              getCategoryName={getCategoryDisplayName}
              getMonthLabel={getMonthLabel}
              formatCurrency={formatCurrency}
            />

            {closedMonthsCategoryTotals.length > 0 && (
              <div className="border-t border-zinc-800 pt-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-300">
                      Detalhamento dos últimos 2 meses fechados
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      {getMonthLabel(previousClosedMonthKey)} → {getMonthLabel(lastClosedMonthKey)} (exclui gastos fixos e o mês em andamento).
                    </p>
                  </div>
                </div>

                <div className="mb-3 flex flex-wrap gap-1.5">
                  {drillableClosedCategories.slice(0, 6).map((cat) => {
                    const active = effectiveClosedCategoryId === cat.id
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedClosedCategoryId(cat.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-300"
                            : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                        }`}
                      >
                        {cat.name}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedClosedCategoryId("__all__")}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      effectiveClosedCategoryId === "__all__"
                        ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-300"
                        : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    Todas as categorias
                  </button>
                </div>

                {closedComparisonHighlight &&
                  (closedComparisonHighlight.topIncrease ||
                    closedComparisonHighlight.topDecrease) && (
                    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-xs">
                      {closedComparisonHighlight.topIncrease && (
                        <span className="text-zinc-300">
                          Maior alta:{" "}
                          <strong className="text-rose-400">
                            {closedComparisonHighlight.topIncrease.name} (+
                            {formatCurrency(closedComparisonHighlight.topIncrease.diff)})
                          </strong>
                        </span>
                      )}
                      {closedComparisonHighlight.topDecrease && (
                        <span className="text-zinc-300">
                          Maior redução:{" "}
                          <strong className="text-emerald-400">
                            {closedComparisonHighlight.topDecrease.name} (
                            {formatCurrency(closedComparisonHighlight.topDecrease.diff)})
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                {closedComparisonItems.length > 0 ? (
                  <CategoryComparisonDumbbell
                    items={closedComparisonItems}
                    currentLabel={getMonthLabel(lastClosedMonthKey)}
                    previousLabel={getMonthLabel(previousClosedMonthKey)}
                    formatCurrency={formatCurrency}
                  />
                ) : (
                  <p className="py-3 text-xs text-zinc-500">
                    Sem subcategorias registradas para esta categoria nesses dois meses.
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-zinc-400">
            Sem gastos registrados no período selecionado.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 md:p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Linha do tempo dos parcelamentos</h2>
            <p className="text-xs text-zinc-500">
              Quando cada parcelamento ativo termina, a partir de {getMonthLabel(monthKeys[0])}.
            </p>
          </div>
          {installmentTimelineRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Termina em até 2 meses
              </span>
              <span className="inline-flex items-center gap-1.5 text-zinc-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" />
                Em andamento
              </span>
              <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-semibold tabular-nums text-zinc-100">
                Total ativo: {formatCurrency(activeMonthlyInstallmentsTotal)}/mês
              </span>
            </div>
          )}
        </div>
        {installmentTimelineRows.length > 0 ? (
          <>
            {/* Mobile: a list with a 12-month strip per plan; the Gantt chart is unreadable at this width */}
            <ul className="divide-y divide-zinc-800 md:hidden">
              {installmentTimelineRows.map((row) => (
                <li key={row.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-medium text-zinc-100">{row.name}</p>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-zinc-100">
                      {formatCurrency(row.installmentValue)}
                      <span className="text-xs font-normal text-zinc-500">/mês</span>
                    </p>
                  </div>
                  <div className="mt-0.5 flex justify-between gap-3 text-xs text-zinc-500">
                    <span>
                      termina em{" "}
                      {new Date(`${row.endMonthKey}-01T00:00:00`).toLocaleDateString("pt-BR", {
                        month: "short",
                        year: "numeric"
                      })}
                    </span>
                    <span className="tabular-nums">
                      {row.remainingCount} {row.remainingCount === 1 ? "restante" : "restantes"}
                    </span>
                  </div>
                  <div
                    className="mt-2 grid gap-0.5"
                    style={{ gridTemplateColumns: `repeat(${monthKeys.length}, minmax(0, 1fr))` }}
                    aria-hidden="true"
                  >
                    {monthKeys.map((monthKey, index) => (
                      <span
                        key={monthKey}
                        className={`h-1.5 rounded-sm ${
                          index >= row.startIndex && index <= row.endIndex
                            ? row.remainingCount <= 2
                              ? "bg-emerald-500"
                              : "bg-indigo-400"
                            : "bg-zinc-800"
                        }`}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <ReactEChartsCore
                echarts={echarts}
                option={installmentGanttOption}
                style={{ height: Math.max(120, installmentTimelineRows.length * 34 + 40), width: "100%" }}
                notMerge
                lazyUpdate
              />
            </div>
          </>
        ) : (
          <p className="py-6 text-center text-sm text-zinc-400">
            Nenhum parcelamento ativo nos próximos 12 meses.
          </p>
        )}
      </div>

      {isOutlierModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setIsOutlierModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">Sobra por gasto diário</h3>
              <button
                type="button"
                onClick={() => setIsOutlierModalOpen(false)}
                className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs leading-snug text-zinc-400">
              Compras pontuais e não recorrentes (aluguel, uma compra grande) podem inflar sua média
              de gasto diário e distorcer a projeção de sobra do mês. Ative essa opção e informe um
              valor de limite: qualquer transação igual ou acima dele é ignorada no cálculo da
              média diária, mas continua sendo descontada do saldo final normalmente.
            </p>

            <label className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5">
              <span className="text-sm text-zinc-200">Ativar limite de gasto</span>
              <button
                type="button"
                role="switch"
                aria-checked={outlierCap.enabled}
                onClick={() =>
                  setOutlierCap((current) => ({ ...current, enabled: !current.enabled }))
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                  outlierCap.enabled ? "bg-emerald-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                    outlierCap.enabled ? "left-5" : "left-0.5"
                  }`}
                />
              </button>
            </label>

            <div className="mt-3">
              <label className="mb-1 block text-xs text-zinc-400">
                Considerar como gasto pontual a partir de
              </label>
              <input
                type="number"
                min={0}
                step="1"
                inputMode="decimal"
                disabled={!outlierCap.enabled}
                value={outlierValueDraft}
                onChange={(event) => setOutlierValueDraft(event.target.value)}
                placeholder="Ex.: 500"
                className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50"
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsOutlierModalOpen(false)}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const parsedValue = Number(outlierValueDraft.replace(",", "."))
                  setOutlierCap((current) => ({
                    enabled: current.enabled,
                    value: Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0
                  }))
                  setIsOutlierModalOpen(false)
                }}
                className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
