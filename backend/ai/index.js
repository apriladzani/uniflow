import { pool } from '../db.js';
import { canEncryptSecrets, decryptSecret, encryptSecret } from '../security.js';
import { getWorkspaceSettings } from '../routes/settings.js';
import { AiError } from './errors.js';
import { claude } from './providers/claude.js';
import { gemini } from './providers/gemini.js';

export const aiProviders = { claude, gemini };

const secretContext = (workspaceId, provider) => `${workspaceId}:${provider}`;

// A server that has not run migration 016 yet behaves as "no key saved" instead of failing.
async function credentialRows(workspaceId) {
  try {
    const [rows] = await pool.execute(
      `SELECT provider,encrypted_key,key_hint,last_test_status,last_test_message,ROUND(UNIX_TIMESTAMP(last_tested_at)*1000) AS tested_at
       FROM ai_provider_credentials WHERE workspace_id=?`, [workspaceId]);
    return rows;
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') return null;
    throw error;
  }
}

/** What the browser may know about each provider. Never contains the key itself. */
export async function describeProviders(workspaceId, { canManage }) {
  const [rows, settings] = await Promise.all([credentialRows(workspaceId), getWorkspaceSettings(workspaceId)]);
  return {
    defaultProvider: settings.aiProvider,
    canManage,
    storageReady: rows !== null && canEncryptSecrets(),
    providers: Object.entries(aiProviders).map(([id, provider]) => {
      const row = rows?.find((item) => item.provider === id);
      return {
        id,
        label: provider.label,
        model: settings[provider.modelSetting],
        configured: Boolean(row),
        testStatus: row?.last_test_status || null,
        ...(canManage && row ? {
          keyHint: row.key_hint,
          testMessage: row.last_test_message || '',
          testedAt: row.tested_at ? new Date(Number(row.tested_at)).toISOString() : '',
        } : {}),
      };
    }),
  };
}

export async function saveCredential(workspaceId, provider, apiKey, actorId) {
  if (!canEncryptSecrets()) {
    throw new AiError(503, 'AI_STORAGE_NOT_READY', 'Keys cannot be saved yet: set AI_KEY_ENCRYPTION_SECRET (32+ characters) on the server first.');
  }
  try {
    await pool.execute(
      `INSERT INTO ai_provider_credentials (workspace_id,provider,encrypted_key,key_hint,updated_by_user_id) VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE encrypted_key=VALUES(encrypted_key),key_hint=VALUES(key_hint),updated_by_user_id=VALUES(updated_by_user_id),
         last_test_status=NULL,last_test_message=NULL,last_tested_at=NULL`,
      [workspaceId, provider, encryptSecret(apiKey, secretContext(workspaceId, provider)), apiKey.slice(-4), actorId]
    );
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') throw new AiError(503, 'AI_STORAGE_NOT_READY', 'Keys cannot be saved yet: run the database migration on the server first.');
    throw error;
  }
}

export const deleteCredential = (workspaceId, provider) => pool.execute(
  'DELETE FROM ai_provider_credentials WHERE workspace_id=? AND provider=?', [workspaceId, provider]);

async function savedKey(workspaceId, provider) {
  const row = (await credentialRows(workspaceId))?.find((item) => item.provider === provider);
  if (!row) return '';
  try {
    return decryptSecret(row.encrypted_key, secretContext(workspaceId, provider));
  } catch {
    throw new AiError(503, 'AI_KEY_UNREADABLE', `The saved ${aiProviders[provider].label} API key cannot be read on this server. Enter it again in Settings.`);
  }
}

/** Tests `typedKey` when given, otherwise the saved key. Only a saved key's result is stored. */
export async function testProvider(workspaceId, provider, typedKey) {
  const { label, modelSetting, testConnection } = aiProviders[provider];
  const apiKey = typedKey || await savedKey(workspaceId, provider);
  if (!apiKey) throw new AiError(400, 'AI_KEY_REQUIRED', `Enter a ${label} API key first.`);
  const model = (await getWorkspaceSettings(workspaceId))[modelSetting];
  let result;
  try {
    await testConnection({ apiKey, model });
    result = { ok: true, message: `Connected to ${label} (${model}).` };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    result = { ok: false, message: error.message };
  }
  if (!typedKey) {
    await pool.execute(
      'UPDATE ai_provider_credentials SET last_test_status=?,last_test_message=?,last_tested_at=CURRENT_TIMESTAMP(3),updated_at=updated_at WHERE workspace_id=? AND provider=?',
      [result.ok ? 'ok' : 'failed', result.message.slice(0, 255), workspaceId, provider]
    );
  }
  return result;
}

/**
 * Picks the provider, model and key once; callers keep the returned object for the whole run.
 * `browserClaudeKey` keeps the older per-person Claude key working until the workspace saves one.
 */
export async function resolveProvider(workspaceId, { requested, browserClaudeKey = '' } = {}) {
  const settings = await getWorkspaceSettings(workspaceId);
  const id = Object.hasOwn(aiProviders, requested || '') ? requested : settings.aiProvider;
  const provider = aiProviders[id];
  const apiKey = await savedKey(workspaceId, id) || (id === 'claude' ? browserClaudeKey : '');
  if (!apiKey) throw new AiError(400, 'AI_KEY_REQUIRED', `${provider.label} has no API key yet. Add one in Settings, under AI Assistant.`);
  return { id, provider, settings, connection: { apiKey, model: settings[provider.modelSetting] } };
}
