import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { api } from '../../api/client';
import { AiProviderStatus, AiProvidersState, BROWSER_CLAUDE_KEY, providersPath, useAiProviders } from '../../api/aiProviders';
import { CMSSettings } from '../../types/cms';
import { Panel, Tag, field, fieldLabel, linkButton, primaryButton, secondaryButton } from '../ui/Page';

const KEY_HELP: Record<AiProviderStatus['id'], string> = {
  claude: 'Create one in the Claude Console.',
  gemini: 'Create one in Google AI Studio. A new key can take a minute to start working.',
};

export const ProviderBlock: React.FC<{
  provider: AiProviderStatus;
  state: AiProvidersState;
  isDefault: boolean;
  workspaceId: string;
  onChange: (state: AiProvidersState) => void;
}> = ({ provider, state, isDefault, workspaceId, onChange }) => {
  const { showToast } = useCMS();
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const path = `${providersPath(workspaceId)}/${provider.id}`;
  const inputId = `ai-key-${provider.id}`;
  const showInput = !provider.configured || replacing;
  const browserKey = provider.id === 'claude' && !provider.configured ? localStorage.getItem(BROWSER_CLAUDE_KEY) : null;

  const closeInput = () => {
    setKey('');
    setShowKey(false);
    setReplacing(false);
  };

  const run = async (kind: 'save' | 'test' | 'remove', action: () => Promise<void>) => {
    setBusy(kind);
    setResult(null);
    try {
      await action();
    } catch (error) {
      setResult({ ok: false, message: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    void run('save', async () => {
      onChange(await api<AiProvidersState>(`${path}/key`, { method: 'PUT', body: JSON.stringify({ apiKey: key.trim() }) }));
      closeInput();
      showToast('success', 'API key saved', `The ${provider.label} key is stored encrypted for this workspace.`);
    });
  };

  const test = () => run('test', async () => {
    const response = await api<AiProvidersState & { ok: boolean; message: string }>(`${path}/test`, {
      method: 'POST', body: JSON.stringify(key.trim() ? { apiKey: key.trim() } : {}),
    });
    const { ok, message, ...next } = response;
    onChange(next);
    setResult({ ok, message });
  });

  const remove = () => {
    if (!confirm(`Remove the saved ${provider.label} API key? AI features using ${provider.label} stop working for this workspace.`)) return;
    void run('remove', async () => {
      onChange(await api<AiProvidersState>(`${path}/key`, { method: 'DELETE' }));
      closeInput();
    });
  };

  const status = !provider.configured ? { tone: 'plain' as const, text: 'No key saved' }
    : provider.testStatus === 'ok' ? { tone: 'good' as const, text: 'Connected' }
      : provider.testStatus === 'failed' ? { tone: 'bad' as const, text: 'Connection failed' }
        : { tone: 'warn' as const, text: 'Not tested yet' };
  const lastFailure = !result && provider.testStatus === 'failed' ? provider.testMessage : '';

  return (
    <form onSubmit={save} aria-label={provider.label} className="space-y-3 py-4 first:pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold text-ink">{provider.label}</h4>
        <Tag tone={status.tone}>{status.text}</Tag>
        {isDefault && <Tag>Default</Tag>}
      </div>
      {state.canManage ? (
        <>
          {showInput ? <div>
            <label htmlFor={inputId} className={fieldLabel}>{provider.label} API key</label>
            <div className="relative">
              <input
                id={inputId}
                type={showKey ? 'text' : 'password'}
                value={key}
                onChange={(e) => { setKey(e.target.value); setResult(null); }}
                placeholder="Paste the API key"
                autoFocus={replacing}
                autoComplete="off"
                spellCheck={false}
                className={`${field} pr-10`}
              />
              <button type="button" onClick={() => setShowKey(!showKey)} aria-label={showKey ? `Hide ${provider.label} API key` : `Show ${provider.label} API key`} className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-muted hover:text-ink">
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1 text-[13px] text-muted">
              {provider.configured ? `The saved key ending in ${provider.keyHint} stays in use until you save a new one.` : KEY_HELP[provider.id]}
            </p>
            {browserKey && !key && (
              <button type="button" onClick={() => setKey(browserKey)} className={`${linkButton} mt-1`}>Fill in the Claude key saved in this browser</button>
            )}
          </div> : (
            <p className="text-sm text-ink">Key ending in {provider.keyHint} is saved. You do not need to enter it again.</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {showInput && <button type="submit" disabled={Boolean(busy) || !key.trim() || !state.storageReady} className={primaryButton}>{busy === 'save' ? 'Saving…' : 'Save key'}</button>}
            <button type="button" onClick={test} disabled={Boolean(busy) || (!key.trim() && !provider.configured)} className={secondaryButton}>{busy === 'test' ? 'Testing…' : 'Test connection'}</button>
            {provider.configured && (replacing
              ? <button type="button" onClick={() => { closeInput(); setResult(null); }} disabled={Boolean(busy)} className={linkButton}>Cancel</button>
              : <button type="button" onClick={() => { setReplacing(true); setResult(null); }} disabled={Boolean(busy)} className={linkButton}>Replace key</button>)}
            {provider.configured && !replacing && <button type="button" onClick={remove} disabled={Boolean(busy)} className={linkButton}>Remove key</button>}
          </div>
          <p role="status" className={`text-[13px] ${result?.ok ? 'text-emerald-800' : 'text-rose-800'} ${result || lastFailure ? '' : 'sr-only'}`}>{result?.message || lastFailure}</p>
        </>
      ) : (
        <p className="text-[13px] text-muted">Only the workspace owner or an admin can change this key.</p>
      )}
    </form>
  );
};

/** One key block per AI provider. Keys go to the server once and never come back. */
export const AiProvidersPanel: React.FC<{ settings: CMSSettings }> = ({ settings }) => {
  const { activeWorkspaceId } = useCMS();
  const { state, setState, error, reload } = useAiProviders(activeWorkspaceId);

  return (
    <Panel title="AI providers">
      <div className="max-w-xl p-5 pt-1">
        {error ? (
          <p className="text-sm text-muted">Providers could not be loaded. {error} <button type="button" onClick={() => void reload()} className={linkButton}>Try again</button></p>
        ) : !state ? (
          <p className="text-sm text-muted">Loading providers…</p>
        ) : (
          <>
            <p className="text-sm text-muted">Each provider has its own key, shared by everyone in this workspace.</p>
            {state.canManage && !state.storageReady && (
              <p className="mt-2 text-sm text-amber-800">Keys cannot be saved yet. The server still needs its AI_KEY_ENCRYPTION_SECRET setting and the latest database migration.</p>
            )}
            <div className="mt-3 divide-y divide-line">
              {state.providers.map((provider) => (
                <ProviderBlock key={provider.id} provider={provider} state={state} isDefault={settings.aiProvider === provider.id} workspaceId={activeWorkspaceId} onChange={setState} />
              ))}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
};
