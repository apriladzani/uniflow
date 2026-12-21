import { pool } from '../db.js';
import { insertContent, loadContent, saveStudio, validate } from '../routes/content.js';
import { cameraAngles, scenesSchema, transitions } from './content.js';

// Its message is written for the model, which can correct itself and try again.
export class ToolError extends Error {}

const MAX_NEW_CONTENT = 10;
const MAX_SCENES = 40;
const formatFor = { Instagram: 'Reels', TikTok: 'Shorts' };

const text = (value, name, max, { optional = false } = {}) => {
  if (value === undefined || value === null || value === '') {
    if (optional) return '';
    throw new ToolError(`${name} is required.`);
  }
  if (typeof value !== 'string') throw new ToolError(`${name} must be text.`);
  const trimmed = value.trim();
  if (!trimmed && !optional) throw new ToolError(`${name} is required.`);
  if (trimmed.length > max) throw new ToolError(`${name} must be at most ${max} characters.`);
  return trimmed;
};

const oneOf = (value, name, options) => {
  if (!options.includes(value)) throw new ToolError(`${name} must be one of: ${options.join(', ')}.`);
  return value;
};

async function inTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

/** Locks the row and proves it belongs to this workspace. */
async function lockContent(connection, workspaceId, contentId) {
  const [[row]] = await connection.execute(
    'SELECT id,title,description,script_notes FROM content_plans WHERE workspace_id=? AND id=? LIMIT 1 FOR UPDATE',
    [workspaceId, text(contentId, 'contentId', 36)]
  );
  if (!row) throw new ToolError('No content with that contentId in this workspace. Use list_content to find it.');
  return row;
}

// Work people already did is only replaced when the user ticked "allow overwrite" for this run.
function guardOverwrite(run, contentId, hasExisting, what) {
  if (hasExisting && !run.allowOverwrite && !run.createdIds.has(contentId)) {
    throw new ToolError(`This content already has a ${what}, and the user did not allow overwriting. Leave it as is and tell the user.`);
  }
}

const object = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const contentId = { type: 'string', description: 'The content id from list_content or create_content.' };

const tools = [
  {
    name: 'get_workspace',
    permission: 'content.read',
    description: 'Get the active platforms, content pillars, default tone, and today\'s date of this workspace. Call it before creating content so platform and pillar are valid.',
    parameters: object({}, []),
    run: async (_args, { settings }) => ({
      today: new Intl.DateTimeFormat('en-CA', { timeZone: settings.timezone }).format(new Date()),
      platforms: settings.platforms,
      contentPillars: settings.contentPillars,
      defaultTone: settings.aiDefaultTone,
    }),
  },
  {
    name: 'list_content',
    permission: 'content.read',
    description: 'List content plans in this workspace, newest first, at most 30. Use it to find existing content or to avoid repeating an idea.',
    parameters: object({ search: { type: 'string', description: 'Only titles containing this text. Omit to list everything.' } }, []),
    run: async (args, { workspaceId }) => {
      const search = text(args.search, 'search', 120, { optional: true });
      const [rows] = await pool.execute(
        `SELECT c.id,c.title,c.platform_key,c.pillar,s.name AS stage,DATE(c.target_publish_at) AS publish_date,(c.script_notes IS NOT NULL AND c.script_notes<>'') AS has_script,
           (SELECT COUNT(*) FROM storyboard_scenes sc JOIN storyboards b ON b.workspace_id=sc.workspace_id AND b.id=sc.storyboard_id WHERE b.workspace_id=c.workspace_id AND b.content_id=c.id) AS scenes
         FROM content_plans c JOIN workflow_stages s ON s.workspace_id=c.workspace_id AND s.id=c.stage_id
         WHERE c.workspace_id=?${search ? ' AND LOCATE(LOWER(?),LOWER(c.title))>0' : ''} ORDER BY c.created_at DESC LIMIT 30`,
        [workspaceId, ...(search ? [search] : [])]
      );
      return { contents: rows.map((row) => ({ contentId: row.id, title: row.title, platform: row.platform_key, pillar: row.pillar || '', stage: row.stage, targetPublishDate: row.publish_date || '', hasScript: Boolean(row.has_script), scenes: Number(row.scenes) })) };
    },
  },
  {
    name: 'get_content',
    permission: 'content.read',
    description: 'Read one content plan in full: brief, script, and storyboard scenes. Call it before writing a script, storyboard, or caption for existing content.',
    parameters: object({ contentId }, ['contentId']),
    run: async (args, { workspaceId }) => {
      const content = await loadContent(pool, workspaceId, text(args.contentId, 'contentId', 36));
      if (!content) throw new ToolError('No content with that contentId in this workspace. Use list_content to find it.');
      return {
        contentId: content.id, title: content.title, description: content.description, platform: content.platform, pillar: content.pillar,
        stage: content.status, targetPublishDate: content.targetPublishDate, script: content.scriptNotes,
        scenes: content.scenes.map(({ sceneNumber, title, durationSeconds, visualDirection, voiceOver, onScreenText }) => ({ sceneNumber, title, durationSeconds, visualDirection, voiceOver, onScreenText })),
      };
    },
  },
  {
    name: 'create_content',
    permission: 'content.write',
    description: 'Create one content plan on the calendar in the Planning stage, assigned to the current user. Only create what the user asked to have created.',
    parameters: object({
      title: { type: 'string' },
      description: { type: 'string', description: 'The brief: angle, hook, and audience.' },
      platform: { type: 'string', description: 'One of the active platforms from get_workspace.' },
      pillar: { type: 'string', description: 'One of the content pillars from get_workspace.' },
      targetPublishDate: { type: 'string', description: 'YYYY-MM-DD. Omit when the user gave no date.' },
    }, ['title', 'description', 'platform', 'pillar']),
    run: async (args, run) => {
      if (run.createdIds.size >= MAX_NEW_CONTENT) throw new ToolError(`One run can create at most ${MAX_NEW_CONTENT} content plans.`);
      const platform = oneOf(args.platform, 'platform', run.settings.platforms);
      const body = {
        title: text(args.title, 'title', 255),
        description: text(args.description, 'description', 10000),
        platform,
        format: formatFor[platform] || 'Long-form Video',
        pillar: oneOf(args.pillar, 'pillar', run.settings.contentPillars),
        priority: 'Medium',
        status: 'Planning',
        picId: run.userId,
        contributorIds: [run.userId],
        targetPublishDate: text(args.targetPublishDate, 'targetPublishDate', 10, { optional: true }),
      };
      const problem = validate(body);
      if (problem) throw new ToolError(problem);
      const id = await inTransaction((connection) => insertContent(connection, run.workspaceId, run.userId, body));
      run.createdIds.add(id);
      return { contentId: id, title: body.title };
    },
  },
  {
    name: 'save_script',
    permission: 'content.write',
    description: 'Save the full video script of a content plan, as plain text with a hook, body, and call to action.',
    parameters: object({ contentId, script: { type: 'string' } }, ['contentId', 'script']),
    run: async (args, run) => {
      const script = text(args.script, 'script', 20000);
      return inTransaction(async (connection) => {
        const row = await lockContent(connection, run.workspaceId, args.contentId);
        guardOverwrite(run, row.id, Boolean(row.script_notes), 'script');
        await connection.execute('UPDATE content_plans SET script_notes=? WHERE workspace_id=? AND id=?', [script, run.workspaceId, row.id]);
        return { contentId: row.id, title: row.title, characters: script.length };
      });
    },
  },
  {
    name: 'save_storyboard',
    permission: 'content.write',
    description: 'Save the storyboard of a content plan as a full list of scenes in shooting order. Aim for 4-8 scenes whose durations match the script.',
    parameters: object({ contentId, scenes: scenesSchema }, ['contentId', 'scenes']),
    run: async (args, run) => {
      if (!Array.isArray(args.scenes) || !args.scenes.length || args.scenes.length > MAX_SCENES) throw new ToolError(`scenes must be a list of 1 to ${MAX_SCENES} scenes.`);
      const scenes = args.scenes.map((scene, index) => {
        const at = `scenes[${index}]`;
        if (!scene || typeof scene !== 'object') throw new ToolError(`${at} must be an object.`);
        const durationSeconds = Number(scene.durationSeconds);
        if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 3600) throw new ToolError(`${at}.durationSeconds must be a whole number of seconds from 1 to 3600.`);
        return {
          title: text(scene.title, `${at}.title`, 255),
          durationSeconds,
          cameraAngle: oneOf(scene.cameraAngle, `${at}.cameraAngle`, cameraAngles),
          transition: oneOf(scene.transition, `${at}.transition`, transitions),
          visualDirection: text(scene.visualDirection, `${at}.visualDirection`, 5000),
          voiceOver: text(scene.voiceOver, `${at}.voiceOver`, 5000, { optional: true }),
          onScreenText: text(scene.onScreenText, `${at}.onScreenText`, 2000, { optional: true }),
        };
      });
      return inTransaction(async (connection) => {
        const row = await lockContent(connection, run.workspaceId, args.contentId);
        const existing = await loadContent(connection, run.workspaceId, row.id);
        guardOverwrite(run, row.id, existing.scenes.length > 0, 'storyboard');
        // Clearing the legacy script blocks too, or they would reappear as extra scenes.
        await saveStudio(connection, run.workspaceId, row.id, run.userId, { scenes, scriptBlocks: [] });
        return { contentId: row.id, title: row.title, scenes: scenes.length };
      });
    },
  },
  {
    name: 'save_caption',
    permission: 'content.write',
    description: 'Add the caption and hashtags of a content plan to its description. Existing text is kept.',
    parameters: object({ contentId, caption: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } } }, ['contentId', 'caption', 'hashtags']),
    run: async (args, run) => {
      const caption = text(args.caption, 'caption', 5000);
      if (!Array.isArray(args.hashtags) || args.hashtags.length > 40) throw new ToolError('hashtags must be a list of at most 40 tags.');
      const tags = args.hashtags.map((tag) => `#${text(tag, 'hashtag', 80).replace(/^#+/, '').replace(/\s+/g, '')}`);
      return inTransaction(async (connection) => {
        const row = await lockContent(connection, run.workspaceId, args.contentId);
        const description = [String(row.description || '').trim(), `--- Caption (AI) ---\n${caption}${tags.length ? `\n\n${tags.join(' ')}` : ''}`].filter(Boolean).join('\n\n');
        if (description.length > 60000) throw new ToolError('The description is too long to add a caption.');
        await connection.execute('UPDATE content_plans SET description=? WHERE workspace_id=? AND id=?', [description, run.workspaceId, row.id]);
        return { contentId: row.id, title: row.title, hashtags: tags.length };
      });
    },
  },
];

/** The tools this role may use. Write tools are not offered, and cannot be called, without content.write. */
export const toolsFor = (permissions) => tools.filter((tool) => permissions.includes(tool.permission));
