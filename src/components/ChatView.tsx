import { useState } from 'react';
import { Send, Loader2, AlertCircle } from 'lucide-react';
import type { ConversationMessage, WorkspaceState } from '../types/domain';

interface ChatViewProps {
  state: WorkspaceState;
  onAddMessage: (msg: ConversationMessage) => void;
}

export function ChatView({ state, onAddMessage }: ChatViewProps) {
  const [selectedAgentId, setSelectedAgentId] = useState(state.agents[0]?.id || '');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAgent = state.agents.find((a) => a.id === selectedAgentId) || state.agents[0];
  const channelId = selectedAgent?.teamId || state.teams[0]?.id || 'team-platform';
  const channelMessages = state.messages.filter(
    (m) => m.channelId === channelId && m.projectId === state.activeProjectId
  );

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !selectedAgent) return;

    const userText = draft.trim();
    const userMsg: ConversationMessage = {
      id: `msg-${Date.now()}`,
      projectId: state.activeProjectId,
      channelId,
      senderName: 'You',
      senderRole: 'Team Owner',
      isUser: true,
      body: userText,
      createdAt: new Date().toISOString(),
    };

    onAddMessage(userMsg);
    setDraft('');
    setSending(true);
    setError(null);

    try {
      const resp = await fetch('/api/team/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          agentName: selectedAgent.name,
          agentRole: selectedAgent.role,
          systemPrompt: selectedAgent.systemPrompt,
          repoName: state.activeRepo.fullName,
          history: channelMessages.slice(-6).map((m) => ({ sender: m.senderName, body: m.body })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Could not retrieve reply from the agent.');
        return;
      }
      onAddMessage({
        id: `msg-${Date.now() + 1}`,
        projectId: state.activeProjectId,
        channelId,
        senderName: selectedAgent.name,
        senderRole: selectedAgent.role,
        isUser: false,
        agentId: selectedAgent.id,
        body: data.reply,
        createdAt: new Date().toISOString(),
        tokenCount: data.tokensUsed,
      });
    } catch {
      setError('Network request failed while reaching the server.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-medium text-ink-muted">Direct &amp; Team Room Messaging · Live Gemini Interactions API</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Conversations</h1>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="rounded-xl border border-border-hairline bg-surface p-4 lg:col-span-4">
          <h2 className="px-2 text-xs font-semibold text-ink-secondary">Select Specialist to Message</h2>
          <div className="mt-2 space-y-1">
            {state.agents.map((agent) => {
              const active = agent.id === selectedAgent?.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => {
                    setSelectedAgentId(agent.id);
                    setError(null);
                  }}
                  className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active ? 'bg-accent-soft text-ink' : 'hover:bg-surface-muted text-ink-secondary'
                  }`}
                >
                  <p className="text-sm font-medium text-ink">
                    {agent.name}{agent.isLead ? ' · Lead' : ''}
                  </p>
                  <p className="text-xs text-ink-muted">{agent.role} · {agent.modelTier} tier</p>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="flex h-[540px] flex-col rounded-xl border border-border-hairline bg-surface lg:col-span-8">
          <div className="border-b border-border-hairline px-5 py-3.5">
            <h2 className="text-sm font-semibold text-ink">
              {selectedAgent?.name} · {selectedAgent?.role}
            </h2>
            <p className="text-xs text-ink-muted">
              Context: {state.activeRepo.fullName} · Replies powered by Gemini Interactions API
            </p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {channelMessages.length === 0 ? (
              <p className="py-10 text-center text-xs text-ink-muted">
                No messages in this channel yet. Send an instruction to start coordinating.
              </p>
            ) : (
              channelMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isUser ? 'items-end' : 'items-start'}`}
                >
                  <p className="mb-1 text-[11px] text-ink-muted">
                    {msg.senderName} · {msg.senderRole}
                    {msg.tokenCount ? ` · ${msg.tokenCount} tok` : ''}
                  </p>
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.isUser
                        ? 'bg-accent text-white'
                        : 'border border-border-hairline bg-canvas/60 text-ink'
                    }`}
                  >
                    {msg.body}
                  </div>
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="mx-5 mb-2 flex items-start gap-2 rounded-lg border border-critical/25 bg-red-50/70 p-2.5 text-xs text-critical">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border-hairline p-4">
            <input
              type="text"
              aria-label={`Message ${selectedAgent?.name || 'agent'}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Ask ${selectedAgent?.name || 'Lead'} to plan, review, or coordinate…`}
              className="flex-1 rounded-lg border border-border-hairline bg-canvas/40 px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
