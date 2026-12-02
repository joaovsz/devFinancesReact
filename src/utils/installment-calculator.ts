import { formatCurrencyFromNumber, formatCurrencyInput, parseCurrencyInput } from "./currency-input"

export type InstallmentAmountSource = "total" | "installment"

export type InstallmentAmountSyncInput = {
  totalValue: string
  installmentValue: string
  totalInstallments: string
  source: InstallmentAmountSource
}

export type InstallmentAmountSyncResult = {
  totalValue: string
  installmentValue: string
  source: InstallmentAmountSource
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Updates the per-installment value automatically from the total purchase value and installment count.
 */
export function syncInstallmentAmountsFromTotal(
  rawTotalValue: string,
  totalInstallments: string
): InstallmentAmountSyncResult {
  const formattedTotal = formatCurrencyInput(rawTotalValue)
  const totalNumeric = parseCurrencyInput(formattedTotal)
  const count = Number(totalInstallments)

  if (totalNumeric > 0 && Number.isInteger(count) && count >= 1) {
    const unitNumeric = roundCurrency(totalNumeric / count)
    return {
      totalValue: formattedTotal,
      installmentValue: formatCurrencyFromNumber(unitNumeric),
      source: "total"
    }
  }

  return {
    totalValue: formattedTotal,
    installmentValue: "",
    source: "total"
  }
}

/**
 * Updates the total purchase value automatically from the per-installment value and installment count.
 */
export function syncInstallmentAmountsFromUnit(
  rawInstallmentValue: string,
  totalInstallments: string
): InstallmentAmountSyncResult {
  const formattedUnit = formatCurrencyInput(rawInstallmentValue)
  const unitNumeric = parseCurrencyInput(formattedUnit)
  const count = Number(totalInstallments)

  if (unitNumeric > 0 && Number.isInteger(count) && count >= 1) {
    const totalNumeric = roundCurrency(unitNumeric * count)
    return {
      totalValue: formatCurrencyFromNumber(totalNumeric),
      installmentValue: formattedUnit,
      source: "installment"
    }
  }

  return {
    totalValue: "",
    installmentValue: formattedUnit,
    source: "installment"
  }
}

/**
 * Recomputes the derived installment amount field when the installment count changes,
 * preserving whichever amount field was last edited by the user.
 */
export function syncInstallmentAmountsOnCountChange(
  input: InstallmentAmountSyncInput
): InstallmentAmountSyncResult {
  if (input.source === "installment") {
    return syncInstallmentAmountsFromUnit(input.installmentValue, input.totalInstallments)
  }

  return syncInstallmentAmountsFromTotal(input.totalValue, input.totalInstallments)
}
