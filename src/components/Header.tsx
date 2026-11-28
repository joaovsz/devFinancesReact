import { useEffect, useRef, useState } from "react"
import { motion } from "framer-motion"
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Menu, Moon, RefreshCw, Sun, User } from "lucide-react"
import { Link, NavLink } from "react-router-dom"
import Logo from "./icons/Logo"
import { getDockItems } from "./MagicDock"
import { useTransactionStore } from "../store/useTransactionStore"
import { getCurrentMonthKey, getMonthLabel } from "../utils/projections"

type HeaderProps = {
  theme: "dark" | "light"
  onToggleTheme: () => void
  userEmail?: string | null
  onSignOut?: () => void
  onSync?: () => Promise<boolean>
  canAccessCommerce?: boolean
}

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

export const Header = ({
  theme,
  onToggleTheme,
  userEmail,
  onSignOut,
  onSync,
  canAccessCommerce = false
}: HeaderProps) => {
  const activeMonthKey = useTransactionStore((state) => state.activeMonthKey)
  const setActiveMonthKey = useTransactionStore((state) => state.setActiveMonthKey)
  const resetActiveMonthKey = useTransactionStore((state) => state.resetActiveMonthKey)
  const isCurrentOperationalMonth = activeMonthKey === getCurrentMonthKey()
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false)
  const [isNavMenuOpen, setIsNavMenuOpen] = useState(false)
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(
    () => Number(activeMonthKey.split("-")[0]) || new Date().getFullYear()
  )
  const [syncState, setSyncState] = useState<"idle" | "loading" | "updated" | "ok">("idle")
  const activeMonthLabel = (() => {
    const label = getMonthLabel(activeMonthKey).replace(" de ", " ")
    return label.charAt(0).toUpperCase() + label.slice(1)
  })()

  function toggleMonthPicker() {
    setIsMonthPickerOpen((current) => {
      const next = !current
      if (next) {
        const parsedYear = Number(activeMonthKey.split("-")[0])
        setPickerYear(
          Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : new Date().getFullYear()
        )
      }
      return next
    })
  }
  const navigationItems = getDockItems(canAccessCommerce)
  const accountMenuRef = useRef<HTMLDivElement | null>(null)
  const navMenuRef = useRef<HTMLDivElement | null>(null)
  const monthPickerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setIsAccountMenuOpen(false)
      }
      if (!navMenuRef.current?.contains(event.target as Node)) {
        setIsNavMenuOpen(false)
      }
      if (!monthPickerRef.current?.contains(event.target as Node)) {
        setIsMonthPickerOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMonthPickerOpen(false)
        setIsAccountMenuOpen(false)
        setIsNavMenuOpen(false)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  return (
    <header className="bg-zinc-950 border-b border-zinc-900">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3.5 md:px-8 xl:max-w-7xl xl:px-10 2xl:max-w-[1500px] 2xl:px-12">
        <div className="flex w-full items-center justify-between md:w-auto md:justify-start md:gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="transition hover:opacity-90 inline-flex items-center" title="Swift Finances">
              <Logo className="text-zinc-100" />
            </Link>
          </div>

          <div className="relative shrink-0 md:hidden" ref={navMenuRef}>
            <button
              type="button"
              onClick={() => setIsNavMenuOpen((current) => !current)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 shadow-sm"
              aria-label="Abrir menu de navegação"
              title="Menu"
            >
              <Menu size={18} />
            </button>

            {isNavMenuOpen && (
              <div className="fixed inset-0 z-20 bg-zinc-950/80 backdrop-blur-sm md:absolute md:left-0 md:top-full md:mt-2 md:bg-transparent md:backdrop-blur-none">
                <div className="fixed inset-x-4 top-20 bottom-24 rounded-2xl border border-zinc-800 bg-zinc-900 p-3 shadow-2xl shadow-zinc-950/40 md:static md:w-[220px] md:rounded-xl md:p-2">
                  <div className="flex items-center justify-between border-b border-zinc-800 px-2 py-3 md:block md:px-2 md:py-2">
                    <div className="text-xs uppercase tracking-wide text-zinc-500 md:text-[10px]">
                      Navegação
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsNavMenuOpen(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-200 md:hidden"
                      aria-label="Fechar menu"
                    >
                      <Menu size={16} />
                    </button>
                  </div>
                  <div className="mt-3 grid gap-2 overflow-y-auto md:mt-2 md:space-y-1">
                    {navigationItems.map((item) => {
                    const Icon = item.icon
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setIsNavMenuOpen(false)}
                      >
                        {({ isActive }) => (
                          <div
                            className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-3 text-base transition md:min-h-0 md:rounded-lg md:px-3 md:py-2 md:text-sm ${
                              isActive
                                ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                                : "border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-700 hover:text-zinc-100"
                            }`}
                          >
                            <Icon size={20} className="md:h-4 md:w-4" />
                            <span>{item.label}</span>
                          </div>
                        )}
                      </NavLink>
                    )
                  })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex w-full items-center gap-2 md:ml-auto md:w-auto">
          {/* Mês Operacional Padronizado em h-10 */}
          <div
            ref={monthPickerRef}
            className="relative flex h-10 items-center rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 sm:px-3 gap-2 transition hover:border-zinc-700 focus-within:border-emerald-500/80 focus-within:ring-2 focus-within:ring-emerald-500/20 shadow-sm flex-1 min-w-0 md:flex-none"
            title="Mês operacional de conciliação e projeção"
          >
            <button
              type="button"
              onClick={toggleMonthPicker}
              aria-label="Mês operacional"
              aria-haspopup="dialog"
              aria-expanded={isMonthPickerOpen}
              className="flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left md:w-[170px] md:flex-none"
            >
              <span className="flex min-w-0 items-center gap-2">
                <CalendarDays size={15} className="shrink-0 text-zinc-400" />
                <span className="truncate text-sm font-medium text-zinc-100">{activeMonthLabel}</span>
              </span>
              <ChevronDown
                size={14}
                className={`shrink-0 text-zinc-400 transition-transform ${
                  isMonthPickerOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            <div className="h-4 w-px bg-zinc-800 shrink-0" />
            <button
              type="button"
              onClick={() => {
                resetActiveMonthKey()
                setIsMonthPickerOpen(false)
              }}
              disabled={isCurrentOperationalMonth}
              className="h-6 px-2 rounded-md bg-zinc-950 border border-zinc-800 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100 hover:bg-zinc-800/60 disabled:cursor-not-allowed disabled:opacity-40 shrink-0"
              title="Voltar para o mês corrente"
            >
              Hoje
            </button>

            {isMonthPickerOpen && (
              <div
                role="dialog"
                aria-label="Selecionar mês operacional"
                className="absolute left-0 top-full z-30 mt-2 w-[264px] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-800 bg-zinc-900 p-3 shadow-2xl shadow-zinc-950/40"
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
                  <span className="text-sm font-semibold text-zinc-100 tabular-nums">{pickerYear}</span>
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
                    const isSelected = monthKey === activeMonthKey
                    const isCurrentMonth = monthKey === getCurrentMonthKey()
                    return (
                      <button
                        key={monthKey}
                        type="button"
                        onClick={() => {
                          setActiveMonthKey(monthKey)
                          setIsMonthPickerOpen(false)
                        }}
                        className={`h-9 rounded-lg border text-xs font-medium transition ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                            : isCurrentMonth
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

          <motion.button
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            disabled={syncState === "loading"}
            onClick={async () => {
              setSyncState("loading")
              try {
                const hasNew = onSync ? await onSync() : false
                if (hasNew) {
                  setSyncState("updated")
                  setTimeout(() => window.location.reload(), 800)
                } else {
                  setSyncState("ok")
                  setTimeout(() => setSyncState("idle"), 2500)
                }
              } catch {
                setSyncState("idle")
              }
            }}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition disabled:cursor-wait shrink-0 shadow-sm ${
              syncState === "ok" || syncState === "updated"
                ? "border-emerald-600 bg-emerald-500/15 text-emerald-400"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            }`}
            title="Sincronizar dados do aplicativo"
            aria-label="Sincronizar"
          >
            <RefreshCw
              size={14}
              className={syncState === "loading" ? "animate-spin" : ""}
            />
            <span className="hidden sm:inline">
              {syncState === "loading"
                ? "Sincronizando..."
                : syncState === "ok"
                  ? "Atualizado"
                  : syncState === "updated"
                    ? "Novo dado!"
                    : "Sincronizar"}
            </span>
          </motion.button>

          <motion.button
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={onToggleTheme}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition shadow-sm ${
              theme === "dark"
                ? "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
                : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:text-zinc-900"
            }`}
            title={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </motion.button>

          <div className="relative shrink-0" ref={accountMenuRef}>
            <motion.button
              whileHover={{ y: -1, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setIsAccountMenuOpen((current) => !current)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 shadow-sm"
              aria-label="Abrir menu da conta"
              title="Conta"
            >
              <User size={17} />
            </motion.button>

            {isAccountMenuOpen && (
              <div className="absolute right-0 top-full z-20 mt-2 min-w-[220px] rounded-xl border border-zinc-800 bg-zinc-900 p-2 shadow-2xl shadow-zinc-950/40">
                <div className="border-b border-zinc-800 px-2 py-2">
                  <div className="text-[10px] uppercase tracking-wide text-zinc-500">Conta</div>
                  <div className="mt-1 break-all text-sm text-zinc-200">
                    {userEmail || "Sem sessao ativa"}
                  </div>
                </div>
                {onSignOut ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAccountMenuOpen(false)
                      onSignOut()
                    }}
                    className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-left text-sm text-zinc-200 transition hover:border-zinc-500 hover:text-zinc-100"
                  >
                    Sair
                  </button>
                ) : (
                  <div className="mt-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-400">
                    Menu local para teste
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
