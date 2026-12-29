import { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { generateExportBundle } from '../lib/orchestration';
import type { WorkspaceState } from '../types/domain';

interface ExportViewProps {
  state: WorkspaceState;
}

export function ExportView({ state }: ExportViewProps) {
  const [selectedTeamId, setSelectedTeamId] = useState(state.teams[0]?.id || '');
  const [selectedPath, setSelectedPath] = useState('AGENTS.md');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeTeam = state.teams.find((t) => t.id === selectedTeamId) || state.teams[0];
  const artifacts = activeTeam
    ? generateExportBundle(
        state.activeRepo,
        activeTeam,
        state.agents,
        state.tasks,
        state.plugins,
        state.budget
      )
    : [];

  const activeArtifact = artifacts.find((a) => a.path === selectedPath) || artifacts[0];

  async function handleCopy(path: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath((prev) => (prev === path ? null : prev)), 1800);
    } catch {
      setCopiedPath(null);
    }
  }

  function downloadFile(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.split('/').pop() || filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleDownloadBundle() {
    const combined = artifacts
      .map((a) => `===== FILE: ${a.path} =====\n\n${a.content}`)
      .join('\n\n\n');
    downloadFile(`${state.activeRepo.repo}-agent-teams-kit.txt`, combined);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            Ready to commit to {state.activeRepo.fullName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">GitHub &amp; Export Kit</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Select team to export"
            value={activeTeam?.id || ''}
            onChange={(e) => setSelectedTeamId(e.target.value)}
            className="rounded-lg border border-border-hairline bg-surface px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
          >
            {state.teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleDownloadBundle}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Full Kit
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="rounded-xl border border-border-hairline bg-surface p-4 lg:col-span-4">
          <h2 className="px-2 text-xs font-semibold text-ink-secondary">Generated Repository Files ({artifacts.length})</h2>
          <div className="mt-2 space-y-1">
            {artifacts.map((art) => {
              const active = art.path === activeArtifact?.path;
              return (
                <button
                  key={art.path}
                  type="button"
                  onClick={() => setSelectedPath(art.path)}
                  className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active ? 'bg-accent-soft text-ink' : 'hover:bg-surface-muted text-ink-secondary'
                  }`}
                >
                  <p className="truncate font-mono text-xs font-medium text-ink">{art.path}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{art.title}</p>
                </button>
              );
            })}
          </div>
        </aside>

        {activeArtifact && (
          <section className="flex flex-col rounded-xl border border-border-hairline bg-surface lg:col-span-8">
            <div className="flex flex-col gap-3 border-b border-border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="truncate font-mono text-sm font-semibold text-ink">{activeArtifact.path}</h2>
                <p className="mt-0.5 text-xs text-ink-muted">{activeArtifact.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(activeArtifact.path, activeArtifact.content)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedPath === activeArtifact.path ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-nominal" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy File
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => downloadFile(activeArtifact.path, activeArtifact.content)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Save
                </button>
              </div>
            </div>

            <pre
              className={`max-h-[520px] overflow-auto bg-[#0f172a] p-5 font-mono text-xs leading-relaxed text-slate-100 ${
                activeArtifact.language === 'markdown' ? 'whitespace-pre-wrap break-words' : ''
              }`}
            >
              <code>{activeArtifact.content}</code>
            </pre>
          </section>
        )}
      </div>
    </div>
  );
}
