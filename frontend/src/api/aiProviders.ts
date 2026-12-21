import { useCallback, useEffect, useState } from 'react';
import { AiProviderId } from '../types/cms';
import { api } from './client';

export interface AiProviderStatus {
  id: AiProviderId;
  label: string;
  model: string;
  configured: boolean;
  testStatus: 'ok' | 'failed' | null;
  /** Last four characters of the saved key. Only sent to people who manage settings. */
  keyHint?: string;
  testMessage?: string;
  testedAt?: string;
}

export interface AiProvidersState {
  defaultProvider: AiProviderId;
  canManage: boolean;
  /** False until the server has its encryption secret and the credentials table. */
  storageReady: boolean;
  providers: AiProviderStatus[];
}

/** Older per-person Claude key, still used while the workspace has no saved Claude key. */
export const BROWSER_CLAUDE_KEY = 'uim_anthropic_api_key';

export const providersPath = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/ai-providers`;

export function useAiProviders(workspaceId: string) {
  const [state, setState] = useState<AiProvidersState | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!workspaceId) return;
    setError('');
    try {
      setState(await api<AiProvidersState>(providersPath(workspaceId)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Please try again.');
    }
  }, [workspaceId]);

  useEffect(() => { setState(null); void reload(); }, [reload]);

  return { state, setState, error, reload };
}
