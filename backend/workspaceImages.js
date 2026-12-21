import { pool } from './db.js';

// Workspace photos live in app_settings, next to the logo and favicon, one row per workspace.
export const WORKSPACE_IMAGE_MAX_BYTES = 700 * 1024;

export const workspaceImageKey = (workspaceId) => `workspace-image:${workspaceId}`;

/** Maps each workspace id that has a photo to its versioned URL. */
export async function workspaceImageUrls(workspaceIds) {
  const urls = new Map();
  if (!workspaceIds.length) return urls;
  try {
    const [rows] = await pool.query(
      'SELECT setting_key, updated_at FROM app_settings WHERE setting_key IN (?) AND value_blob IS NOT NULL',
      [workspaceIds.map(workspaceImageKey)]
    );
    const versions = new Map(rows.map((row) => [row.setting_key, new Date(row.updated_at).getTime()]));
    for (const id of workspaceIds) {
      const version = versions.get(workspaceImageKey(id));
      if (version) urls.set(id, `/api/workspaces/${id}/image?v=${version}`);
    }
  } catch (error) {
    // Before migration 015 runs the table does not exist; behave as "no photos".
    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
  }
  return urls;
}
