import { lazy, Suspense, useCallback, useEffect, useState } from "react"
import { Footer } from "./components/Footer"
import { Header } from "./components/Header"
import { MagicDock } from "./components/MagicDock"
import { Navigate, Route, Routes, useLocation } from "react-router-dom"
import { LoginPage } from "./components/auth/LoginPage"
import { useAuth } from "./context/AuthContext"
import { useSupabaseSync } from "./hooks/useSupabaseSync"
import { canAccessCommerceModule } from "./utils/featureAccess"
import { clearBootstrapReloadFlag, pullRemoteSnapshotIfNewer } from "./services/supabase-sync"
import { useTransactionStore } from "./store/useTransactionStore"

const OverviewPage = lazy(() =>
  import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage }))
)
const TransactionsPage = lazy(() =>
  import("./pages/TransactionsPage").then((m) => ({ default: m.TransactionsPage }))
)
const ProjectionsPage = lazy(() =>
  import("./pages/ProjectionsPage").then((m) => ({ default: m.ProjectionsPage }))
)
const PlanningPage = lazy(() =>
  import("./pages/PlanningPage").then((m) => ({ default: m.PlanningPage }))
)
const PlanningWorkspacePage = lazy(() =>
  import("./pages/PlanningWorkspacePage").then((m) => ({ default: m.PlanningWorkspacePage }))
)
const GoalsPage = lazy(() =>
  import("./pages/GoalsPage").then((m) => ({ default: m.GoalsPage }))
)
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
)
const CommerceDashboardPage = lazy(() =>
  import("./modules/commerce/pages/CommerceDashboardPage").then((m) => ({
    default: m.CommerceDashboardPage
  }))
)

export type ColorTheme =
  | "indigo-calm"
  | "ocean-slate"
  | "violet-focus"
  | "amber-graphite"

const COLOR_THEME_STORAGE_KEY = "devfinances-color-theme"
const COLOR_THEME_CLASSNAMES: Record<ColorTheme, string> = {
  "indigo-calm": "color-indigo-calm",
  "ocean-slate": "color-ocean-slate",
  "violet-focus": "color-violet-focus",
  "amber-graphite": "color-amber-graphite"
}

function App() {
  const { isConfigured, isLoading, user, signOut } = useAuth()
  const location = useLocation()
  const isTransactionsRoute = location.pathname === "/transacoes"
  const isLoginRoute = location.pathname === "/login"
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const storedTheme = localStorage.getItem("devfinances-theme")
    return storedTheme === "light" ? "light" : "dark"
  })
  const [colorTheme, setColorTheme] = useState<ColorTheme>(() => {
    const stored = localStorage.getItem(COLOR_THEME_STORAGE_KEY)
    if (
      stored === "indigo-calm" ||
      stored === "ocean-slate" ||
      stored === "violet-focus" ||
      stored === "amber-graphite"
    ) {
      return stored
    }

    return "indigo-calm"
  })

  useEffect(() => {
    document.documentElement.classList.toggle("theme-light", theme === "light")
    localStorage.setItem("devfinances-theme", theme)
  }, [theme])

  useEffect(() => {
    Object.values(COLOR_THEME_CLASSNAMES).forEach((className) => {
      document.documentElement.classList.remove(className)
    })
    document.documentElement.classList.add(COLOR_THEME_CLASSNAMES[colorTheme])
    localStorage.setItem(COLOR_THEME_STORAGE_KEY, colorTheme)
  }, [colorTheme])

  const syncPercentageFixedCosts = useTransactionStore((state) => state.syncPercentageFixedCosts)
  const activeMonthKey = useTransactionStore((state) => state.activeMonthKey)
  const transactions = useTransactionStore((state) => state.transactions)
  const contractConfig = useTransactionStore((state) => state.contractConfig)

  useEffect(() => {
    syncPercentageFixedCosts()
  }, [activeMonthKey, transactions, contractConfig, syncPercentageFixedCosts])

  const isRemoteAuthEnabled = isConfigured

  useSupabaseSync(isRemoteAuthEnabled ? user : null)

  const handleSync = useCallback(async () => {
    if (user && isRemoteAuthEnabled) {
      return pullRemoteSnapshotIfNewer(user, true)
    }
    syncPercentageFixedCosts()
    await new Promise((resolve) => setTimeout(resolve, 500))
    return false
  }, [user, isRemoteAuthEnabled, syncPercentageFixedCosts])

  const isAuthRequired = isRemoteAuthEnabled
  const isAuthenticated = Boolean(user)
  const canAccessCommerce = canAccessCommerceModule(user?.email)

  if (isAuthRequired && isLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 md:px-8 xl:max-w-7xl xl:px-10 2xl:max-w-[1500px] 2xl:px-12">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
            <div className="h-6 w-40 animate-pulse rounded bg-zinc-800" />
            <div className="mt-4 h-4 w-72 animate-pulse rounded bg-zinc-800" />
          </div>
        </div>
      </div>
    )
  }

  if (isAuthRequired && !isAuthenticated && !isLoginRoute) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (isAuthRequired && !isAuthenticated && isLoginRoute) {
    return <LoginPage />
  }

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden bg-zinc-950 text-zinc-100">
      <Header
        theme={theme}
        onToggleTheme={() =>
          setTheme((currentTheme) => (currentTheme === "dark" ? "light" : "dark"))
        }
        userEmail={user?.email || null}
        onSignOut={
          isAuthRequired && isAuthenticated
            ? () => {
                if (user) clearBootstrapReloadFlag(user.id)
                void signOut()
              }
            : undefined
        }
        onSync={handleSync}
        canAccessCommerce={canAccessCommerce}
      />
      <main
        className={`mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-2 md:px-8 md:pt-4 xl:max-w-7xl xl:gap-10 xl:px-10 2xl:max-w-[1500px] 2xl:px-12 ${
          isTransactionsRoute
            ? "pb-[calc(6.25rem+env(safe-area-inset-bottom))]"
            : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
        }`}
      >
        <Suspense
          fallback={
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
              <div className="h-5 w-36 animate-pulse rounded bg-zinc-800" />
              <div className="mt-4 h-28 animate-pulse rounded-xl bg-zinc-800/60" />
            </div>
          }
        >
          <Routes>
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="/" element={<OverviewPage />} />
            <Route path="/transacoes" element={<TransactionsPage />} />
            <Route path="/cartoes" element={<Navigate to="/" replace />} />
            <Route path="/planejamento" element={<PlanningPage />} />
            <Route path="/compromissos" element={<PlanningWorkspacePage />} />
            <Route path="/projecoes" element={<ProjectionsPage />} />
            <Route path="/metas" element={<GoalsPage />} />
            <Route
              path="/commerce"
              element={canAccessCommerce ? <CommerceDashboardPage /> : <Navigate to="/" replace />}
            />
            <Route
              path="/configuracoes"
              element={
                <SettingsPage
                  colorTheme={colorTheme}
                  onColorThemeChange={setColorTheme}
                />
              }
            />
          </Routes>
        </Suspense>
      </main>
      {!isTransactionsRoute && !isLoginRoute && <Footer />}
      {!isLoginRoute && <MagicDock theme={theme} canAccessCommerce={canAccessCommerce} />}
    </div>
  )
}

export default App
