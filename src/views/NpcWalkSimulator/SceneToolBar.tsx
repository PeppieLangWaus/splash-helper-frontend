import { useState } from 'react';
import { colors, fontSerif } from '../../theme';
import { barStyle, iconButtonStyle } from './barStyles';
import { SCENE_TOOL_GROUPS, groupOfTool, variantOfTool } from './sceneTools';
import type { SceneToolGroup, SceneToolId } from './sceneTools';

interface Props {
  disabled?: boolean;
  tool: SceneToolId;
  variantByGroup: Readonly<Record<SceneToolGroup['id'], SceneToolId>>;
  onSelectGroup: (group: SceneToolGroup) => void;
  onSelectTool: (tool: SceneToolId) => void;
}

export default function SceneToolBar({ disabled = false, tool, variantByGroup, onSelectGroup, onSelectTool }: Props) {
  const [hoveredGroupId, setHoveredGroupId] = useState<SceneToolGroup['id'] | null>(null);
  const activeGroup = groupOfTool(tool);
  return (
    <div style={barStyle} role="toolbar" aria-label="Scene tools" title={disabled ? 'Close the Action sequence panel to edit the scene' : undefined}>
      {SCENE_TOOL_GROUPS.map((group) => {
        const isActive = group.id === activeGroup.id;
        const shownVariant = variantOfTool(isActive ? tool : variantByGroup[group.id]);
        return (
          <div
            key={group.id}
            style={{ position: 'relative' }}
            onMouseEnter={() => setHoveredGroupId(group.id)}
            onMouseLeave={() => setHoveredGroupId(null)}
          >
            <button
              type="button"
              disabled={disabled}
              aria-pressed={isActive}
              aria-label={`${group.label} (Ctrl + ${group.digit})`}
              title={`${group.label}: ${shownVariant.label}  ·  Ctrl + ${group.digit}`}
              style={{
                ...iconButtonStyle(isActive, disabled),
                width: 'auto',
                minWidth: 78,
                height: 46,
                padding: '0 0.7rem',
                flexDirection: 'column',
                gap: 1,
                fontFamily: fontSerif,
                fontWeight: 700,
                fontSize: '0.85rem',
              }}
              onClick={() => onSelectGroup(group)}
            >
              {group.label}
              <span style={{ fontSize: '0.62rem', fontWeight: 400, opacity: 0.75 }}>Ctrl + {group.digit}</span>
            </button>
            {!disabled && hoveredGroupId === group.id && (
              <div style={{ position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)', paddingBottom: 8, zIndex: 5 }}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    minWidth: 170,
                    padding: 4,
                    background: colors.panel,
                    border: `1px solid ${colors.borderStrong}`,
                    borderRadius: 10,
                    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
                  }}
                >
                  {group.variants.map((variant) => {
                    const isCurrent = isActive && variant.id === tool;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        title={variant.hint}
                        onClick={() => onSelectTool(variant.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          padding: '0.3rem 0.5rem',
                          background: isCurrent ? colors.accent : 'transparent',
                          border: 'none',
                          borderRadius: 6,
                          color: isCurrent ? '#fff' : colors.textMuted,
                          cursor: 'pointer',
                          fontFamily: fontSerif,
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          textAlign: 'left',
                        }}
                      >
                        {variant.label}
                      </button>
                    );
                  })}
                  {group.variants.length > 1 && (
                    <span style={{ color: colors.textFaint, fontSize: '0.68rem', padding: '0.15rem 0.5rem 0.1rem' }}>Tab / Shift + Tab cycle these</span>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
