import React, { useState } from 'react';
import {
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { Scene } from '../../types/cms';
import { SelectFootage } from './SelectFootage';
import { Dialog, PageHeader, primaryButton, secondaryButton } from '../ui/Page';
import ImportStoryboardModal, { type ImportMode } from './ImportStoryboardModal';
import type { ParseOptions, ParsedScene } from './storyboardImport';

const sceneAction = 'inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 font-medium text-muted transition-colors hover:bg-chip hover:text-ink disabled:opacity-30';

// Must match the Camera Angle / Transition dropdowns in the scene form below.
const CAMERA_ANGLE_OPTIONS: Scene['cameraAngle'][] = ['Wide Shot', 'Medium Shot', 'Close-Up', 'POV', 'Over the Shoulder', 'Drone / High Angle'];
const TRANSITION_OPTIONS: Scene['transition'][] = ['Cut', 'Dissolve', 'Wipe', 'Zoom In', 'Fade to Black'];

// Maps common AI wording onto UniFlow's shorter option lists (keys are lowercase, spaces only).
const CAMERA_ALIASES: Record<string, Scene['cameraAngle']> = {
  'extreme close up': 'Close-Up', ecu: 'Close-Up', 'medium close up': 'Close-Up', mcu: 'Close-Up', insert: 'Close-Up', detail: 'Close-Up', 'detail shot': 'Close-Up',
  'medium wide shot': 'Wide Shot', 'medium wide': 'Wide Shot', 'extreme wide shot': 'Wide Shot', 'extreme wide': 'Wide Shot', ews: 'Wide Shot', 'establishing shot': 'Wide Shot', 'long shot': 'Wide Shot', 'full shot': 'Wide Shot',
  'point of view': 'POV',
  'high angle': 'Drone / High Angle', drone: 'Drone / High Angle', aerial: 'Drone / High Angle', overhead: 'Drone / High Angle', 'top down': 'Drone / High Angle', 'birds eye': 'Drone / High Angle', 'bird s eye': 'Drone / High Angle', 'bird s eye view': 'Drone / High Angle',
  'two shot': 'Medium Shot', 'low angle': 'Medium Shot', 'dutch angle': 'Medium Shot',
};
const TRANSITION_ALIASES: Record<string, Scene['transition']> = {
  'jump cut': 'Cut', 'match cut': 'Cut', 'j cut': 'Cut', 'l cut': 'Cut', 'hard cut': 'Cut',
  'cross dissolve': 'Dissolve', crossfade: 'Dissolve', 'fade in': 'Dissolve', fade: 'Dissolve',
  'fade out': 'Fade to Black',
  zoom: 'Zoom In', 'zoom out': 'Zoom In', 'zoom transition': 'Zoom In',
  'whip pan': 'Wipe', whip: 'Wipe', swipe: 'Wipe', slide: 'Wipe',
};

export const StoryboardEditorView: React.FC = () => {
  const {
    contents,
    selectedContentId,
    addScene,
    updateScene,
    deleteScene,
    duplicateScene,
    reorderScenes,
    appendScenes,
    mediaAssets,
    members,
    showToast,
    activeWorkspaceId,
  } = useCMS();

  const activeContent = contents.find((c) => c.id === selectedContentId) || contents[0];

  // Selected scene for detail view / edit
  const [editingScene, setEditingScene] = useState<Scene | null>(null);
  const [previewScene, setPreviewScene] = useState<Scene | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // Add scene state
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(5);
  const [visualDirection, setVisualDirection] = useState('');
  const [aRollDirection, setARollDirection] = useState('');
  const [bRollDirection, setBRollDirection] = useState('');
  const [footageReferences, setFootageReferences] = useState<NonNullable<Scene['footageReferences']>>({});
  const [voiceOver, setVoiceOver] = useState('');
  const [onScreenText, setOnScreenText] = useState('');
  const [cameraAngle, setCameraAngle] = useState<Scene['cameraAngle']>('Medium Shot');
  const [transition, setTransition] = useState<Scene['transition']>('Cut');
  const [footageRef, setFootageRef] = useState('');
  const [editorNotes, setEditorNotes] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');

  if (!activeContent) {
    return (
      <div className="bg-white p-8 rounded-2xl text-center text-slate-500">
        No content selected to edit storyboard.
      </div>
    );
  }

  const scenes = activeContent.scenes;
  const totalDuration = scenes.reduce((acc, sc) => acc + (sc.durationSeconds || 0), 0);
  const completedScenes = scenes.filter((scene) => scene.isCompleted).length;

  const importOptions: ParseOptions = {
    cameraAngles: CAMERA_ANGLE_OPTIONS,
    transitions: TRANSITION_OPTIONS,
    cameraAliases: CAMERA_ALIASES,
    transitionAliases: TRANSITION_ALIASES,
    members: members.map((member) => ({ id: member.id, name: member.name })),
  };

  // Saves all imported scenes in one request, so the import is all-or-nothing.
  const handleImport = async (parsed: ParsedScene[], mode: ImportMode) => {
    const imported: Omit<Scene, 'id' | 'sceneNumber'>[] = parsed.map((item) => ({
      title: item.title,
      durationSeconds: item.durationSeconds,
      cameraAngle: item.cameraAngle as Scene['cameraAngle'],
      transition: item.transition as Scene['transition'],
      assignedMemberId: item.assignedMemberId || '',
      visualDirection: item.visualDirection,
      aRollDirection: item.aRollDirection,
      bRollDirection: item.bRollDirection,
      voiceOver: item.voiceOver,
      onScreenText: item.onScreenText,
      footageRef: item.legacyFootageNote,
      editorNotes: item.editorNotes,
      isCompleted: false,
    }));
    const saved = mode === 'replace'
      ? await reorderScenes(activeContent.id, imported.map((scene) => ({ ...scene, id: '', sceneNumber: 0 })))
      : await appendScenes(activeContent, imported);
    if (!saved) throw new Error('The scenes could not be saved. Try again.');
    showToast('success', 'Storyboard imported', `${imported.length} ${imported.length === 1 ? 'scene was' : 'scenes were'} added.`);
  };

  const handleMoveUp = async (index: number) => {
    if (index === 0) return;
    const newScenes = [...scenes];
    const temp = newScenes[index - 1];
    newScenes[index - 1] = newScenes[index];
    newScenes[index] = temp;
    if (await reorderScenes(activeContent.id, newScenes)) showToast('info', 'Scene moved', `Scene ${index + 1} is one place earlier.`);
  };

  const handleMoveDown = async (index: number) => {
    if (index === scenes.length - 1) return;
    const newScenes = [...scenes];
    const temp = newScenes[index + 1];
    newScenes[index + 1] = newScenes[index];
    newScenes[index] = temp;
    if (await reorderScenes(activeContent.id, newScenes)) showToast('info', 'Scene moved', `Scene ${index + 1} is one place later.`);
  };

  const handleSaveScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (editingScene) {
      const saved = await updateScene(activeContent.id, editingScene.id, {
        title,
        durationSeconds: Number(duration),
        visualDirection,
        aRollDirection,
        bRollDirection,
        footageReferences,
        voiceOver,
        onScreenText,
        cameraAngle,
        transition,
        footageRef,
        editorNotes,
        assignedMemberId,
        isCompleted: editingScene.isCompleted,
      });
      if (!saved) return;
      setEditingScene(null);
    } else {
      const saved = await addScene(activeContent.id, {
        title,
        durationSeconds: Number(duration),
        visualDirection,
        aRollDirection,
        bRollDirection,
        footageReferences,
        voiceOver,
        onScreenText,
        cameraAngle,
        transition,
        footageRef,
        editorNotes,
        assignedMemberId,
        isCompleted: false,
      });
      if (!saved) return;
      setShowAddModal(false);
    }

    resetForm();
  };

  const resetForm = () => {
    setTitle('');
    setDuration(5);
    setVisualDirection('');
    setARollDirection('');
    setBRollDirection('');
    setFootageReferences({});
    setVoiceOver('');
    setOnScreenText('');
    setFootageRef('');
    setEditorNotes('');
    setAssignedMemberId('');
  };

  const openAddModal = () => {
    setEditingScene(null);
    resetForm();
    setShowAddModal(true);
  };

  const openEditModal = (scene: Scene) => {
    setEditingScene(scene);
    setTitle(scene.title);
    setDuration(scene.durationSeconds);
    setVisualDirection(scene.visualDirection);
    setARollDirection(scene.aRollDirection || '');
    setBRollDirection(scene.bRollDirection || '');
    setFootageReferences(scene.footageReferences || {});
    setVoiceOver(scene.voiceOver);
    setOnScreenText(scene.onScreenText);
    setCameraAngle(scene.cameraAngle);
    setTransition(scene.transition);
    setFootageRef(scene.footageRef || '');
    setEditorNotes(scene.editorNotes || '');
    setAssignedMemberId(scene.assignedMemberId || '');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Storyboard"
        detail={scenes.length ? `${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'}, ${Math.floor(totalDuration / 60)}m ${totalDuration % 60}s. ${completedScenes} complete.` : 'No scenes yet'}
      >
        <button type="button" onClick={() => setShowImportModal(true)} className={secondaryButton}>Import from AI</button>
        <button type="button" onClick={openAddModal} className={primaryButton}>Add scene</button>
      </PageHeader>

      {scenes.length === 0 ? (
        <p className="rounded-xl bg-surface shadow-card px-5 py-10 text-[13px] text-muted">
          Add the first scene, or import a storyboard you wrote with an AI tool.
        </p>
      ) : (
        <ol className="divide-y divide-line rounded-xl bg-surface shadow-card">
          {scenes.map((scene, index) => {
            const assignee = members.find((member) => member.id === scene.assignedMemberId)?.name;
            const directions = [
              { label: 'Main visual', text: scene.visualDirection, footage: scene.footageReferences?.mainVisual },
              { label: 'A-roll', text: scene.aRollDirection, footage: scene.footageReferences?.aRoll },
              { label: 'B-roll', text: scene.bRollDirection, footage: scene.footageReferences?.bRoll },
              { label: 'Voice-over', text: scene.voiceOver },
              { label: 'On-screen text', text: scene.onScreenText },
              { label: 'Notes for the editor', text: scene.editorNotes },
            ].filter((item) => item.text || item.footage);
            return (
              <li key={scene.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-ink">{scene.sceneNumber}. {scene.title}</h3>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {[`${scene.durationSeconds}s`, scene.cameraAngle, `${scene.transition} transition`, assignee || 'Unassigned'].join(', ')}
                    </p>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
                    <input
                      type="checkbox"
                      checked={Boolean(scene.isCompleted)}
                      onChange={(event) => updateScene(activeContent.id, scene.id, { isCompleted: event.target.checked })}
                      aria-label={`Scene ${scene.sceneNumber} complete`}
                      className="h-4 w-4 accent-primary"
                    />
                    Complete
                  </label>
                </div>
                <dl className="mt-4 grid gap-x-8 gap-y-4 text-[13px] leading-5 md:grid-cols-2 xl:grid-cols-3">
                  {directions.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <dt className="text-muted">{item.label}</dt>
                      <dd className="mt-0.5 whitespace-pre-line break-words text-ink">
                        {item.text}
                        {item.footage && <span className="block truncate text-xs text-muted">Footage: {item.footage}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="-ml-2 mt-4 flex flex-wrap items-center gap-1 text-[13px]">
                  <button type="button" onClick={() => openEditModal(scene)} className={sceneAction}>Edit</button>
                  <button type="button" onClick={() => setPreviewScene(scene)} className={sceneAction}>Preview</button>
                  <button type="button" onClick={() => duplicateScene(activeContent.id, scene.id)} className={sceneAction}><Copy className="h-3.5 w-3.5" />Duplicate</button>
                  <button type="button" disabled={index === 0} onClick={() => handleMoveUp(index)} aria-label={`Move scene ${scene.sceneNumber} up`} title="Move up" className={sceneAction}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" disabled={index === scenes.length - 1} onClick={() => handleMoveDown(index)} aria-label={`Move scene ${scene.sceneNumber} down`} title="Move down" className={sceneAction}><ArrowDown className="h-4 w-4" /></button>
                  <button
                    type="button"
                    onClick={() => { if (confirm(`Delete scene ${scene.sceneNumber}?`)) deleteScene(activeContent.id, scene.id); }}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 font-medium text-rose-700 hover:bg-rose-50"
                  ><Trash2 className="h-3.5 w-3.5" />Delete</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Modal Add / Edit Scene */}
      {(showAddModal || editingScene) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-base font-semibold text-ink">
                {editingScene ? `Edit scene ${editingScene.sceneNumber}` : 'Add a scene'}
              </h3>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setEditingScene(null);
                }}
                aria-label="Close"
                className="rounded-md p-1.5 text-muted hover:bg-chip hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveScene} className="flex-1 overflow-y-auto space-y-4 p-5 text-[13px]">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="For example, Salary infographic"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">Length in seconds</label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">Camera angle</label>
                  <select
                    value={cameraAngle}
                    onChange={(e) => setCameraAngle(e.target.value as any)}
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="Wide Shot">Wide Shot</option>
                    <option value="Medium Shot">Medium Shot</option>
                    <option value="Close-Up">Close-Up</option>
                    <option value="POV">POV</option>
                    <option value="Over the Shoulder">Over the Shoulder</option>
                    <option value="Drone / High Angle">Drone / High Angle</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">Transition</label>
                  <select
                    value={transition}
                    onChange={(e) => setTransition(e.target.value as any)}
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="Cut">Cut</option>
                    <option value="Dissolve">Dissolve</option>
                    <option value="Wipe">Wipe</option>
                    <option value="Zoom In">Zoom In</option>
                    <option value="Fade to Black">Fade to Black</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Assigned to</label>
                <select
                  value={assignedMemberId}
                  onChange={(event) => setAssignedMemberId(event.target.value)}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="">Unassigned</option>
                  {members.filter((member) => member.active).map((member) => (
                    <option key={member.id} value={member.id}>{member.name}, {member.role}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Main visual</label>
                <textarea
                  rows={2}
                  required
                  value={visualDirection}
                  onChange={(e) => setVisualDirection(e.target.value)}
                  placeholder="Framing, movement and props"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
                <SelectFootage key={`${editingScene?.id || 'new'}-main_visual`} label="Main Visual Direction" workspaceId={activeWorkspaceId} contentId={activeContent.id} sceneId={editingScene?.id} section="main_visual" linkedAssets={editingScene?.footageAssets?.mainVisual} />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">A-roll</label>
                <textarea rows={2} value={aRollDirection} onChange={(e) => setARollDirection(e.target.value)} placeholder="Presenter or interview footage" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50" />
                <SelectFootage key={`${editingScene?.id || 'new'}-a_roll`} label="A-Roll" workspaceId={activeWorkspaceId} contentId={activeContent.id} sceneId={editingScene?.id} section="a_roll" linkedAssets={editingScene?.footageAssets?.aRoll} />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">B-roll</label>
                <textarea rows={2} value={bRollDirection} onChange={(e) => setBRollDirection(e.target.value)} placeholder="Supporting cutaway footage" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50" />
                <SelectFootage key={`${editingScene?.id || 'new'}-b_roll`} label="B-Roll" workspaceId={activeWorkspaceId} contentId={activeContent.id} sceneId={editingScene?.id} section="b_roll" linkedAssets={editingScene?.footageAssets?.bRoll} />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Voice-over</label>
                <textarea
                  rows={2}
                  value={voiceOver}
                  onChange={(e) => setVoiceOver(e.target.value)}
                  placeholder="What is said during this scene"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">On-screen text</label>
                  <input
                    type="text"
                    value={onScreenText}
                    onChange={(e) => setOnScreenText(e.target.value)}
                    placeholder="Text shown on the video"
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[13px] font-medium text-ink">Footage note</label>
                  <input
                    type="text"
                    value={footageRef}
                    onChange={(e) => setFootageRef(e.target.value)}
                    placeholder="Where to find the footage"
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-ink">Notes for the editor</label>
                <input
                  type="text"
                  value={editorNotes}
                  onChange={(e) => setEditorNotes(e.target.value)}
                  placeholder="Sound, timing or text style"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingScene(null);
                  }}
                  className={secondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={primaryButton}
                >
                  {editingScene ? 'Save scene' : 'Add scene'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewScene && (
        <Dialog title={`Scene ${previewScene.sceneNumber}: ${previewScene.title}`} onClose={() => setPreviewScene(null)}>
          <div className="flex aspect-video flex-col justify-end rounded-lg bg-[#0b0f17] p-5 text-center">
            <p className="my-auto text-sm leading-6 text-[#e2e8f0]">{previewScene.visualDirection}</p>
            {previewScene.onScreenText && <p className="text-base font-bold text-[#ffffff]">{previewScene.onScreenText}</p>}
          </div>
          <p className="mt-2 text-[13px] text-muted">{previewScene.durationSeconds}s, {previewScene.cameraAngle}, {previewScene.transition} transition</p>
          <dl className="mt-4 space-y-3 text-[13px] leading-5">
            {([['Voice-over', previewScene.voiceOver], ['A-roll', previewScene.aRollDirection], ['B-roll', previewScene.bRollDirection]] as const)
              .filter(([, text]) => text)
              .map(([label, text]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="mt-0.5 text-ink">{text}</dd></div>)}
          </dl>
        </Dialog>
      )}

      <ImportStoryboardModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImport}
        existingSceneCount={scenes.length}
        content={{
          title: activeContent.title,
          platform: activeContent.platform,
          format: activeContent.format,
          pillar: activeContent.pillar,
          brief: activeContent.description,
        }}
        options={importOptions}
      />
    </div>
  );
};
