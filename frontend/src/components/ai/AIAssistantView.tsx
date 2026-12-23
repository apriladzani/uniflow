import React, { useState } from 'react';
import {
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { localDateKey } from '../../utils/date';
import { AiProviderId, ContentItem, PlatformType, Scene } from '../../types/cms';
import { api } from '../../api/client';
import { BROWSER_CLAUDE_KEY, useAiProviders } from '../../api/aiProviders';
import { ProviderBlock } from '../settings/AiProvidersPanel';
import { AgentRun } from './AgentRun';
import { PageHeader, Segmented, linkButton, primaryButton, secondaryButton } from '../ui/Page';

type GeneratedScene = Omit<Scene, 'id' | 'sceneNumber'>;

interface Idea { title: string; angle: string; hook: string }
type Tool = 'agent' | 'ideas' | 'script' | 'storyboard' | 'caption';

const TOOLS: Record<Exclude<Tool, 'agent'>, { button: string; output: string; save: string }> = {
  ideas: { button: 'Suggest ideas', output: 'Content ideas', save: '' },
  script: { button: 'Write script', output: 'Script draft', save: 'Save script' },
  storyboard: { button: 'Write storyboard', output: 'Storyboard draft', save: 'Add scenes' },
  caption: { button: 'Write caption', output: 'Caption draft', save: 'Save caption' },
};

const NEW_CONTENT = '__new__';

const inputClass = 'w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50';
const labelClass = 'mb-1 block text-[13px] font-medium text-ink';

export const AIAssistantView: React.FC = () => {
  const {
    settings, members, contents, activeWorkspaceId, addContent, updateContent, appendScenes,
    setSelectedContentId, setActiveTab, showToast,
  } = useCMS();

  const [activeTool, setActiveTool] = useState<Tool>('agent');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(BROWSER_CLAUDE_KEY) || '');
  const { state: aiState, setState: setAiState, error: aiError, reload: reloadProviders } = useAiProviders(activeWorkspaceId);
  const [chosenProvider, setChosenProvider] = useState<AiProviderId | null>(null);
  const [agentRunning, setAgentRunning] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [platform, setPlatform] = useState('Instagram');
  const [pillar, setPillar] = useState('');
  const [tone, setTone] = useState('');
  const [targetDuration, setTargetDuration] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [scenes, setScenes] = useState<GeneratedScene[]>([]);
  const [caption, setCaption] = useState('');
  const [script, setScript] = useState('');
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [exportTarget, setExportTarget] = useState(NEW_CONTENT);
  const [isExporting, setIsExporting] = useState(false);

  const provider = chosenProvider ?? aiState?.defaultProvider ?? settings.aiProvider;
  const providerStatus = aiState?.providers.find((item) => item.id === provider);
  const providerLabel = provider === 'gemini' ? 'Google Gemini' : 'Claude';
  // The older per-person Claude key only matters until the workspace saves its own.
  const needsBrowserKey = provider === 'claude' && (aiState !== null || Boolean(aiError)) && !providerStatus?.configured;
  // People who manage settings save the key for the workspace right here; it is entered once.
  const canSaveKey = Boolean(aiState?.canManage && aiState.storageReady && providerStatus && !providerStatus.configured);
  const ready = Boolean(providerStatus?.configured) || (needsBrowserKey && Boolean(apiKey.trim()));
  const keyHeaders: Record<string, string> = needsBrowserKey && apiKey.trim() ? { 'x-anthropic-api-key': apiKey.trim() } : {};

  const tool = activeTool === 'agent' ? null : TOOLS[activeTool];
  const textDraft = activeTool === 'script' ? script : caption;
  const setTextDraft = activeTool === 'script' ? setScript : setCaption;
  const usesDuration = activeTool === 'storyboard' || activeTool === 'script';
  const hasOutput = activeTool === 'storyboard' ? scenes.length > 0 : activeTool === 'ideas' ? ideas.length > 0 : textDraft.length > 0;

  const handleApiKeyChange = (value: string) => {
    setApiKey(value);
    if (value.trim()) localStorage.setItem(BROWSER_CLAUDE_KEY, value.trim());
    else localStorage.removeItem(BROWSER_CLAUDE_KEY);
  };

  const generateResponse = async () => {
    if (!ready) {
      showToast('error', 'API key required', `${providerLabel} has no API key yet.`);
      return;
    }
    if (!promptInput.trim()) {
      showToast('error', 'Topic required', 'Enter a topic, campus trend, or premise first.');
      return;
    }
    setIsGenerating(true);
    setIsEditing(false);
    if (activeTool === 'storyboard') setScenes([]);
    else if (activeTool === 'ideas') setIdeas([]);
    else setTextDraft('');
    try {
      const result = await api<{ scenes?: GeneratedScene[]; ideas?: Idea[]; text?: string }>(
        '/workspaces/' + encodeURIComponent(activeWorkspaceId) + '/ai-assistant/generate',
        {
          method: 'POST',
          headers: keyHeaders,
          body: JSON.stringify({ tool: activeTool, provider, topic: promptInput, platform, pillar, tone: tone.trim() || settings.aiDefaultTone, duration: targetDuration }),
        }
      );
      if (activeTool === 'storyboard') setScenes(result.scenes || []);
      else if (activeTool === 'ideas') setIdeas(result.ideas || []);
      else setTextDraft(result.text || '');
      showToast('success', 'Draft ready', activeTool === 'ideas' ? 'Pick an idea to continue.' : 'Check it, then save it to your content.');
    } catch (error) {
      showToast('error', 'AI Assistant failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const scenesAsText = () => scenes.map((scene, index) =>
    `SCENE ${index + 1}: ${scene.title} (${scene.durationSeconds}s | ${scene.cameraAngle} | ${scene.transition})\n` +
    `- Visual: ${scene.visualDirection}\n- Audio / VO: ${scene.voiceOver}\n- On-Screen Text: ${scene.onScreenText}`
  ).join('\n\n');

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeTool === 'storyboard' ? scenesAsText() : activeTool === 'ideas' ? ideas.map((idea, index) => `${index + 1}. ${idea.title}\n${idea.angle}\nHook: ${idea.hook}`).join('\n\n') : textDraft);
    showToast('success', 'Draft copied', 'You can paste it anywhere.');
  };

  const updateGeneratedScene = (index: number, updates: Partial<GeneratedScene>) => {
    setScenes((prev) => prev.map((scene, i) => (i === index ? { ...scene, ...updates } : scene)));
  };

  const createContent = (draft: { title: string; description: string; scriptNotes?: string }) => addContent({
    ...draft,
    title: draft.title.slice(0, 150) || 'Untitled AI draft',
    platform: (settings.platforms.includes(platform as PlatformType) ? platform : settings.platforms[0] || 'Instagram') as PlatformType,
    format: platform === 'Instagram' ? 'Reels' : platform === 'TikTok' ? 'Shorts' : 'Long-form Video',
    pillar: settings.contentPillars.includes(pillar) ? pillar : settings.contentPillars[0] || '',
    priority: 'Medium',
    status: 'Scripting',
    picId: members[0]?.id || '',
    contributorIds: members[0]?.id ? [members[0].id] : [],
    targetPublishDate: (() => { const date = new Date(); date.setDate(date.getDate() + 3); return localDateKey(date); })(),
  });

  const handleExport = async () => {
    if (!hasOutput) return;
    const existing = contents.find((item) => item.id === exportTarget);
    if (activeTool === 'script' && existing?.scriptNotes?.trim() && !confirm(`Replace the script already saved in "${existing.title}"?`)) return;
    setIsExporting(true);
    try {
      let target: ContentItem | undefined;
      if (exportTarget === NEW_CONTENT) {
        // A topic filled in from an idea holds the whole idea; its title makes the better name.
        const topic = ideas.find((idea) => promptInput.startsWith(`${idea.title}. `))?.title || promptInput.trim();
        target = await createContent(activeTool === 'caption' ? { title: topic, description: caption }
          : activeTool === 'script' ? { title: topic, description: topic, scriptNotes: script }
            : { title: topic, description: `Storyboard drafted with AI Assistant: ${topic}` });
      } else {
        target = contents.find((item) => item.id === exportTarget);
        if (!target) throw new Error('The selected content no longer exists.');
      }

      let saved = true;
      if (activeTool === 'storyboard') {
        saved = await appendScenes(target, scenes);
      } else if (exportTarget !== NEW_CONTENT && activeTool === 'script') {
        saved = await updateContent(target.id, { scriptNotes: script });
      } else if (exportTarget !== NEW_CONTENT) {
        // New content already carries the caption as its description.
        const description = [target.description.trim(), `--- Caption (AI) ---\n${caption}`].filter(Boolean).join('\n\n');
        saved = await updateContent(target.id, { description });
      }
      if (!saved) return;

      showToast('success', 'Draft saved', `Saved to "${target.title}".`);
      setSelectedContentId(target.id);
      setActiveTab('storyboard');
    } catch (error) {
      showToast('error', 'Export failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const continueWithIdea = (idea: Idea) => {
    setPromptInput(`${idea.title}. ${idea.angle} Hook: ${idea.hook}`);
    setActiveTool('script');
  };

  const saveIdea = async (idea: Idea) => {
    setIsExporting(true);
    try {
      await createContent({ title: idea.title, description: `${idea.angle}\n\nHook: ${idea.hook}` });
    } catch (error) {
      showToast('error', 'Content was not created', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title={`Create content with ${providerLabel}`}>
        <Segmented
          label="What to create"
          value={activeTool}
          onChange={(tool) => { setActiveTool(tool); setIsEditing(false); }}
          options={[{ value: 'agent', label: 'Agent' }, { value: 'ideas', label: 'Ideas' }, { value: 'script', label: 'Script' }, { value: 'storyboard', label: 'Storyboard' }, { value: 'caption', label: 'Caption' }]}
        />
      </PageHeader>

      <section aria-label="AI provider" className="grid gap-4 rounded-xl bg-surface p-5 shadow-card sm:grid-cols-2">
        <div>
          <label htmlFor="ai-provider" className={labelClass}>AI provider</label>
          <select id="ai-provider" value={provider} disabled={isGenerating || agentRunning} onChange={(e) => setChosenProvider(e.target.value as AiProviderId)} className={inputClass}>
            <option value="claude">Claude</option>
            <option value="gemini">Google Gemini</option>
          </select>
          {providerStatus?.configured && <p className="mt-1 text-xs text-muted">Uses the key saved for this workspace.</p>}
          {aiError && <p className="mt-1 text-xs text-muted">Provider status could not be loaded. {aiError} <button type="button" onClick={() => void reloadProviders()} className={linkButton}>Try again</button></p>}
        </div>
        {canSaveKey && aiState && providerStatus && (
          <div className="-mt-1 -mb-4">
            <ProviderBlock key={`${activeWorkspaceId}-${provider}`} provider={providerStatus} state={aiState} isDefault={false} workspaceId={activeWorkspaceId} onChange={setAiState} />
          </div>
        )}
        {needsBrowserKey && !canSaveKey && (
          <div>
            <label htmlFor="ai-api-key" className={labelClass}>Claude API key</label>
            <div className="relative">
              <input
                id="ai-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => handleApiKeyChange(e.target.value)}
                placeholder="sk-ant-..."
                autoComplete="off"
                spellCheck={false}
                className={`${inputClass} pr-9`}
              />
              <button type="button" onClick={() => setShowKey(!showKey)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink" aria-label={showKey ? 'Hide API key' : 'Show API key'}>
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">Saved in this browser only. A key saved in Settings replaces it for everyone.</p>
          </div>
        )}
        {aiState && provider === 'gemini' && !providerStatus?.configured && !canSaveKey && (
          <div className="text-[13px] text-muted">
            <p>Google Gemini has no API key yet.</p>
            {aiState.canManage ? <button type="button" onClick={() => setActiveTab('settings')} className={`${linkButton} mt-1`}>Add it in Settings</button> : <p>Ask the workspace owner or an admin to add it.</p>}
          </div>
        )}
      </section>

      {/* Stays mounted so switching tabs does not stop a run. */}
      <div className={activeTool === 'agent' ? '' : 'hidden'}>
        {(aiState || aiError) && (ready
          ? <AgentRun provider={provider} providerLabel={providerLabel} headers={keyHeaders} onRunningChange={setAgentRunning} />
          : <p className="text-[13px] text-muted">Add an API key for {providerLabel} to run the agent.</p>)}
      </div>

      {/* Main Grid: Form Input & Generated Output */}
      {tool && <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Form: Parameters */}
        <div className="lg:col-span-5 rounded-xl bg-surface shadow-card p-5 space-y-4">
          <h3 className="text-[15px] font-semibold text-ink">What should {providerLabel} write?</h3>

          <div className="space-y-4">
            {/* Prompt input */}
            <div>
              <label className="mb-1 block text-[13px] font-medium text-ink">
                Topic
              </label>
              <textarea
                rows={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="For example, how to email a thesis advisor and get a reply"
                className={`${inputClass}`}
              />
            </div>

            {/* Platform & Pillar */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Platform</label>
                <input value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="For example, Instagram" className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Content pillar</label>
                <input value={pillar} onChange={(e) => setPillar(e.target.value)} placeholder="For example, Career & Internship Tips" className={inputClass} />
              </div>
            </div>

            {/* Tone & Duration */}
            <div className={`grid gap-3 ${usesDuration ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Tone</label>
                <input value={tone} onChange={(e) => setTone(e.target.value)} placeholder={settings.aiDefaultTone || 'For example, Casual, student friendly'} className={inputClass} />
              </div>
              {usesDuration && (
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">Length</label>
                  <input value={targetDuration} onChange={(e) => setTargetDuration(e.target.value)} placeholder="For example, 60 seconds" className={inputClass} />
                </div>
              )}
            </div>

            {/* Generate Button */}
            <button type="button" onClick={generateResponse} disabled={isGenerating} className={`${primaryButton} w-full`}>
              {isGenerating && <RefreshCw className="h-4 w-4 animate-spin" />}
              {isGenerating ? 'Writing draft…' : tool.button}
            </button>
          </div>
        </div>

        {/* Right Output View */}
        <div className="lg:col-span-7 rounded-xl bg-surface shadow-card p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex min-h-9 items-center justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-ink">
                {tool.output}{activeTool === 'storyboard' && scenes.length > 0 && ` (${scenes.length} scenes)`}
              </h3>
              {hasOutput && (
                <div className="flex items-center gap-2">
                  {activeTool !== 'ideas' && <button type="button" onClick={() => setIsEditing(!isEditing)} className={secondaryButton}>{isEditing ? 'Finish editing' : 'Edit draft'}</button>}
                  <button type="button" onClick={handleCopy} className={secondaryButton}>Copy draft</button>
                </div>
              )}
            </div>

            {/* Output Display */}
            {!hasOutput ? (
              <p className="py-10 text-[13px] text-muted">
                {isGenerating ? `${providerLabel} is writing. The draft will appear here.` : `Enter a topic, then choose "${tool.button}".`}
              </p>
            ) : activeTool === 'ideas' ? (
              <ol className="max-h-[560px] divide-y divide-line overflow-y-auto pr-1">
                {ideas.map((idea, index) => (
                  <li key={index} className="space-y-2 py-4 text-[13px] leading-5 text-ink first:pt-0">
                    <p className="text-sm font-semibold">{index + 1}. {idea.title}</p>
                    <p>{idea.angle}</p>
                    <p><span className="font-semibold">Hook:</span> {idea.hook}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button type="button" onClick={() => continueWithIdea(idea)} className={secondaryButton}>Use for a script</button>
                      <button type="button" onClick={() => void saveIdea(idea)} disabled={isExporting} className={secondaryButton}>Create content</button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : activeTool !== 'storyboard' ? (
              isEditing ? (
                <textarea
                  rows={14}
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface p-4 text-sm leading-6 text-ink focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              ) : (
                <div className="max-h-[520px] overflow-y-auto">
                  <pre className="max-w-[68ch] whitespace-pre-wrap font-sans text-sm leading-6 text-ink">{textDraft}</pre>
                </div>
              )
            ) : (
              <div className="max-h-[560px] divide-y divide-line overflow-y-auto pr-1">
                {scenes.map((scene, index) => (
                  <div key={index} className="space-y-2 py-4 text-[13px] leading-5 first:pt-0">
                    {isEditing ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-500 shrink-0">{index + 1}</span>
                          <input value={scene.title} onChange={(e) => updateGeneratedScene(index, { title: e.target.value })} className={inputClass} />
                          <input
                            type="number"
                            min={0}
                            value={scene.durationSeconds}
                            onChange={(e) => updateGeneratedScene(index, { durationSeconds: Math.max(0, Number(e.target.value) || 0) })}
                            className={`${inputClass} !w-20`}
                          />
                          <span className="text-slate-400">s</span>
                        </div>
                        {([
                          ['visualDirection', 'Visual'],
                          ['voiceOver', 'Voice-over'],
                          ['onScreenText', 'On-screen text'],
                        ] as const).map(([field, label]) => (
                          <div key={field}>
                            <label className="block font-semibold text-slate-600 mb-0.5">{label}</label>
                            <textarea rows={2} value={scene[field]} onChange={(e) => updateGeneratedScene(index, { [field]: e.target.value })} className={inputClass} />
                          </div>
                        ))}
                      </>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="text-sm font-semibold text-ink">{index + 1}. {scene.title}</span>
                          <span className="text-xs text-muted">
                            {[`${scene.durationSeconds}s`, scene.cameraAngle, scene.transition].filter(Boolean).join(', ')}
                          </span>
                        </div>
                        <p className="text-ink"><span className="font-semibold">Visual:</span> {scene.visualDirection}</p>
                        <p className="text-ink"><span className="font-semibold">Voice-over:</span> {scene.voiceOver}</p>
                        <p className="text-ink"><span className="font-semibold">On-screen text:</span> {scene.onScreenText}</p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save the draft */}
          {hasOutput && activeTool !== 'ideas' && (
            <div className="flex flex-col gap-2 border-t border-line pt-4 text-[13px] sm:flex-row sm:items-center">
              <label htmlFor="ai-export-target" className="whitespace-nowrap font-medium text-ink">Add to</label>
              <select
                id="ai-export-target"
                value={exportTarget}
                onChange={(e) => setExportTarget(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-ink"
              >
                <option value={NEW_CONTENT}>New content</option>
                {contents.map((item) => (
                  <option key={item.id} value={item.id}>{item.title}</option>
                ))}
              </select>
              <button type="button" onClick={handleExport} disabled={isExporting} className={primaryButton}>
                {isExporting && <RefreshCw className="h-4 w-4 animate-spin" />}
                {tool.save}
              </button>
            </div>
          )}
        </div>
      </div>}
    </div>
  );
};
