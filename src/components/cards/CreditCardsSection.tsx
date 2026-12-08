import { Plus } from "lucide-react"
import { CreditCard as CardType } from "../../types/card"
import { getCreditCardUsageSummaries } from "../../utils/domain/creditCards"
import { getMonthLabel } from "../../utils/projections"
import { NumberTicker } from "../magic/NumberTicker"
import { formatCurrency } from "../Transactions"
import { DismissibleInfoCard } from "../ui/DismissibleInfoCard"

export type CreditCardUsageItem = ReturnType<typeof getCreditCardUsageSummaries>[number]

type CreditCardsSectionProps = {
  currentMonth: string
  cardUsage: CreditCardUsageItem[]
  totalInvoicesForMonth: number
  totalCreditUsed: number
  totalCreditLimit: number
  onAddCard: () => void
  onEditCard: (card: CardType) => void
  onOpenInvoice: (cardId: string) => void
}

function getCardBrandColor(cardName: string, currentColor: string) {
  const lower = cardName.toLowerCase()
  if (lower.includes("ourocard")) {
    return "#FFCD00"
  }
  if (
    lower.includes("azul") &&
    (!currentColor ||
      currentColor === "#005183" ||
      currentColor === "#64748B" ||
      currentColor === "#10B981" ||
      currentColor === "#EC7000")
  ) {
    return "#002C6C"
  }
  return currentColor || "#10B981"
}

function hexToRgba(hex: string, alpha: number) {
  const normalized = hex.replace("#", "")
  const bigint = parseInt(
    normalized.length === 3
      ? normalized.split("").map((char) => char + char).join("")
      : normalized,
    16
  )
  const r = (bigint >> 16) & 255
  const g = (bigint >> 8) & 255
  const b = bigint & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function getUsageBarColor(ratio: number) {
  if (ratio > 0.85) return "bg-rose-500"
  if (ratio > 0.6) return "bg-amber-400"
  return "bg-emerald-500"
}

export function CreditCardsSection({
  currentMonth,
  cardUsage,
  totalInvoicesForMonth,
  totalCreditUsed,
  totalCreditLimit,
  onAddCard,
  onEditCard,
  onOpenInvoice
}: CreditCardsSectionProps) {
  return (
    <article className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5 lg:col-span-12">
      <DismissibleInfoCard
        storageKey="info-card-credit-cards"
        title="Como usar Meus Cartões"
        description="Aqui você acompanha limite usado/disponível e gerencia cada cartão."
        items={[
          "Clique em 'Editar' ou dê duplo clique no cartão para abrir a edição.",
          "Você pode alterar limite, fechamento, vencimento, cor da marca ou remover.",
          "Acompanhe o limite e faturas previstas vs. lançadas em tempo real."
        ]}
      />

      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-zinc-100">Meus cartões</h2>
          <p className="mt-0.5 text-sm text-zinc-400">Faturas de {getMonthLabel(currentMonth)}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-lg font-semibold tabular-nums text-zinc-100">
            <NumberTicker value={totalInvoicesForMonth} format={formatCurrency} />
          </div>
          <div className="text-xs text-zinc-500">total de faturas</div>
        </div>
      </div>

      {cardUsage.length > 0 && totalCreditLimit > 0 && (
        <div className="mb-4">
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"
            role="progressbar"
            aria-label="Uso do limite total de crédito"
            aria-valuenow={Math.round(Math.min((totalCreditUsed / totalCreditLimit) * 100, 100))}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full transition-all ${getUsageBarColor(
                totalCreditUsed / totalCreditLimit
              )}`}
              style={{
                width: `${Math.min((totalCreditUsed / Math.max(totalCreditLimit, 1)) * 100, 100)}%`
              }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs text-zinc-400">
            <span className="tabular-nums">
              {formatCurrency(totalCreditUsed)} de {formatCurrency(totalCreditLimit)} usados
            </span>
            <span className="tabular-nums">
              {totalCreditLimit > totalCreditUsed
                ? `${formatCurrency(totalCreditLimit - totalCreditUsed)} disponível`
                : "Limite atingido"}
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {cardUsage.map((card) => {
          const brandColor = getCardBrandColor(card.name, card.brandColor)
          const usageRatio = Math.min(card.usagePercentage / 100, 1)
          return (
            <div
              key={card.id}
              className="group relative w-full self-start rounded-xl border p-2.5 select-none transition hover:border-zinc-500"
              style={{
                aspectRatio: "2.2 / 1",
                borderColor: hexToRgba(brandColor, 0.65),
                background: `linear-gradient(135deg, ${hexToRgba(brandColor, 0.22)}, var(--card-gradient-end))`
              }}
              onDoubleClick={() => onEditCard(card)}
            >
              <div className="flex h-full flex-col justify-between">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-zinc-100" title={card.name}>
                    {card.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[11px] tabular-nums text-zinc-300">
                      Fecha {card.closeDay} · Vence {card.dueDay}
                    </span>
                    {card.logoUrl ? (
                      <img
                        src={card.logoUrl}
                        alt={card.name}
                        className="h-6 w-6 rounded-full bg-white object-contain p-0.5 shadow-sm"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = "none"
                        }}
                      />
                    ) : (
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: brandColor }} />
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-2 rounded-full transition-all ${getUsageBarColor(usageRatio)}`}
                      style={{ width: `${Math.min(card.usagePercentage, 100)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-100">
                    <span>
                      Usado: <NumberTicker className="font-black" value={card.used} format={formatCurrency} />
                    </span>
                    <span>
                      Disponível:{" "}
                      <NumberTicker className="font-black" value={card.available} format={formatCurrency} />
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold text-zinc-100">
                      <p>Fatura prevista: {formatCurrency(card.currentInvoice)}</p>
                      <p className="font-medium text-zinc-300">
                        Lançada: {formatCurrency(card.postedInvoice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEditCard(card)}
                        className="text-[11px] text-zinc-400 underline-offset-2 transition hover:text-zinc-200 hover:underline"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(card.id)}
                        className="text-[11px] text-zinc-500 underline-offset-2 transition hover:text-zinc-300 hover:underline"
                      >
                        Ver fatura
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
        <div
          className="w-full self-start rounded-xl border border-zinc-700/80 bg-zinc-950 p-2.5"
          style={{ aspectRatio: "2.2 / 1" }}
        >
          <button
            className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-400 transition hover:text-zinc-200"
            onClick={onAddCard}
            type="button"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-zinc-200">
              <Plus size={20} />
            </span>
            <span className="text-xs font-medium">Adicionar cartão</span>
          </button>
        </div>
      </div>
    </article>
  )
}
