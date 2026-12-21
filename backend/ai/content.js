// Shared briefs and schemas for the one-shot tools and the agent, identical for every provider.
export const systemPrompt = `You are the creative content assistant for Uni Inside Media, a student media team.
You help researchers and scriptwriters plan social content for a university audience.
Write in the same language as the user's topic (Indonesian or English). Keep it production-ready:
concrete visuals, voice-over lines, and on-screen text a team can shoot right away.`;

export const cameraAngles = ['Wide Shot', 'Medium Shot', 'Close-Up', 'POV', 'Over the Shoulder', 'Drone / High Angle'];
export const transitions = ['Cut', 'Dissolve', 'Wipe', 'Zoom In', 'Fade to Black'];

const strictObject = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });

// Mirrors the Scene fields the Storyboard editor stores, so output can be exported as-is.
export const scenesSchema = {
  type: 'array',
  items: strictObject({
    title: { type: 'string' },
    durationSeconds: { type: 'integer' },
    cameraAngle: { type: 'string', enum: cameraAngles },
    transition: { type: 'string', enum: transitions },
    visualDirection: { type: 'string' },
    voiceOver: { type: 'string' },
    onScreenText: { type: 'string' },
  }),
};

export const generators = {
  ideas: {
    instruction: 'Propose 5 distinct video ideas for this topic. Give each a specific title, the angle that makes it worth watching, and the opening hook line.',
    key: 'ideas',
    schema: strictObject({
      ideas: { type: 'array', items: strictObject({ title: { type: 'string' }, angle: { type: 'string' }, hook: { type: 'string' } }) },
    }),
  },
  script: {
    instruction: 'Write the full video script: an opening hook, the body, and a closing call to action. Mark each beat with its time range, and separate spoken lines from what is on screen. Output plain text only, no Markdown.',
    usesDuration: true,
  },
  storyboard: {
    instruction: 'Break the video into 4-8 scenes whose durations add up to roughly the target duration. Give each scene a short title, camera angle, transition, visual direction, voice-over line, and on-screen text.',
    usesDuration: true,
    key: 'scenes',
    schema: strictObject({ scenes: scenesSchema }),
  },
  caption: {
    instruction: 'Write an engagement-focused caption for the platform with a clear call to action, followed by 8-12 relevant hashtags. Output plain text only, no Markdown.',
  },
};
