import { Transaction } from "../types/transaction"
import { ContractConfig, FixedCost, InstallmentPlan } from "../types/planning"
import { CreditCard } from "../types/card"
import { Holiday } from "../services/calendar"
import { getWorkingMonthMetrics } from "./business-days"

export function getCurrentMonthKey() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function getTodayDayOfMonth() {
  return new Date().getDate()
}

export function monthKeyToIndex(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  return year * 12 + (month - 1)
}

export function isMonthKeyOnOrBefore(monthKey: string, referenceMonthKey: string) {
  return monthKeyToIndex(monthKey) <= monthKeyToIndex(referenceMonthKey)
}

export function isMonthKeyAfter(monthKey: string, referenceMonthKey: string) {
  return monthKeyToIndex(monthKey) > monthKeyToIndex(referenceMonthKey)
}

export function getCardManualInvoiceAmount(card: CreditCard, monthKey: string) {
  const valueFromMap = card.manualInvoiceByMonth?.[monthKey]
  if (Number.isFinite(valueFromMap)) {
    return valueFromMap || 0
  }

  return 0
}

export function isCardInvoicePaidForMonth(card: CreditCard, monthKey: string) {
  if (!card.paidThroughMonth) {
    return false
  }

  return isMonthKeyOnOrBefore(monthKey, card.paidThroughMonth)
}

// Custos fixos de credito sem startMonth sao "ativos desde sempre"; limitamos o
// congelamento retroativo de fatura a esta janela para evitar iteracao ilimitada.
export const CREDIT_STATEMENT_BACKFILL_MONTHS = 36

export function isValidMonthKey(value?: string): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}$/.test(value)
}

export function dateToMonthKey(dateString: string) {
  if (!dateString) {
    return getCurrentMonthKey()
  }

  const [year, month] = dateString.split("-")
  return `${year}-${month}`
}

export function getDaysInMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  return new Date(year, month, 0).getDate()
}

function buildMonthDate(monthKey: string, day: number) {
  const safeDay = Math.min(Math.max(day, 1), getDaysInMonth(monthKey))
  return `${monthKey}-${String(safeDay).padStart(2, "0")}`
}

function getDayFromDate(dateString?: string) {
  if (!dateString) {
    return undefined
  }

  const [, , dayPart] = dateString.split("-")
  const day = Number(dayPart)
  if (!Number.isFinite(day) || day < 1 || day > 31) {
    return undefined
  }

  return Math.round(day)
}

function sanitizeCompetenceOffsetMonths(value?: number) {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.min(Math.max(Math.round(value || 0), 0), 12)
}

function sanitizeStartMonth(value?: string) {
  if (typeof value === "string" && /^\d{4}-\d{2}$/.test(value)) {
    return value
  }

  return undefined
}

export function sanitizeChargeDay(value?: number) {
  if (!Number.isFinite(value)) {
    return undefined
  }

  return Math.min(Math.max(Math.round(value || 0), 1), 31)
}

export function sanitizeDueOffsetMonths(value?: number) {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.min(Math.max(Math.round(value || 0), 0), 1)
}

export function getMonthDateFromDay(monthKey: string, day?: number) {
  return buildMonthDate(monthKey, sanitizeChargeDay(day) || 1)
}

export function isFixedCostActiveForMonth(cost: FixedCost, monthKey: string) {
  const startedByThisMonth = !cost.startMonth || !isMonthKeyAfter(cost.startMonth, monthKey)
  const notEndedYet = !cost.endMonth || !isMonthKeyAfter(monthKey, cost.endMonth)
  return startedByThisMonth && notEndedYet
}

export function getFixedCostOccurrenceMonthForDueMonth(
  cost: FixedCost,
  dueMonth: string
) {
  return addMonths(dueMonth, -sanitizeDueOffsetMonths(cost.dueOffsetMonths))
}

export function getFixedCostDueMonth(cost: FixedCost, occurrenceMonth: string) {
  return addMonths(occurrenceMonth, sanitizeDueOffsetMonths(cost.dueOffsetMonths))
}

export function getInstallmentOccurrenceMonthForDueMonth(
  plan: InstallmentPlan,
  dueMonth: string
) {
  return addMonths(dueMonth, -sanitizeDueOffsetMonths(plan.dueOffsetMonths))
}

export function getInstallmentDueMonth(
  plan: InstallmentPlan,
  occurrenceMonth: string
) {
  return addMonths(occurrenceMonth, sanitizeDueOffsetMonths(plan.dueOffsetMonths))
}

export function getOperationalDateForMonth(monthKey: string) {
  return buildMonthDate(monthKey, getTodayDayOfMonth())
}

export function getTodayDateKey() {
  return buildMonthDate(getCurrentMonthKey(), getTodayDayOfMonth())
}

export function isCreditChargeAlreadyPosted(input: {
  monthKey: string
  chargeDay?: number
  referenceMonthKey?: string
  referenceDay?: number
}) {
  const referenceMonthKey = input.referenceMonthKey || getCurrentMonthKey()
  const referenceDay = input.referenceDay || getTodayDayOfMonth()

  if (isMonthKeyAfter(input.monthKey, referenceMonthKey)) {
    return false
  }

  if (isMonthKeyAfter(referenceMonthKey, input.monthKey)) {
    return true
  }

  const chargeDay = sanitizeChargeDay(input.chargeDay)
  if (!chargeDay) {
    return true
  }

  return chargeDay <= referenceDay
}

export function getCltIncomeDateForMonth(contractConfig: ContractConfig, monthKey: string) {
  const competenceOffsetMonths = sanitizeCompetenceOffsetMonths(
    contractConfig.cltCompetenceOffsetMonths
  )
  const receiptMonth = addMonths(monthKey, competenceOffsetMonths)
  const payday = getDayFromDate(contractConfig.cltPaydayDate) || 5
  return buildMonthDate(receiptMonth, payday)
}

export function getCltProjectedRevenueForMonth(contractConfig: ContractConfig, monthKey: string) {
  const salary = Math.max(contractConfig.cltNetSalary, 0)
  if (salary <= 0) {
    return 0
  }

  const competenceOffsetMonths = sanitizeCompetenceOffsetMonths(
    contractConfig.cltCompetenceOffsetMonths
  )
  const startMonth =
    sanitizeStartMonth(contractConfig.incomeStartMonth) ||
    addMonths(dateToMonthKey(contractConfig.cltPaydayDate), -competenceOffsetMonths)
  if (isMonthKeyAfter(startMonth, monthKey)) {
    return 0
  }

  return salary
}

export function getPjIncomeDateForMonth(contractConfig: ContractConfig, monthKey: string) {
  const competenceOffsetMonths = sanitizeCompetenceOffsetMonths(
    contractConfig.pjCompetenceOffsetMonths
  )
  const receiptMonth = addMonths(monthKey, competenceOffsetMonths)
  const payday = getDayFromDate(contractConfig.pjPaydayDate) || 5
  return buildMonthDate(receiptMonth, payday)
}

export function getPjProjectedRevenueForMonth(input: {
  contractConfig: ContractConfig
  monthKey: string
  holidays: Holiday[]
}) {
  const competenceOffsetMonths = sanitizeCompetenceOffsetMonths(
    input.contractConfig.pjCompetenceOffsetMonths
  )
  const startMonth =
    sanitizeStartMonth(input.contractConfig.incomeStartMonth) ||
    addMonths(dateToMonthKey(input.contractConfig.pjPaydayDate), -competenceOffsetMonths)
  if (isMonthKeyAfter(startMonth, input.monthKey)) {
    return 0
  }

  return getWorkingMonthMetrics({
    monthKey: input.monthKey,
    holidays: input.holidays,
    hoursPerWorkday: input.contractConfig.hoursPerWorkday,
    hourlyRate: input.contractConfig.hourlyRate
  }).projectedRevenue
}

export function getCreditTransactionDueMonth(
  transactionDate: string,
  card: CreditCard,
  frozenStatementMonth?: string
) {
  if (isValidMonthKey(frozenStatementMonth)) {
    return addMonths(frozenStatementMonth, 1)
  }

  const closingMonth = getCreditTransactionClosingMonth(transactionDate, card)
  if (!closingMonth) {
    return dateToMonthKey(transactionDate)
  }

  return card.dueDay > card.closeDay ? closingMonth : addMonths(closingMonth, 1)
}

// Mes de fechamento fisico do ciclo. Ex.: Mercado Pago fecha em 09/06 para
// compras feitas depois de 09/05, mas essa ainda e a fatura operacional de maio.
function getCreditTransactionClosingMonth(transactionDate: string, card: CreditCard) {
  const [year, month, day] = transactionDate.split("-").map(Number)
  if (!year || !month || !day) {
    return dateToMonthKey(transactionDate)
  }

  const purchaseMonth = `${year}-${String(month).padStart(2, "0")}`
  return day <= card.closeDay ? purchaseMonth : addMonths(purchaseMonth, 1)
}

// Mes operacional da fatura mostrado no dashboard. A fatura e nomeada pelo mes
// anterior ao vencimento: compra 15/05 no ciclo que vence em 06 => fatura 05.
export function getCreditTransactionStatementMonth(
  transactionDate: string,
  card: CreditCard,
  frozenStatementMonth?: string
) {
  if (isValidMonthKey(frozenStatementMonth)) {
    return frozenStatementMonth
  }

  return addMonths(getCreditTransactionDueMonth(transactionDate, card), -1)
}

export function getCreditFixedCostStatementMonth(
  cost: FixedCost,
  occurrenceMonth: string,
  card: CreditCard
) {
  return getCreditTransactionStatementMonth(
    getMonthDateFromDay(occurrenceMonth, getCreditFixedCostChargeDay(cost, card)),
    card,
    cost.statementMonthByOccurrence?.[occurrenceMonth]
  )
}

export function getCreditFixedCostDueMonth(
  cost: FixedCost,
  occurrenceMonth: string,
  card: CreditCard
) {
  return getCreditTransactionDueMonth(
    getMonthDateFromDay(occurrenceMonth, getCreditFixedCostChargeDay(cost, card)),
    card,
    cost.statementMonthByOccurrence?.[occurrenceMonth]
  )
}

export function getCreditFixedCostChargeDay(cost: FixedCost, card: CreditCard) {
  const chargeDay = sanitizeChargeDay(cost.chargeDay)
  if (chargeDay) {
    return chargeDay
  }

  // Compatibilidade com dados antigos: fixos de credito criados antes do campo
  // chargeDay nao podem cair no dia 01, pois isso desloca a fatura para o mes anterior.
  return getLegacyCreditCycleChargeDay(card)
}

export function getCreditFixedCostTotalForMonth(input: {
  fixedCosts: FixedCost[]
  monthKey: string
  card: CreditCard
  mode?: "statement" | "due"
}) {
  const mode = input.mode || "due"
  const occurrenceMonths = [
    addMonths(input.monthKey, -2),
    addMonths(input.monthKey, -1),
    input.monthKey
  ]

  return occurrenceMonths.reduce((sum, occurrenceMonth) => {
    const totalForOccurrence = input.fixedCosts
      .filter(
        (cost) =>
          cost.paymentMethod === "credit" &&
          cost.cardId === input.card.id &&
          isFixedCostActiveForMonth(cost, occurrenceMonth)
      )
      .filter((cost) => {
        const invoiceMonth =
          mode === "statement"
            ? getCreditFixedCostStatementMonth(cost, occurrenceMonth, input.card)
            : getCreditFixedCostDueMonth(cost, occurrenceMonth, input.card)

        return invoiceMonth === input.monthKey
      })
      .reduce((total, cost) => total + cost.amount, 0)

    return sum + totalForOccurrence
  }, 0)
}

export function getCreditInstallmentStatementMonth(
  plan: InstallmentPlan,
  occurrenceMonth: string,
  card: CreditCard
) {
  return getCreditTransactionStatementMonth(
    getMonthDateFromDay(occurrenceMonth, getCreditInstallmentChargeDay(plan, card)),
    card,
    plan.statementMonthByOccurrence?.[occurrenceMonth]
  )
}

export function getCreditInstallmentDueMonth(
  plan: InstallmentPlan,
  occurrenceMonth: string,
  card: CreditCard
) {
  return getCreditTransactionDueMonth(
    getMonthDateFromDay(occurrenceMonth, getCreditInstallmentChargeDay(plan, card)),
    card,
    plan.statementMonthByOccurrence?.[occurrenceMonth]
  )
}

export function getCreditInstallmentChargeDay(plan: InstallmentPlan, card: CreditCard) {
  const chargeDay = sanitizeChargeDay(plan.chargeDay)
  if (chargeDay) {
    return chargeDay
  }

  // Compatibilidade com parcelamentos antigos sem dia de cobranca. Mantem a
  // parcela no proprio mes operacional em vez de assumir dia 01.
  return getLegacyCreditCycleChargeDay(card)
}

function getLegacyCreditCycleChargeDay(card: CreditCard) {
  return card.dueDay > card.closeDay ? card.closeDay + 1 : card.closeDay
}

// Congela o mes de fatura de uma transacao de credito no closeDay/dueDay vigentes.
// Uma vez congelado, editar o cartao depois nao reclassifica mais essa transacao.
export function freezeCreditTransactionStatementMonth(
  transaction: Transaction,
  card: CreditCard
): Transaction {
  if (transaction.paymentMethod !== "credit" || transaction.cardId !== card.id) {
    return transaction
  }

  if (isValidMonthKey(transaction.statementMonth)) {
    return transaction
  }

  return {
    ...transaction,
    statementMonth: getCreditTransactionStatementMonth(transaction.date, card)
  }
}

// Congela, por mes de ocorrencia, o mes de fatura de custos fixos de credito ja
// postados (isCreditChargeAlreadyPosted). Ocorrencias futuras ficam de fora de
// proposito: continuam dinamicas ate postarem, para refletir edicoes do cartao.
export function freezeCreditFixedCostStatementMonths(
  cost: FixedCost,
  card: CreditCard,
  referenceMonthKey: string = getCurrentMonthKey()
): FixedCost {
  if (cost.paymentMethod !== "credit" || cost.cardId !== card.id) {
    return cost
  }

  const earliestMonth =
    cost.startMonth || addMonths(referenceMonthKey, -CREDIT_STATEMENT_BACKFILL_MONTHS)
  const statementMonthByOccurrence = { ...(cost.statementMonthByOccurrence || {}) }
  const chargeDay = getCreditFixedCostChargeDay(cost, card)

  let occurrenceMonth = earliestMonth
  while (!isMonthKeyAfter(occurrenceMonth, referenceMonthKey)) {
    if (
      isFixedCostActiveForMonth(cost, occurrenceMonth) &&
      !isValidMonthKey(statementMonthByOccurrence[occurrenceMonth]) &&
      isCreditChargeAlreadyPosted({ monthKey: occurrenceMonth, chargeDay, referenceMonthKey })
    ) {
      statementMonthByOccurrence[occurrenceMonth] = getCreditTransactionStatementMonth(
        getMonthDateFromDay(occurrenceMonth, chargeDay),
        card
      )
    }
    occurrenceMonth = addMonths(occurrenceMonth, 1)
  }

  return { ...cost, statementMonthByOccurrence }
}

// Mesma logica de freezeCreditFixedCostStatementMonths, mas limitada ao intervalo
// real do parcelamento (startMonth .. startMonth + totalInstallments - 1).
export function freezeCreditInstallmentStatementMonths(
  plan: InstallmentPlan,
  card: CreditCard,
  referenceMonthKey: string = getCurrentMonthKey()
): InstallmentPlan {
  if (plan.paymentMethod !== "credit" || plan.cardId !== card.id) {
    return plan
  }

  const lastOccurrenceMonth = addMonths(plan.startMonth, plan.totalInstallments - 1)
  const statementMonthByOccurrence = { ...(plan.statementMonthByOccurrence || {}) }
  const chargeDay = getCreditInstallmentChargeDay(plan, card)

  let occurrenceMonth = plan.startMonth
  while (
    !isMonthKeyAfter(occurrenceMonth, referenceMonthKey) &&
    !isMonthKeyAfter(occurrenceMonth, lastOccurrenceMonth)
  ) {
    if (
      !isValidMonthKey(statementMonthByOccurrence[occurrenceMonth]) &&
      isCreditChargeAlreadyPosted({ monthKey: occurrenceMonth, chargeDay, referenceMonthKey })
    ) {
      statementMonthByOccurrence[occurrenceMonth] = getCreditTransactionStatementMonth(
        getMonthDateFromDay(occurrenceMonth, chargeDay),
        card
      )
    }
    occurrenceMonth = addMonths(occurrenceMonth, 1)
  }

  return { ...plan, statementMonthByOccurrence }
}

export function getCreditInstallmentTotalForMonth(input: {
  installmentPlans: InstallmentPlan[]
  monthKey: string
  card: CreditCard
  mode?: "statement" | "due"
}) {
  const mode = input.mode || "due"
  const occurrenceMonths = [
    addMonths(input.monthKey, -2),
    addMonths(input.monthKey, -1),
    input.monthKey
  ]

  return occurrenceMonths.reduce((sum, occurrenceMonth) => {
    const totalForOccurrence = input.installmentPlans
      .filter((plan) => plan.paymentMethod === "credit" && plan.cardId === input.card.id)
      .filter((plan) => getInstallmentProgress(plan, occurrenceMonth).isActive)
      .filter((plan) => {
        const invoiceMonth =
          mode === "statement"
            ? getCreditInstallmentStatementMonth(plan, occurrenceMonth, input.card)
            : getCreditInstallmentDueMonth(plan, occurrenceMonth, input.card)

        return invoiceMonth === input.monthKey
      })
      .reduce((total, plan) => total + plan.installmentValue, 0)

    return sum + totalForOccurrence
  }, 0)
}

export function getFixedCostsTotal(fixedCosts: FixedCost[]) {
  return fixedCosts.reduce((total, cost) => total + cost.amount, 0)
}

export function getNonCreditFixedCostTotalForDueMonth(
  fixedCosts: FixedCost[],
  targetMonth: string
) {
  const occurrenceMonths = [addMonths(targetMonth, -1), targetMonth]

  return occurrenceMonths.reduce((sum, occurrenceMonth) => {
    const totalForOccurrence = fixedCosts
      .filter(
        (cost) =>
          cost.paymentMethod !== "credit" &&
          isFixedCostActiveForMonth(cost, occurrenceMonth) &&
          getFixedCostDueMonth(cost, occurrenceMonth) === targetMonth
      )
      .reduce((total, cost) => total + cost.amount, 0)

    return sum + totalForOccurrence
  }, 0)
}

export function getNonCreditFixedCostTotalForOccurrenceMonth(
  fixedCosts: FixedCost[],
  targetMonth: string
) {
  return fixedCosts
    .filter(
      (cost) =>
        cost.paymentMethod !== "credit" && isFixedCostActiveForMonth(cost, targetMonth)
    )
    .reduce((total, cost) => total + cost.amount, 0)
}

export function getInstallmentPaidCount(installmentPlan: InstallmentPlan) {
  const paidInstallments = Number.isFinite(installmentPlan.paidInstallments)
    ? Math.floor(installmentPlan.paidInstallments)
    : 0

  return Math.min(Math.max(paidInstallments, 0), installmentPlan.totalInstallments)
}

export function getInstallmentProgress(
  installmentPlan: InstallmentPlan,
  targetMonth: string
) {
  const start = monthKeyToIndex(installmentPlan.startMonth)
  const target = monthKeyToIndex(targetMonth)
  // A numeracao exibida e cronologica e nao deve depender de paidInstallments.
  // Pagar uma fatura libera limite, mas nao reescreve o historico da parcela.
  const currentInstallment = target - start + 1
  const isActive =
    currentInstallment >= 1 &&
    currentInstallment <= installmentPlan.totalInstallments

  return {
    isActive,
    currentInstallment: isActive ? currentInstallment : 0
  }
}

export function getInstallmentRemainingCount(
  installmentPlan: InstallmentPlan,
  targetMonth: string
) {
  const paidInstallments = getInstallmentPaidCount(installmentPlan)
  const start = monthKeyToIndex(installmentPlan.startMonth)
  const target = monthKeyToIndex(targetMonth)

  if (target < start) {
    return Math.max(installmentPlan.totalInstallments - paidInstallments, 0)
  }

  const progress = getInstallmentProgress(installmentPlan, targetMonth)
  if (!progress.isActive) {
    return 0
  }

  const scheduledRemaining = installmentPlan.totalInstallments - progress.currentInstallment + 1
  const unpaidRemaining = installmentPlan.totalInstallments - paidInstallments

  return Math.min(scheduledRemaining, unpaidRemaining)
}

export function getInstallmentRemainingTotal(
  installmentPlan: InstallmentPlan,
  targetMonth: string
) {
  return installmentPlan.installmentValue * getInstallmentRemainingCount(installmentPlan, targetMonth)
}

export function getInstallmentRemainingTotalAfterPaidThrough(
  installmentPlan: InstallmentPlan,
  targetMonth: string,
  paidThroughMonth?: string
) {
  if (!paidThroughMonth) {
    return getInstallmentRemainingTotal(installmentPlan, targetMonth)
  }

  const firstUnpaidMonth = addMonths(paidThroughMonth, 1)
  const referenceMonth = isMonthKeyAfter(firstUnpaidMonth, targetMonth)
    ? firstUnpaidMonth
    : targetMonth
  const start = monthKeyToIndex(installmentPlan.startMonth)
  const reference = monthKeyToIndex(referenceMonth)

  if (reference < start) {
    return installmentPlan.installmentValue * installmentPlan.totalInstallments
  }

  const progress = getInstallmentProgress(installmentPlan, referenceMonth)
  if (!progress.isActive) {
    return 0
  }

  return installmentPlan.installmentValue * (installmentPlan.totalInstallments - progress.currentInstallment + 1)
}

export function getInstallmentTotalForMonth(
  installmentPlans: InstallmentPlan[],
  targetMonth: string
) {
  return installmentPlans
    .filter((plan) => getInstallmentProgress(plan, targetMonth).isActive)
    .reduce((total, plan) => total + plan.installmentValue, 0)
}

export function getNonCreditInstallmentTotalForDueMonth(
  installmentPlans: InstallmentPlan[],
  targetMonth: string
) {
  const occurrenceMonths = [addMonths(targetMonth, -1), targetMonth]

  return occurrenceMonths.reduce((sum, occurrenceMonth) => {
    const totalForOccurrence = installmentPlans
      .filter((plan) => plan.paymentMethod !== "credit")
      .filter((plan) => getInstallmentProgress(plan, occurrenceMonth).isActive)
      .filter((plan) => getInstallmentDueMonth(plan, occurrenceMonth) === targetMonth)
      .reduce((total, plan) => total + plan.installmentValue, 0)

    return sum + totalForOccurrence
  }, 0)
}

export function getMonthlyLeftoverFromTransactions(
  transactions: Transaction[],
  targetMonth: string
) {
  return transactions
    .filter((transaction) => dateToMonthKey(transaction.date) === targetMonth)
    .reduce((total, transaction) => {
      if (transaction.type === 1) {
        return total + transaction.value
      }

      return total - transaction.value
    }, 0)
}

export function getExpenseTransactionsTotalForMonth(
  transactions: Transaction[],
  targetMonth: string
) {
  return transactions
    .filter(
      (transaction) =>
        transaction.type === 2 && dateToMonthKey(transaction.date) === targetMonth
    )
    .reduce((total, transaction) => total + transaction.value, 0)
}

export function getIncomeTransactionsTotalForMonth(
  transactions: Transaction[],
  targetMonth: string
) {
  return transactions
    .filter(
      (transaction) =>
        transaction.type === 1 &&
        (transaction.competenceMonth
          ? transaction.competenceMonth === targetMonth
          : dateToMonthKey(transaction.date) === targetMonth)
    )
    .reduce((total, transaction) => total + transaction.value, 0)
}

export function getInvoicedPjRevenueForMonth(transactions: Transaction[], targetMonth: string) {
  return transactions
    .filter(
      (transaction) =>
        transaction.type === 1 &&
        transaction.categoryId === "rendas" &&
        transaction.subcategoryId === "faturamento-pj" &&
        (transaction.competenceMonth
          ? transaction.competenceMonth === targetMonth
          : dateToMonthKey(transaction.date) === targetMonth)
    )
    .reduce((total, transaction) => total + transaction.value, 0)
}

// A percentage-of-revenue fixed cost (e.g. the Brazilian "DAS" tax) is based
// on actual invoiced PJ revenue once it's logged for the month, falling back
// to the projected PJ/CLT revenue formula for months with no invoice yet.
export function getFixedCostRevenueBaseForMonth(input: {
  transactions: Transaction[]
  contractConfig: ContractConfig
  monthKey: string
  holidays?: Holiday[]
}) {
  const invoicedRevenue = getInvoicedPjRevenueForMonth(input.transactions, input.monthKey)
  if (invoicedRevenue > 0) {
    return invoicedRevenue
  }

  return input.contractConfig.incomeMode === "clt"
    ? getCltProjectedRevenueForMonth(input.contractConfig, input.monthKey)
    : getPjProjectedRevenueForMonth({
        contractConfig: input.contractConfig,
        monthKey: input.monthKey,
        holidays: input.holidays || []
      })
}

export function getFixedCostAmountForMonth(
  cost: Pick<FixedCost, "amount" | "amountMode" | "revenuePercentage">,
  revenueBase: number
) {
  if (cost.amountMode !== "percentageOfRevenue" || !cost.revenuePercentage) {
    return cost.amount
  }

  return Math.round(revenueBase * (cost.revenuePercentage / 100) * 100) / 100
}

export function getExpectedIncomeForMonth(input: {
  contractConfig: ContractConfig
  transactions: Transaction[]
  monthKey: string
  holidays: Holiday[]
}) {
  const projectedRecurringIncome =
    input.contractConfig.incomeMode === "clt"
      ? getCltProjectedRevenueForMonth(input.contractConfig, input.monthKey)
      : getPjProjectedRevenueForMonth({
          contractConfig: input.contractConfig,
          monthKey: input.monthKey,
          holidays: input.holidays
        })

  const manualIncomeTransactions = getIncomeTransactionsTotalForMonth(
    input.transactions,
    input.monthKey
  )

  return projectedRecurringIncome + manualIncomeTransactions
}

export function getAverageMonthlyLeftover(
  transactions: Transaction[],
  targetMonth: string,
  monthsBack = 3
) {
  const validMonths = Array.from({ length: monthsBack }).map((_, index) =>
    addMonths(targetMonth, -index)
  )

  const monthlyLeftovers = validMonths.map((monthKey) =>
    getMonthlyLeftoverFromTransactions(transactions, monthKey)
  )

  if (monthlyLeftovers.length === 0) {
    return 0
  }

  const total = monthlyLeftovers.reduce((sum, value) => sum + value, 0)
  return total / monthlyLeftovers.length
}

function parseLocalCycleDate(dateString: string): Date {
  const [year, month, day] = dateString.split("-").map(Number)
  return new Date(year, (month || 1) - 1, day || 1, 12, 0, 0)
}

function addDaysToCycleDateKey(dateString: string, days: number): string {
  const date = parseLocalCycleDate(dateString)
  date.setDate(date.getDate() + days)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function diffDaysBetweenCycleDates(startDateKey: string, endDateKey: string): number {
  const start = parseLocalCycleDate(startDateKey).getTime()
  const end = parseLocalCycleDate(endDateKey).getTime()
  return Math.round((end - start) / 86400000)
}

function getCardCycleStartDateKeyForPace(monthKey: string, card: CreditCard): string | null {
  const scanStart = `${addMonths(monthKey, -1)}-01`
  const scanEnd = `${monthKey}-${String(getDaysInMonth(monthKey)).padStart(2, "0")}`

  for (let dateKey = scanStart; dateKey <= scanEnd; dateKey = addDaysToCycleDateKey(dateKey, 1)) {
    if (getCreditTransactionStatementMonth(dateKey, card) === monthKey) {
      return dateKey
    }
  }

  return null
}

function getCycleStartDateKeyForPace(monthKey: string, cards: CreditCard[]): string {
  const cardStarts = cards
    .map((card) => getCardCycleStartDateKeyForPace(monthKey, card))
    .filter((dateKey): dateKey is string => Boolean(dateKey))

  if (cardStarts.length === 0) {
    return `${monthKey}-01`
  }

  return cardStarts.reduce((earliest, dateKey) => (dateKey < earliest ? dateKey : earliest))
}

function getExpenseCycleForPace(monthKey: string, cards: CreditCard[] = []) {
  const startDateKey = getCycleStartDateKeyForPace(monthKey, cards)
  const nextStartDateKey = getCycleStartDateKeyForPace(addMonths(monthKey, 1), cards)

  return {
    monthKey,
    startDateKey,
    endDateKey: addDaysToCycleDateKey(nextStartDateKey, -1)
  }
}

export function getDailySpendPaceProjection(input: {
  transactions: Transaction[]
  monthKey: string
  projectedRevenue: number
  cards?: CreditCard[]
  fixedCosts?: FixedCost[]
  installmentPlans?: InstallmentPlan[]
  goalsMonthlyContribution?: number
  knownCommittedCosts?: number
  currentBalance?: number
  outlierCapValue?: number | null
  todayDate?: string
}) {
  const now = new Date()
  const todayIso =
    input.todayDate ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`

  // Only cards with credit transactions define the expense cycle (matching WeeklyDailyExpenses)
  const usedCardIds = new Set(
    input.transactions
      .filter((tx) => tx.paymentMethod === "credit" && tx.cardId)
      .map((tx) => tx.cardId)
  )
  const cycleCards = (input.cards || []).filter((card) => usedCardIds.has(card.id))
  const cycle = getExpenseCycleForPace(input.monthKey, cycleCards)

  const daysInMonth = diffDaysBetweenCycleDates(cycle.startDateKey, cycle.endDateKey) + 1
  let daysElapsed = 0
  if (todayIso >= cycle.startDateKey && todayIso <= cycle.endDateKey) {
    daysElapsed = diffDaysBetweenCycleDates(cycle.startDateKey, todayIso) + 1
  } else if (todayIso > cycle.endDateKey) {
    daysElapsed = daysInMonth
  }
  const remainingDays = Math.max(0, daysInMonth - daysElapsed)
  const outlierCapValue =
    input.outlierCapValue != null && input.outlierCapValue > 0 ? input.outlierCapValue : null

  const pastExpenses = input.transactions.filter(
    (transaction) =>
      transaction.type === 2 &&
      transaction.date >= cycle.startDateKey &&
      transaction.date <= cycle.endDateKey &&
      transaction.date <= todayIso
  )

  // A one-off expense above the configured cap (e.g. an annual insurance
  // payment) skews the daily average up for the rest of the month even though
  // it won't repeat - it's excluded from the pace calculation.
  const outlierExpenses = outlierCapValue
    ? pastExpenses.filter((transaction) => transaction.value >= outlierCapValue)
    : []
  const outlierExpensesTotal = outlierExpenses.reduce((total, transaction) => total + transaction.value, 0)

  const discretionaryExpensesSoFar = pastExpenses
    .filter((transaction) => !outlierExpenses.includes(transaction))
    .reduce((total, transaction) => total + transaction.value, 0)

  const averageDailyExpense = daysElapsed > 0 ? discretionaryExpensesSoFar / daysElapsed : 0
  const projectedRemainingExpenses = averageDailyExpense * remainingDays

  let currentBalance: number

  if (input.currentBalance != null) {
    currentBalance = input.currentBalance
  } else if (input.cards && input.fixedCosts && input.installmentPlans) {
    const operational = getOperationalCostsForMonth({
      cards: input.cards,
      transactions: input.transactions,
      fixedCosts: input.fixedCosts,
      installmentPlans: input.installmentPlans,
      monthKey: input.monthKey
    })

    const invoicedRevenueForMonth = getInvoicedPjRevenueForMonth(input.transactions, input.monthKey)
    const manualIncomesForMonth = getIncomeTransactionsTotalForMonth(
      input.transactions,
      input.monthKey
    )
    const projectedRevenueBase = Math.max(0, input.projectedRevenue - manualIncomesForMonth)
    const revenueBaseForMonth =
      invoicedRevenueForMonth > 0 ? invoicedRevenueForMonth : projectedRevenueBase
    const percentageFixedCostsAdjustment = input.fixedCosts
      .filter(
        (cost) =>
          cost.amountMode === "percentageOfRevenue" &&
          cost.paymentMethod !== "credit" &&
          isFixedCostActiveForMonth(cost, input.monthKey)
      )
      .reduce(
        (sum, cost) => sum + (getFixedCostAmountForMonth(cost, revenueBaseForMonth) - cost.amount),
        0
      )

    const totalOperationalCosts =
      operational.total + percentageFixedCostsAdjustment + (input.goalsMonthlyContribution || 0)
    currentBalance = input.projectedRevenue - totalOperationalCosts
  } else {
    // Fallback when full cards/planning data is not provided
    const knownFutureAdHocExpenses = input.transactions
      .filter(
        (transaction) =>
          transaction.type === 2 &&
          transaction.date > todayIso &&
          transaction.date >= cycle.startDateKey &&
          transaction.date <= cycle.endDateKey
      )
      .reduce((total, transaction) => total + transaction.value, 0)
    const totalSoFar = pastExpenses.reduce((sum, t) => sum + t.value, 0) + knownFutureAdHocExpenses
    currentBalance = input.projectedRevenue - (input.knownCommittedCosts || 0) - totalSoFar
  }

  const projectedBalance = currentBalance - projectedRemainingExpenses
  const projectedTotalExpenses = input.projectedRevenue - projectedBalance

  return {
    daysElapsed,
    daysInMonth,
    remainingDays,
    averageDailyExpense,
    projectedTotalExpenses,
    projectedBalance,
    outlierExpensesTotal,
    outlierExpensesCount: outlierExpenses.length
  }
}

function getAverageMonthlyCostsFromPreviousMonths(input: {
  cards: CreditCard[]
  transactions: Transaction[]
  fixedCosts: FixedCost[]
  installmentPlans: InstallmentPlan[]
  targetMonth: string
  monthsBack?: number
}) {
  const monthsBack = input.monthsBack ?? 3
  const previousMonths = Array.from({ length: monthsBack }).map((_, index) =>
    addMonths(input.targetMonth, -(index + 1))
  )

  const allMonthsHaveExpenses = previousMonths.every(
    (monthKey) => getExpenseTransactionsTotalForMonth(input.transactions, monthKey) > 0
  )

  if (!allMonthsHaveExpenses) {
    return null
  }

  // Only the variable (day-to-day) portion of past spending is averaged here.
  // Structural commitments (fixed costs, installments) are always recomputed
  // per projected month below, so a plan ending/starting mid-window is
  // reflected immediately instead of being masked by a frozen historical total.
  const monthlyVariableCosts = previousMonths.map((monthKey) => {
    const operational = getOperationalCostsForMonth({
      cards: input.cards,
      transactions: input.transactions,
      fixedCosts: input.fixedCosts,
      installmentPlans: input.installmentPlans,
      monthKey
    })

    return operational.total - operational.fixedCostsTotal - operational.installmentsTotal
  })

  const total = monthlyVariableCosts.reduce((sum, value) => sum + value, 0)
  return total / monthlyVariableCosts.length
}

export function hasTransactionsInMonth(
  transactions: Transaction[],
  targetMonth: string
) {
  return transactions.some(
    (transaction) => dateToMonthKey(transaction.date) === targetMonth
  )
}

export function getCommittedCostsForMonth(input: {
  cards?: CreditCard[]
  transactions?: Transaction[]
  fixedCosts: FixedCost[]
  installmentPlans: InstallmentPlan[]
  monthKey: string
}) {
  const cards = input.cards || []
  const fixedCostsTotal =
    getNonCreditFixedCostTotalForDueMonth(input.fixedCosts, input.monthKey) +
    cards.reduce(
      (total, card) =>
        total +
        getCreditFixedCostTotalForMonth({
          fixedCosts: input.fixedCosts,
          monthKey: input.monthKey,
          card,
          mode: "due"
        }),
      0
    )
  const installmentsTotal =
    getNonCreditInstallmentTotalForDueMonth(input.installmentPlans, input.monthKey) +
    getInstallmentTotalForMonth(
      input.installmentPlans.filter((plan) => plan.paymentMethod === "credit"),
      input.monthKey
    )

  // Business rule: total outflows should include cash expenses PLUS the full credit card invoices.
  // A credit card invoice for a month is:
  // active installments + credit fixed costs + ad-hoc credit transactions + manualInvoiceAmount.
  const cashFixedCostsTotal = getNonCreditFixedCostTotalForDueMonth(
    input.fixedCosts,
    input.monthKey
  )
  const cashInstallmentsTotal = getNonCreditInstallmentTotalForDueMonth(
    input.installmentPlans,
    input.monthKey
  )
  const cashTransactionsTotal = (input.transactions || [])
    .filter(
      (transaction) =>
        transaction.type === 2 &&
        transaction.paymentMethod !== "credit" &&
        dateToMonthKey(transaction.date) === input.monthKey
    )
    .reduce((total, transaction) => total + transaction.value, 0)

  const creditInvoicesTotal = cards.reduce((sum, card) => {
    const creditFixedCostsTotal = getCreditFixedCostTotalForMonth({
      fixedCosts: input.fixedCosts,
      monthKey: input.monthKey,
      card,
      mode: "due"
    })

    const creditInstallmentsTotal = getCreditInstallmentTotalForMonth({
      installmentPlans: input.installmentPlans,
      monthKey: input.monthKey,
      card,
      mode: "due"
    })

    const creditTransactionsTotal = (input.transactions || [])
      .filter(
        (transaction) =>
          transaction.type === 2 &&
          transaction.paymentMethod === "credit" &&
          transaction.cardId === card.id &&
          getCreditTransactionDueMonth(transaction.date, card, transaction.statementMonth) ===
            input.monthKey
      )
      .reduce((total, transaction) => total + transaction.value, 0)

    // Ajuste manual e salvo no mes operacional da fatura, mas impacta o
    // desembolso no mes de vencimento.
    const manualInvoiceAmount = getCardManualInvoiceAmount(card, addMonths(input.monthKey, -1))

    return (
      sum +
      creditFixedCostsTotal +
      creditInstallmentsTotal +
      creditTransactionsTotal +
      manualInvoiceAmount
    )
  }, 0)

  return {
    fixedCostsTotal,
    installmentsTotal,
    total:
      cashFixedCostsTotal +
      cashInstallmentsTotal +
      cashTransactionsTotal +
      creditInvoicesTotal
  }
}

export function getOperationalCostsForMonth(input: {
  cards?: CreditCard[]
  transactions?: Transaction[]
  fixedCosts: FixedCost[]
  installmentPlans: InstallmentPlan[]
  monthKey: string
}) {
  const cashFixedCostsTotal = getNonCreditFixedCostTotalForOccurrenceMonth(
    input.fixedCosts,
    input.monthKey
  )

  const creditFixedCostsTotal = (input.cards || []).reduce(
    (total, card) =>
      total +
      getCreditFixedCostTotalForMonth({
        fixedCosts: input.fixedCosts,
        monthKey: input.monthKey,
        card,
        mode: "statement"
      }),
    0
  )

  const cashInstallmentsTotal = getInstallmentTotalForMonth(
    input.installmentPlans.filter((plan) => plan.paymentMethod !== "credit"),
    input.monthKey
  )

  const creditInstallmentsTotal = (input.cards || []).reduce(
    (total, card) =>
      total +
      getCreditInstallmentTotalForMonth({
        installmentPlans: input.installmentPlans,
        monthKey: input.monthKey,
        card,
        mode: "statement"
      }),
    0
  )

  const cashTransactionsTotal = (input.transactions || [])
    .filter(
      (transaction) =>
        transaction.type === 2 &&
        transaction.paymentMethod !== "credit" &&
        dateToMonthKey(transaction.date) === input.monthKey
    )
    .reduce((total, transaction) => total + transaction.value, 0)

  const creditTransactionsTotal = (input.transactions || [])
    .filter((transaction) => {
      if (!(transaction.type === 2 && transaction.paymentMethod === "credit")) {
        return false
      }

      const card = (input.cards || []).find((item) => item.id === transaction.cardId)
      const transactionMonth = card
        ? getCreditTransactionStatementMonth(transaction.date, card, transaction.statementMonth)
        : dateToMonthKey(transaction.date)

      return transactionMonth === input.monthKey
    })
    .reduce((total, transaction) => total + transaction.value, 0)

  const manualInvoiceAmount = (input.cards || []).reduce(
    (total, card) => total + getCardManualInvoiceAmount(card, input.monthKey),
    0
  )

  return {
    fixedCostsTotal: cashFixedCostsTotal + creditFixedCostsTotal,
    installmentsTotal: cashInstallmentsTotal + creditInstallmentsTotal,
    total:
      cashFixedCostsTotal +
      creditFixedCostsTotal +
      cashInstallmentsTotal +
      creditInstallmentsTotal +
      cashTransactionsTotal +
      creditTransactionsTotal +
      manualInvoiceAmount
  }
}

// Installments don't carry a categoryId, so they're grouped under this
// synthetic bucket instead of being dropped from the category breakdown.
export const INSTALLMENTS_CATEGORY_ID = "__installments__"
// Manual invoice adjustments also have no category of their own.
export const MANUAL_ADJUSTMENT_CATEGORY_ID = "__manual_adjustment__"

export function getCategoryBreakdownForMonth(input: {
  cards?: CreditCard[]
  transactions?: Transaction[]
  fixedCosts: FixedCost[]
  installmentPlans: InstallmentPlan[]
  monthKey: string
  contractConfig?: ContractConfig
}): Record<string, number> {
  const cards = input.cards || []
  const transactions = input.transactions || []
  const contractConfig = input.contractConfig
  const revenueBaseForMonth = contractConfig
    ? getFixedCostRevenueBaseForMonth({
        transactions,
        contractConfig,
        monthKey: input.monthKey
      })
    : 0
  const resolveFixedCostAmount = (cost: FixedCost) =>
    contractConfig ? getFixedCostAmountForMonth(cost, revenueBaseForMonth) : cost.amount
  const totals: Record<string, number> = {}
  const add = (categoryId: string, amount: number) => {
    if (!amount) {
      return
    }

    totals[categoryId] = (totals[categoryId] || 0) + amount
  }

  ;(input.transactions || [])
    .filter(
      (transaction) =>
        transaction.type === 2 &&
        transaction.paymentMethod !== "credit" &&
        dateToMonthKey(transaction.date) === input.monthKey
    )
    .forEach((transaction) => add(transaction.categoryId, transaction.value))

  ;(input.transactions || [])
    .filter((transaction) => transaction.type === 2 && transaction.paymentMethod === "credit")
    .forEach((transaction) => {
      const card = cards.find((item) => item.id === transaction.cardId)
      const statementMonth = card
        ? getCreditTransactionStatementMonth(transaction.date, card, transaction.statementMonth)
        : dateToMonthKey(transaction.date)

      if (statementMonth === input.monthKey) {
        add(transaction.categoryId, transaction.value)
      }
    })

  input.fixedCosts
    .filter(
      (cost) => cost.paymentMethod !== "credit" && isFixedCostActiveForMonth(cost, input.monthKey)
    )
    .forEach((cost) => add(cost.categoryId, resolveFixedCostAmount(cost)))

  const occurrenceMonths = [
    addMonths(input.monthKey, -2),
    addMonths(input.monthKey, -1),
    input.monthKey
  ]

  cards.forEach((card) => {
    occurrenceMonths.forEach((occurrenceMonth) => {
      input.fixedCosts
        .filter(
          (cost) =>
            cost.paymentMethod === "credit" &&
            cost.cardId === card.id &&
            isFixedCostActiveForMonth(cost, occurrenceMonth) &&
            getCreditFixedCostStatementMonth(cost, occurrenceMonth, card) === input.monthKey
        )
        .forEach((cost) => add(cost.categoryId, cost.amount))
    })
  })

  input.installmentPlans
    .filter(
      (plan) =>
        plan.paymentMethod !== "credit" && getInstallmentProgress(plan, input.monthKey).isActive
    )
    .forEach((plan) => add(INSTALLMENTS_CATEGORY_ID, plan.installmentValue))

  cards.forEach((card) => {
    occurrenceMonths.forEach((occurrenceMonth) => {
      input.installmentPlans
        .filter(
          (plan) =>
            plan.paymentMethod === "credit" &&
            plan.cardId === card.id &&
            getInstallmentProgress(plan, occurrenceMonth).isActive &&
            getCreditInstallmentStatementMonth(plan, occurrenceMonth, card) === input.monthKey
        )
        .forEach((plan) => add(INSTALLMENTS_CATEGORY_ID, plan.installmentValue))
    })
  })

  cards.forEach((card) => {
    add(MANUAL_ADJUSTMENT_CATEGORY_ID, getCardManualInvoiceAmount(card, input.monthKey))
  })

  return totals
}

export function getSubcategoryBreakdownForMonth(input: {
  cards?: CreditCard[]
  transactions?: Transaction[]
  fixedCosts: FixedCost[]
  monthKey: string
  categoryId: string
  contractConfig?: ContractConfig
}): Record<string, number> {
  const cards = input.cards || []
  const transactions = input.transactions || []
  const contractConfig = input.contractConfig
  const revenueBaseForMonth = contractConfig
    ? getFixedCostRevenueBaseForMonth({
        transactions,
        contractConfig,
        monthKey: input.monthKey
      })
    : 0
  const resolveFixedCostAmount = (cost: FixedCost) =>
    contractConfig ? getFixedCostAmountForMonth(cost, revenueBaseForMonth) : cost.amount
  const totals: Record<string, number> = {}
  const add = (subcategoryId: string | undefined, amount: number) => {
    if (!amount) {
      return
    }
    const key = subcategoryId || "outros"
    totals[key] = (totals[key] || 0) + amount
  }

  transactions
    .filter(
      (transaction) =>
        transaction.type === 2 &&
        transaction.categoryId === input.categoryId &&
        transaction.paymentMethod !== "credit" &&
        dateToMonthKey(transaction.date) === input.monthKey
    )
    .forEach((transaction) => add(transaction.subcategoryId, transaction.value))

  transactions
    .filter(
      (transaction) =>
        transaction.type === 2 &&
        transaction.categoryId === input.categoryId &&
        transaction.paymentMethod === "credit"
    )
    .forEach((transaction) => {
      const card = cards.find((item) => item.id === transaction.cardId)
      const statementMonth = card
        ? getCreditTransactionStatementMonth(transaction.date, card, transaction.statementMonth)
        : dateToMonthKey(transaction.date)

      if (statementMonth === input.monthKey) {
        add(transaction.subcategoryId, transaction.value)
      }
    })

  input.fixedCosts
    .filter(
      (cost) =>
        cost.categoryId === input.categoryId &&
        cost.paymentMethod !== "credit" &&
        isFixedCostActiveForMonth(cost, input.monthKey)
    )
    .forEach((cost) => add(cost.subcategoryId, resolveFixedCostAmount(cost)))

  const occurrenceMonths = [
    addMonths(input.monthKey, -2),
    addMonths(input.monthKey, -1),
    input.monthKey
  ]

  cards.forEach((card) => {
    occurrenceMonths.forEach((occurrenceMonth) => {
      input.fixedCosts
        .filter(
          (cost) =>
            cost.categoryId === input.categoryId &&
            cost.paymentMethod === "credit" &&
            cost.cardId === card.id &&
            isFixedCostActiveForMonth(cost, occurrenceMonth) &&
            getCreditFixedCostStatementMonth(cost, occurrenceMonth, card) === input.monthKey
        )
        .forEach((cost) => add(cost.subcategoryId, cost.amount))
    })
  })

  return totals
}

export function buildCategorySpendingTimeline(input: {
  cards: CreditCard[]
  transactions: Transaction[]
  fixedCosts: FixedCost[]
  installmentPlans: InstallmentPlan[]
  monthKeys: string[]
  contractConfig?: ContractConfig
}) {
  return input.monthKeys.map((monthKey) => ({
    monthKey,
    categories: getCategoryBreakdownForMonth({
      cards: input.cards,
      transactions: input.transactions,
      fixedCosts: input.fixedCosts,
      installmentPlans: input.installmentPlans,
      monthKey,
      contractConfig: input.contractConfig
    })
  }))
}

export function buildProjectionTimeline(input: {
  cards: CreditCard[]
  transactions: Transaction[]
  fixedCosts: FixedCost[]
  installmentPlans: InstallmentPlan[]
  goalsMonthlyContribution?: number
  targetMonth: string
  monthsForward?: number
  projectedRevenueByMonth?: Record<string, number>
}) {
  const monthsForward = input.monthsForward ?? 12
  const goalsMonthlyContribution = Math.max(input.goalsMonthlyContribution || 0, 0)
  const averageHistoricalCosts = getAverageMonthlyCostsFromPreviousMonths({
    cards: input.cards,
    transactions: input.transactions,
    fixedCosts: input.fixedCosts,
    installmentPlans: input.installmentPlans,
    targetMonth: input.targetMonth
  })

  let cumulativeBalance = 0

  return Array.from({ length: monthsForward }).map((_, index) => {
    const monthKey = addMonths(input.targetMonth, index)
    const projectedRevenueBase = input.projectedRevenueByMonth?.[monthKey] || 0
    const manualIncomesForMonth = getIncomeTransactionsTotalForMonth(
      input.transactions,
      monthKey
    )
    const projectedRevenue = projectedRevenueBase + manualIncomesForMonth
    const operational = getOperationalCostsForMonth({
      cards: input.cards,
      transactions: input.transactions,
      fixedCosts: input.fixedCosts,
      installmentPlans: input.installmentPlans,
      monthKey
    })

    // Percentage-of-revenue fixed costs (e.g. DAS) are cached in `.amount` for
    // whatever month the store last synced them to, so their contribution to
    // `operational.total` above is stale for every other month in this
    // 12-month window. Replace it with the amount each month's own revenue
    // actually implies, so a rising/falling projected revenue is reflected.
    const invoicedRevenueForMonth = getInvoicedPjRevenueForMonth(input.transactions, monthKey)
    const revenueBaseForMonth =
      invoicedRevenueForMonth > 0 ? invoicedRevenueForMonth : projectedRevenueBase
    const percentageFixedCostsAdjustment = input.fixedCosts
      .filter(
        (cost) =>
          cost.amountMode === "percentageOfRevenue" &&
          cost.paymentMethod !== "credit" &&
          isFixedCostActiveForMonth(cost, monthKey)
      )
      .reduce(
        (sum, cost) => sum + (getFixedCostAmountForMonth(cost, revenueBaseForMonth) - cost.amount),
        0
      )

    // Projected leftover should reflect what will remain:
    // projected revenue minus all outflows (cash + credit invoices + goals contribution).
    // Structural commitments (fixed costs + installments) come from this
    // month's actual plan data, so a plan ending/starting is picked up right
    // away. Only the variable/day-to-day portion falls back to the
    // historical average when this month has no transactions of its own yet.
    const structuralCosts = operational.fixedCostsTotal + operational.installmentsTotal
    const variableCosts =
      averageHistoricalCosts ?? operational.total - structuralCosts
    const committedCosts =
      structuralCosts + variableCosts + goalsMonthlyContribution + percentageFixedCostsAdjustment
    const projectedLeftover = projectedRevenue - committedCosts
    cumulativeBalance += projectedLeftover

    return {
      monthKey,
      projectedRevenue,
      projectedLeftover,
      committedCosts,
      fixedCostsTotal: operational.fixedCostsTotal + percentageFixedCostsAdjustment,
      installmentsTotal: operational.installmentsTotal,
      goalsMonthlyContribution,
      averageHistoricalCosts,
      cumulativeBalance
    }
  })
}

export function getMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  const date = new Date(year, month - 1, 1)

  return date.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric"
  })
}

export function addMonths(monthKey: string, amount: number) {
  const [year, month] = monthKey.split("-").map(Number)
  const date = new Date(year, month - 1 + amount, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}
