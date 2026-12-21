import React, { useEffect, useRef, useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { streamApi } from '../../api/client';
import { AiProviderId } from '../../types/cms';
import { field, linkButton, primaryButton, secondaryButton } from '../ui/Page';

type AgentEvent =
  | { type: 'start'; provider: AiProviderId; label: string; model: string }
  | { type: 'ping' }
  | { type: 'tool'; status: 'running' | 'done' | 'failed'; name: string; message?: string; contentId?: string; title?: string }
  | { type: 'done'; text: string; changed: boolean; stopped: boolean }
  | { type: 'error'; message: string };

interface Step { status: 'running' | 'done' | 'failed'; name: string; message?: string; contentId?: string; title?: string }
interface Run { goal: string; label: string; steps: Step[]; text: string; error: string; note: string }

const STEP_LABELS: Record<string, string> = {
  get_workspace: 'Read workspace settings',
  list_content: 'Look through content',
  get_content: 'Read content',
  create_content: 'Create content',
  save_script: 'Save script',
  save_storyboard: 'Save storyboard',
  save_caption: 'Save caption and hashtags',
};

/** Hands a whole job to the agent, which works through real planner tools on the server. */
export const AgentRun: React.FC<{ provider: AiProviderId; providerLabel: string; headers: Record<string, string>; onRunningChange: (running: boolean) => void }> = ({ provider, providerLabel, headers, onRunningChange }) => {
  const { activeWorkspaceId, contents, refreshWorkspaceData, setSelectedContentId, setActiveTab } = useCMS();
  const [goal, setGoal] = useState('');
  const [allowOverwrite, setAllowOverwrite] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [running, setRunning] = useState(false);
  const aborter = useRef<AbortController | null>(null);

  // Leaving the page stops the run; steps that already finished stay saved.
  useEffect(() => () => aborter.current?.abort(), []);
  useEffect(() => { onRunningChange(running); }, [running, onRunningChange]);
  // Another provider starts a new conversation, so one process never mixes providers.
  useEffect(() => { setRuns([]); }, [provider, activeWorkspaceId]);

  const updateRun = (change: (run: Run) => Run) => setRuns((prev) => prev.map((run, index) => (index === prev.length - 1 ? change(run) : run)));

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    const request = goal.trim();
    if (!request || running) return;
    const history = runs.filter((run) => run.text).flatMap((run) => {
      const saved = run.steps.filter((step) => step.status === 'done' && step.contentId).map((step) => `${step.name} contentId=${step.contentId} "${step.title}"`);
      return [{ role: 'user', text: run.goal }, { role: 'assistant', text: saved.length ? `${run.text}\n\nCompleted tool calls: ${saved.join('; ')}` : run.text }];
    });
    const controller = new AbortController();
    aborter.current = controller;
    setRuns((prev) => [...prev, { goal: request, label: providerLabel, steps: [], text: '', error: '', note: '' }]);
    setGoal('');
    setRunning(true);
    let finished = false;
    let touched = false;
    try {
      await streamApi<AgentEvent>(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/ai-assistant/agent`, { goal: request, provider, allowOverwrite, history }, {
        headers,
        signal: controller.signal,
        onEvent: (item) => {
          if (item.type === 'tool') {
            if (/^(create|save)_/.test(item.name)) touched = true;
            const { type: _type, ...step } = item;
            updateRun((run) => ({ ...run, steps: item.status === 'running' ? [...run.steps, step] : [...run.steps.slice(0, -1), step] }));
          } else if (item.type === 'done') {
            finished = true;
            updateRun((run) => ({ ...run, text: item.text || 'Finished.', note: item.stopped ? 'Stopped at the step limit. Ask it to continue if something is missing.' : '' }));
          } else if (item.type === 'error') {
            finished = true;
            updateRun((run) => ({ ...run, error: item.message }));
          }
        },
      });
      if (!finished) updateRun((run) => ({ ...run, error: 'The connection closed before the agent finished. Finished steps are saved.' }));
    } catch (error) {
      updateRun((run) => ({ ...run, error: controller.signal.aborted ? 'Stopped. Finished steps are saved.' : error instanceof Error ? error.message : 'Please try again.' }));
    } finally {
      setRunning(false);
      if (touched) refreshWorkspaceData();
    }
  };

  const openContent = (id: string) => { setSelectedContentId(id); setActiveTab('storyboard'); };

  return (
    <section className="max-w-3xl space-y-4 rounded-xl bg-surface p-5 shadow-card">
      {runs.length > 0 && (
        <div aria-live="polite" className="divide-y divide-line">
          {runs.map((run, index) => {
            const active = running && index === runs.length - 1;
            const results = [...new Map(run.steps.filter((step) => step.status === 'done' && step.contentId && /^(create|save)_/.test(step.name)).map((step) => [step.contentId, step.title])).entries()]
              .filter(([id]) => contents.some((item) => item.id === id));
            return (
              <article key={index} className="space-y-3 py-4 first:pt-0">
                <h3 className="whitespace-pre-wrap text-sm font-semibold text-ink">{run.goal}</h3>
                {run.steps.length > 0 && (
                  <ol className="space-y-1.5 text-[13px]">
                    {run.steps.map((step, stepIndex) => (
                      <li key={stepIndex} className="flex items-start gap-2 text-ink">
                        {step.status === 'done' ? <Check aria-label="Done" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                          : step.status === 'failed' ? <X aria-label="Failed" className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                            : active ? <RefreshCw aria-label="Running" className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted" />
                              : <X aria-label="Interrupted" className="mt-0.5 h-4 w-4 shrink-0 text-muted" />}
                        <span className="min-w-0 break-words">{STEP_LABELS[step.name] || step.name}{step.title && `: ${step.title}`}{step.message && <span className="block text-muted">{step.message}</span>}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {active && <p className="text-[13px] text-muted">{run.label} is working. This can take a few minutes.</p>}
                {run.text && <p className="max-w-[68ch] whitespace-pre-wrap text-sm leading-6 text-ink">{run.text}</p>}
                {run.note && <p className="text-[13px] text-muted">{run.note}</p>}
                {run.error && <p className="text-[13px] text-rose-800">{run.error}</p>}
                {!active && results.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {results.map(([id, title]) => <button key={id} type="button" onClick={() => openContent(id as string)} className={secondaryButton}>Open {title}</button>)}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      <form onSubmit={start} className="space-y-3">
        <div>
          <label htmlFor="agent-goal" className="mb-1 block text-[13px] font-medium text-ink">{runs.length ? 'What next?' : 'What should the agent do?'}</label>
          <textarea id="agent-goal" rows={4} maxLength={4000} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="For example, plan 2 TikTok videos about scholarships, then write the script, storyboard, and caption for each" className={field} />
          <p className="mt-1 text-[13px] text-muted">The agent saves its work straight to this workspace as new or updated content.</p>
        </div>
        <label className="flex items-start gap-2 text-[13px] text-ink">
          <input type="checkbox" checked={allowOverwrite} disabled={running} onChange={(e) => setAllowOverwrite(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
          Allow it to replace existing scripts and storyboards
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={running || !goal.trim()} className={primaryButton}>{running ? 'Working…' : 'Run agent'}</button>
          {running && <button type="button" onClick={() => aborter.current?.abort()} className={secondaryButton}>Stop</button>}
          {!running && runs.length > 0 && <button type="button" onClick={() => setRuns([])} className={linkButton}>Start over</button>}
        </div>
      </form>
    </section>
  );
};
