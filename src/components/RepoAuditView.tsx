import { useState } from 'react';
import { ExternalLink, Loader2, Search, AlertCircle, Plus } from 'lucide-react';
import {
  buildRepoUpgradeRecommendations,
  computeRepoReadinessFindings,
} from '../lib/orchestration';
import type { RepoAnalysis, RepoUpgradeRecommendation } from '../types/domain';

interface RepoAuditViewProps {
  activeRepo: RepoAnalysis;
  onRepoAnalyzed: (repo: RepoAnalysis) => void;
  onAddRecommendationAsTask: (rec: RepoUpgradeRecommendation) => void;
  onGoToExport: () => void;
}

export function RepoAuditView({
  activeRepo,
  onRepoAnalyzed,
  onAddRecommendationAsTask,
  onGoToExport,
}: RepoAuditViewProps) {
  const [repoInput, setRepoInput] = useState(
    activeRepo.source === 'live_github' ? activeRepo.url : ''
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [addedRecIds, setAddedRecIds] = useState<string[]>([]);

  const recommendations = buildRepoUpgradeRecommendations(activeRepo);
  const readiness = computeRepoReadinessFindings(activeRepo);

  async function handleAnalyze(e?: React.FormEvent, overrideInput?: string) {
    if (e) e.preventDefault();
    const target = (overrideInput ?? repoInput).trim();
    if (!target) {
      setError('Enter your public GitHub repository URL or owner/repo slug.');
      return;
    }

    setLoading(true);
    setError(null);
    setStatusMessage(null);

    try {
      const resp = await fetch('/api/github/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: target }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Could not inspect this repository.');
        return;
      }
      onRepoAnalyzed(data as RepoAnalysis);
      setRepoInput(data.url);
      setAddedRecIds([]);
      setStatusMessage(`Connected live repository ${data.fullName}.`);
    } catch {
      setError('Network request failed while contacting the server.');
    } finally {
      setLoading(false);
    }
  }

  function handlePushTask(rec: RepoUpgradeRecommendation) {
    onAddRecommendationAsTask(rec);
    setAddedRecIds((prev) => (prev.includes(rec.id) ? prev : [...prev, rec.id]));
  }

  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-2">
        <p className="text-xs font-medium text-ink-muted">Live GitHub Diagnostics · Readiness Checklist</p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Connect &amp; Inspect Your Repository
        </h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Enter your own public GitHub repository to analyze its directory structure, CI workflows,
          test suite, and agent configuration files. Convert any recommended upgrade straight into a Task Board item.
        </p>
      </section>

      <section className="rounded-xl border border-border-hairline bg-surface p-6">
        <form onSubmit={handleAnalyze} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="github-repo-url" className="block text-xs font-medium text-ink-secondary">
              Your GitHub Repository URL or owner/repo
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                id="github-repo-url"
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="https://github.com/your-username/your-repo"
                className="w-full rounded-lg border border-border-hairline bg-canvas/40 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {loading ? 'Analyzing…' : 'Analyze Repository'}
          </button>
        </form>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-critical/25 bg-red-50/70 p-3 text-xs text-critical">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {statusMessage && (
          <p className="mt-3 text-xs font-medium text-nominal">{statusMessage}</p>
        )}
      </section>

      <section className="rounded-xl border border-border-hairline bg-surface p-6">
        <div className="flex flex-col gap-4 border-b border-border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-ink">{activeRepo.fullName}</h2>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {activeRepo.source === 'live_github'
                ? `${activeRepo.stars.toLocaleString()} stars · ${activeRepo.forks.toLocaleString()} forks · ${activeRepo.openIssues} open issues · ${activeRepo.license} · Live GitHub data`
                : `Starter template · Default branch ${activeRepo.defaultBranch} · Connect your GitHub URL above for live analysis`}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {activeRepo.source === 'live_github' && (
              <a
                href={activeRepo.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0"
              >
                Open on GitHub <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={onGoToExport}
              className="rounded-lg bg-ink px-3.5 py-2 text-xs font-medium text-white hover:bg-ink/90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Build Export Kit
            </button>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-ink-secondary">{activeRepo.description}</p>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div>
            <h3 className="text-xs font-semibold text-ink">Readiness Checklist</h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              {readiness.present.map((item) => (
                <li key={item} className="text-nominal">Present · {item}</li>
              ))}
              {readiness.missing.map((item) => (
                <li key={item} className="text-warning">Missing · {item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-ink">Top Directories</h3>
            <p className="mt-2 font-mono text-xs leading-relaxed text-ink-secondary">
              {activeRepo.topDirs.length ? activeRepo.topDirs.join(' · ') : 'No top-level directories returned'}
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-ink">Detected CI Workflows</h3>
            <ul className="mt-2 space-y-1 text-xs font-mono text-ink-secondary">
              {activeRepo.workflows.length ? (
                activeRepo.workflows.slice(0, 6).map((w) => <li key={w.path}>{w.name}</li>)
              ) : (
                <li className="font-sans text-warning">No GitHub Actions workflows detected — export kit includes one.</li>
              )}
            </ul>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border-hairline bg-surface">
        <div className="border-b border-border-hairline px-6 py-4">
          <h2 className="text-base font-semibold text-ink">
            Recommended Upgrades for {activeRepo.repo}
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Tailored improvements to strengthen multi-agent orchestration, context recall, security scopes, and CI automation.
          </p>
        </div>
        <div className="divide-y divide-border-hairline">
          {recommendations.map((rec) => {
            const added = addedRecIds.includes(rec.id);
            return (
              <div key={rec.id} className="flex flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl space-y-1">
                  <p className="text-xs text-ink-muted">
                    {rec.category} · {rec.priority} priority · Target <span className="font-mono text-ink">{rec.targetFile}</span>
                  </p>
                  <h3 className="text-sm font-semibold text-ink">{rec.title}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{rec.rationale}</p>
                </div>
                <button
                  type="button"
                  disabled={added}
                  onClick={() => handlePushTask(rec)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-hairline bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:border-nominal/30 disabled:bg-emerald-50 disabled:text-nominal whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {added ? 'Added to Board' : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add as Task
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
