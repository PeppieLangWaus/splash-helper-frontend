import { useEffect, useState } from 'react';
import {
  createSimulatorScene,
  deleteSimulatorScene,
  getSimulatorScene,
  mySimulatorScenes,
  updateSimulatorScene,
} from '../../api';
import type { SimulatorSceneDetail, SimulatorSceneSummary } from '../../api';
import CopyableField from '../../components/CopyableField';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme';
import { viewPathOf } from './shareLink';
import { Field, Hint, ToggleSwitch } from './settingsFields';
import { fieldInputStyle } from './settingsHelpers';
import { buttonStyle } from './uiStyles';

const MAX_NAME_LENGTH = 60;

interface Props {
  encodedScene: string;
  currentScene: SimulatorSceneSummary | null;
  onCurrentSceneChange: (scene: SimulatorSceneSummary | null) => void;
  onOpenScene: (scene: SimulatorSceneDetail) => void;
  onStartNewScene: () => void;
}

function visibilityLabel(scene: SimulatorSceneSummary): string {
  if (scene.guideName) return `Guide: ${scene.guideName}`;
  return scene.isPublic ? 'Public' : 'Private';
}

export default function ScenesPanel({ encodedScene, currentScene, onCurrentSceneChange, onOpenScene, onStartNewScene }: Props) {
  const { token, user } = useAuth();
  const [name, setName] = useState(currentScene?.name ?? '');
  const [isPublic, setIsPublic] = useState(currentScene?.isPublic ?? false);
  const [guideName, setGuideName] = useState(currentScene?.guideName ?? '');
  const [scenes, setScenes] = useState<SimulatorSceneSummary[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    mySimulatorScenes(token)
      .then((list) => {
        if (!cancelled) setScenes(list);
      })
      .catch(() => {
        if (!cancelled) setScenes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, currentScene]);

  if (!token || !user) {
    return <Hint>Log in to save scenes under a name, choose who can open them and get a short link. Every edit is also saved in this browser, so reloading the page brings your scene back.</Hint>;
  }

  const trimmedGuideName = guideName.trim();

  async function run(action: () => Promise<void>) {
    setIsBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong');
    } finally {
      setIsBusy(false);
    }
  }

  function save(asNew: boolean) {
    void run(async () => {
      const fields = { scene: encodedScene, name, isPublic: isPublic || Boolean(trimmedGuideName) };
      let saved =
        currentScene && !asNew ? await updateSimulatorScene(currentScene.id, fields, token!) : await createSimulatorScene(fields, token!);
      const wantedGuideName = user!.isAdmin ? trimmedGuideName || null : undefined;
      if (wantedGuideName !== undefined && wantedGuideName !== saved.guideName) {
        saved = await updateSimulatorScene(saved.id, { guideName: wantedGuideName }, token!);
      }
      onCurrentSceneChange(saved);
    });
  }

  function open(id: string) {
    void run(async () => {
      const detail = await getSimulatorScene(id, token);
      onOpenScene(detail);
    });
  }

  function remove(scene: SimulatorSceneSummary) {
    if (!window.confirm(`Delete "${scene.name || 'Untitled scene'}"? Its links will stop working.`)) return;
    void run(async () => {
      await deleteSimulatorScene(scene.id, token!);
      if (currentScene?.id === scene.id) onCurrentSceneChange(null);
      else setScenes((previous) => previous.filter((item) => item.id !== scene.id));
    });
  }

  return (
    <>
      <Field label="Name">
        <input
          type="text"
          maxLength={MAX_NAME_LENGTH}
          placeholder="Untitled scene"
          style={{ ...fieldInputStyle, width: 160 }}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <ToggleSwitch label="Public scene" checked={isPublic || Boolean(trimmedGuideName)} onChange={setIsPublic} />
      <Hint>
        {isPublic || trimmedGuideName
          ? 'Anyone with the link can open this scene.'
          : 'Private: only you, logged in, can open this scene.'}
      </Hint>
      {user.isAdmin && (
        <>
          <Field label="Guide name">
            <input
              type="text"
              maxLength={60}
              placeholder="none"
              style={{ ...fieldInputStyle, width: 160 }}
              value={guideName}
              onChange={(event) => setGuideName(event.target.value.toLowerCase())}
            />
          </Field>
          <Hint>Lowercase letters, numbers and dashes. A guide scene is public and is served at /tools/npc-walk/guide-scene/&lt;name&gt;, which stays the same as you update it.</Hint>
        </>
      )}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button type="button" style={buttonStyle(false)} disabled={isBusy} onClick={() => save(false)}>
          {currentScene ? 'Update scene' : 'Save scene'}
        </button>
        {currentScene && (
          <button type="button" style={buttonStyle(false)} disabled={isBusy} onClick={() => save(true)} title="Saves the current scene as a separate new one">
            Save as new
          </button>
        )}
      </div>
      {error && <span style={{ color: colors.dangerText, fontSize: '0.8rem' }}>{error}</span>}
      {currentScene && (
        <CopyableField
          label={`Link to "${currentScene.name || 'Untitled scene'}" (${visibilityLabel(currentScene)})`}
          value={currentScene.url}
          hint="Opens the saved scene from tick 0. Update scene keeps the same link."
        />
      )}
      {currentScene && (currentScene.isPublic || currentScene.guideName) && (
        <CopyableField
          label="View-only link"
          value={`${window.location.origin}${viewPathOf(currentScene.guideName ? { guideName: currentScene.guideName } : { sceneId: currentScene.id })}`}
          hint="Shows the scene with just the time controls and the guide steps."
        />
      )}
      <button type="button" style={buttonStyle(false)} onClick={onStartNewScene} title="Clears the saved scene and starts again with one NPC">
        Start a new scene
      </button>
      {scenes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={{ color: colors.textMuted, fontSize: '0.8rem', fontWeight: 600 }}>My scenes</span>
          {scenes.map((scene) => (
            <div key={scene.id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', color: colors.text }}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {scene.name || 'Untitled scene'} <span style={{ color: colors.textFaint }}>· {visibilityLabel(scene)}</span>
              </span>
              <button type="button" style={buttonStyle(scene.id === currentScene?.id)} disabled={isBusy} onClick={() => open(scene.id)}>
                Open
              </button>
              <button type="button" style={buttonStyle(false)} disabled={isBusy} onClick={() => remove(scene)}>
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
      <Hint>Every edit is also saved in this browser, so reloading the page brings your scene back.</Hint>
    </>
  );
}
