import { describe, expect, it } from "vitest"
import { parseCurrencyInput } from "./currency-input"
import {
  syncInstallmentAmountsFromTotal,
  syncInstallmentAmountsFromUnit,
  syncInstallmentAmountsOnCountChange
} from "./installment-calculator"

describe("installment-calculator", () => {
  it("calculates installmentValue automatically when totalValue and count are provided", () => {
    const result = syncInstallmentAmountsFromTotal("120000", "12")
    expect(parseCurrencyInput(result.totalValue)).toBe(1200)
    expect(parseCurrencyInput(result.installmentValue)).toBe(100)
    expect(result.source).toBe("total")
  })

  it("calculates totalValue automatically when installmentValue and count are provided", () => {
    const result = syncInstallmentAmountsFromUnit("15000", "10")
    expect(parseCurrencyInput(result.installmentValue)).toBe(150)
    expect(parseCurrencyInput(result.totalValue)).toBe(1500)
    expect(result.source).toBe("installment")
  })

  it("keeps derived field empty while installment count is missing", () => {
    const fromTotal = syncInstallmentAmountsFromTotal("120000", "")
    expect(parseCurrencyInput(fromTotal.totalValue)).toBe(1200)
    expect(fromTotal.installmentValue).toBe("")

    const fromUnit = syncInstallmentAmountsFromUnit("15000", "")
    expect(parseCurrencyInput(fromUnit.installmentValue)).toBe(150)
    expect(fromUnit.totalValue).toBe("")
  })

  it("updates derived field when installment count changes based on last edited source", () => {
    const totalDriven = syncInstallmentAmountsOnCountChange({
      totalValue: "R$ 1.200,00",
      installmentValue: "R$ 100,00",
      totalInstallments: "6",
      source: "total"
    })
    expect(parseCurrencyInput(totalDriven.totalValue)).toBe(1200)
    expect(parseCurrencyInput(totalDriven.installmentValue)).toBe(200)

    const unitDriven = syncInstallmentAmountsOnCountChange({
      totalValue: "R$ 1.500,00",
      installmentValue: "R$ 150,00",
      totalInstallments: "12",
      source: "installment"
    })
    expect(parseCurrencyInput(unitDriven.installmentValue)).toBe(150)
    expect(parseCurrencyInput(unitDriven.totalValue)).toBe(1800)
  })

  it("clears the derived field when the active source field is cleared", () => {
    const clearedTotal = syncInstallmentAmountsFromTotal("", "12")
    expect(clearedTotal.totalValue).toBe("")
    expect(clearedTotal.installmentValue).toBe("")

    const clearedUnit = syncInstallmentAmountsFromUnit("", "12")
    expect(clearedUnit.installmentValue).toBe("")
    expect(clearedUnit.totalValue).toBe("")
  })
})
