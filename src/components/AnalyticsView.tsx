import { calculateTokenForecast } from '../lib/orchestration';
import type { BudgetConfig, WorkspaceState } from '../types/domain';

interface AnalyticsViewProps {
  state: WorkspaceState;
  onUpdateBudget: (patch: Partial<BudgetConfig>) => void;
}

export function AnalyticsView({ state, onUpdateBudget }: AnalyticsViewProps) {
  const analytics = calculateTokenForecast(state.tasks, state.agents, state.teams, state.budget);
  const maxDayTokens = Math.max(1, ...analytics.dailyUsage.map((d) => d.tokens));

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-medium text-ink-muted">Token Analytics · Smart Model Routing · Cost Protection</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Analytics &amp; Budgets</h1>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Monthly Tokens Used</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {(analytics.totalTokens / 1000).toFixed(0)}k
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {analytics.tokenBurnPct}% of {(state.budget.monthlyTokenBudget / 1000).toFixed(0)}k cap
          </p>
        </div>
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Estimated Monthly Cost</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            ${analytics.estimatedUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {analytics.usdBurnPct}% of ${state.budget.monthlyUsdBudget.toFixed(2)} budget
          </p>
        </div>
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">All-Deep Tier Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink-secondary tabular-nums">
            ${analytics.allDeepCostUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            If every agent used Deep tier
          </p>
        </div>
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Smart Routing Saved</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-nominal tabular-nums">
            ${analytics.smartRoutingSavingsUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {analytics.smartRoutingSavingsPct}% cost reduction
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-border-hairline bg-surface p-6 xl:col-span-7">
          <h2 className="text-sm font-semibold text-ink">7-Day Usage Distribution</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Costs are estimates derived from model tier rates, not provider invoices.
          </p>
          <div className="mt-6 flex h-56 items-end gap-4 border-b border-border-hairline pb-3">
            {analytics.dailyUsage.map((entry) => {
              const barPx = Math.max(16, Math.round((entry.tokens / maxDayTokens) * 168));
              return (
                <div key={entry.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {Math.round(entry.tokens / 1000)}k
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-md bg-accent/85 transition-opacity hover:bg-accent"
                    style={{ height: `${barPx}px` }}
                    title={`${entry.day}: ${entry.tokens.toLocaleString()} tokens ($${entry.usd.toFixed(2)})`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-4 text-center text-xs text-ink-secondary">
            {analytics.dailyUsage.map((entry) => (
              <span key={entry.day} className="flex-1">{entry.day}</span>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-border-hairline bg-surface p-6 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Budget Controls &amp; Circuit Breaker</h2>
            <span
              className={`text-xs font-semibold ${
                analytics.budgetState === 'exceeded'
                  ? 'text-critical'
                  : analytics.budgetState === 'warning'
                    ? 'text-warning'
                    : 'text-nominal'
              }`}
            >
              {analytics.budgetState === 'exceeded'
                ? 'Cap Reached'
                : analytics.budgetState === 'warning'
                  ? 'Warning Threshold'
                  : 'Nominal'}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="budget-tokens" className="block text-xs font-medium text-ink-secondary">
                Monthly Token Budget
              </label>
              <input
                id="budget-tokens"
                type="number"
                min={100000}
                step={100000}
                value={state.budget.monthlyTokenBudget}
                onChange={(e) =>
                  onUpdateBudget({
                    monthlyTokenBudget: Math.max(100000, Number(e.target.value) || 100000),
                  })
                }
                className="mt-1 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="budget-usd" className="block text-xs font-medium text-ink-secondary">
                  Monthly USD Cap
                </label>
                <input
                  id="budget-usd"
                  type="number"
                  min={5}
                  step={5}
                  value={state.budget.monthlyUsdBudget}
                  onChange={(e) =>
                    onUpdateBudget({
                      monthlyUsdBudget: Math.max(5, Number(e.target.value) || 5),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="budget-warn" className="block text-xs font-medium text-ink-secondary">
                  Warning Alert (%)
                </label>
                <input
                  id="budget-warn"
                  type="number"
                  min={20}
                  max={99}
                  value={state.budget.warningThresholdPct}
                  onChange={(e) =>
                    onUpdateBudget({
                      warningThresholdPct: Math.max(20, Math.min(99, Number(e.target.value) || 80)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 font-mono text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-border-hairline bg-canvas/40 p-3 text-xs text-ink">
              <input
                type="checkbox"
                checked={state.budget.circuitBreakerEnabled}
                onChange={(e) => onUpdateBudget({ circuitBreakerEnabled: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium">Enable automated circuit breaker</span>
                <span className="mt-0.5 block text-ink-secondary">
                  Pause autonomous Deep-tier runs when spend hits {state.budget.hardCapThresholdPct}% of cap.
                </span>
              </span>
            </label>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-border-hairline bg-surface">
        <div className="border-b border-border-hairline px-6 py-4">
          <h2 className="text-sm font-semibold text-ink">Spend by Model Tier</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-hairline bg-canvas/50 text-xs font-semibold text-ink-secondary">
                <th className="px-6 py-3">Model Tier</th>
                <th className="px-4 py-3 text-right">Agents</th>
                <th className="px-4 py-3 text-right">Tokens Used</th>
                <th className="px-6 py-3 text-right">Estimated Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {analytics.byTier.map((row) => (
                <tr key={row.tier}>
                  <td className="px-6 py-3 font-medium text-ink">{row.label}</td>
                  <td className="px-4 py-3 text-right font-mono text-ink-secondary tabular-nums">{row.agentCount}</td>
                  <td className="px-4 py-3 text-right font-mono text-ink-secondary tabular-nums">{row.tokens.toLocaleString()}</td>
                  <td className="px-6 py-3 text-right font-mono font-medium text-ink tabular-nums">${row.usd.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
