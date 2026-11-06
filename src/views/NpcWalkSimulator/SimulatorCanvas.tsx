import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, RefObject } from 'react';
import { fitCamera, rotationMatrix, screenToWorld, turnsForTop, visibleWorldBounds, zoomCameraAt, zoomLimits } from './camera';
import type { Camera, CompassDirection } from './camera';
import { DEFAULT_OBSTACLE_STYLE, drawSimulation } from './drawSimulation';
import type { ObstacleStyle } from './drawSimulation';
import { subscribeToMapImageLoads } from './mapLayer';
import type { SimulationView } from './drawSimulation';
import { visibleTileBounds, worldRectOfTiles } from './guideView';
import { pointerTargetFromWorldPoint } from './pointerTarget';
import type { PointerTarget } from './pointerTarget';
import type { TileBounds } from '../../simulator/tile';
import { EMPTY_BRUSH_LINE, brushLine, isEmptyBrushLine, vertexFromWorldPoint } from './wallLine';
import type { BrushLine, Vertex } from './wallLine';
import { colors } from '../../theme';
import './SimulatorCanvas.css';

const WHEEL_ZOOM_SPEED = 0.0015;
const WHEEL_LINE_HEIGHT_PX = 16;
const LEFT_BUTTON = 0;
const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;
const CLICK_MOVE_TOLERANCE_PX = 4;

interface Props {
  view: Omit<SimulationView, 'viewport' | 'zoom' | 'turns' | 'obstacleStyle'>;
  top: CompassDirection;
  frame: number;
  focusBounds: TileBounds;
  freezeCameraOnClick: boolean;
  visibleTilesRef?: RefObject<(() => TileBounds) | null>;
  camera: Camera | null;
  onCameraChange: (camera: Camera | null) => void;
  onPointerTarget: (target: PointerTarget, isDragContinuation: boolean, modifiers: PointerModifiers) => void;
  onPointerRelease: () => void;
  onHoverTarget: (target: PointerTarget | null) => void;
  isBrushTool: boolean;
  onBrushPreview: (line: BrushLine) => void;
  onBrushCommit: (line: BrushLine) => void;
  onContextMenuRequest?: (target: PointerTarget, point: { x: number; y: number }) => void;
}

export interface PointerModifiers {
  ctrl: boolean;
  shift: boolean;
}

function modifiersOf(event: PointerEvent<HTMLCanvasElement>): PointerModifiers {
  return { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey };
}

function obstacleStyleOf(canvas: HTMLCanvasElement): ObstacleStyle {
  const styles = getComputedStyle(canvas);
  const fill = styles.getPropertyValue('--simulator-obstacle-fill').trim() || DEFAULT_OBSTACLE_STYLE.fill;
  const previewFill = styles.getPropertyValue('--simulator-obstacle-preview-fill').trim() || fill;
  return { fill, previewFill };
}

interface BrushDrag {
  start: Vertex;
  downTarget: PointerTarget;
}

interface PanDrag {
  button: number;
  hasMoved: boolean;
  startX: number;
  startY: number;
  startPanX: number;
  startPanY: number;
}

export default function SimulatorCanvas({
  view,
  top,
  frame,
  focusBounds,
  freezeCameraOnClick,
  visibleTilesRef,
  camera: cameraOverride,
  onCameraChange,
  onPointerTarget,
  onPointerRelease,
  onHoverTarget,
  isBrushTool,
  onBrushPreview,
  onBrushCommit,
  onContextMenuRequest,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPaintingRef = useRef(false);
  const panDragRef = useRef<PanDrag | null>(null);
  const brushDragRef = useRef<BrushDrag | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [mapImagesLoaded, setMapImagesLoaded] = useState(0);

  const turns = turnsForTop(top);
  const fit = fitCamera(size.width, size.height, worldRectOfTiles(focusBounds), undefined, turns);
  const camera = cameraOverride ?? fit;
  const { minZoom, maxZoom } = zoomLimits(fit);

  const latestRef = useRef({ camera, minZoom, maxZoom, onCameraChange });
  useEffect(() => {
    latestRef.current = { camera, minZoom, maxZoom, onCameraChange };
  });

  useEffect(() => {
    if (!visibleTilesRef) return;
    visibleTilesRef.current = () => visibleTileBounds(camera, size.width, size.height, turns);
    return () => {
      visibleTilesRef.current = null;
    };
  }, [visibleTilesRef, camera, size, turns]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    function handleWheel(event: WheelEvent) {
      event.preventDefault();
      const latest = latestRef.current;
      const bounds = canvas!.getBoundingClientRect();
      const deltaY = event.deltaMode === 1 ? event.deltaY * WHEEL_LINE_HEIGHT_PX : event.deltaY;
      const next = zoomCameraAt(
        latest.camera,
        Math.exp(-deltaY * WHEEL_ZOOM_SPEED),
        event.clientX - bounds.left,
        event.clientY - bounds.top,
        latest.minZoom,
        latest.maxZoom,
      );
      latest.onCameraChange(next);
    }
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    let pendingFrame = 0;
    const unsubscribe = subscribeToMapImageLoads(() => {
      if (pendingFrame !== 0) return;
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = 0;
        setMapImagesLoaded((count) => count + 1);
      });
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(pendingFrame);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const pixelRatio = window.devicePixelRatio || 1;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = colors.bg;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = camera.zoom * pixelRatio;
    const { a, b, c, d } = rotationMatrix(turns);
    context.setTransform(a * scale, b * scale, c * scale, d * scale, camera.panX * pixelRatio, camera.panY * pixelRatio);
    drawSimulation(context, {
      ...view,
      zoom: camera.zoom,
      turns,
      obstacleStyle: obstacleStyleOf(canvas),
      viewport: visibleWorldBounds(camera, size.width, size.height, turns),
    });
  }, [view, frame, camera, size, turns, mapImagesLoaded]);

  function localPoint(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function worldPoint(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const point = localPoint(event);
    return screenToWorld(camera, point.x, point.y, turns);
  }

  function targetUnderPointer(event: PointerEvent<HTMLCanvasElement>): PointerTarget {
    const world = worldPoint(event);
    return pointerTargetFromWorldPoint(world.x, world.y);
  }

  function brushLineToPointer(drag: BrushDrag, event: PointerEvent<HTMLCanvasElement>): BrushLine {
    const world = worldPoint(event);
    return brushLine(drag.start, vertexFromWorldPoint(world.x, world.y));
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const wantsPan = event.button === MIDDLE_BUTTON || event.button === RIGHT_BUTTON;
    if (wantsPan) {
      panDragRef.current = {
        button: event.button,
        hasMoved: false,
        startX: event.clientX,
        startY: event.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
      };
      setIsPanning(true);
      return;
    }
    if (event.button !== LEFT_BUTTON) return;
    if (freezeCameraOnClick && cameraOverride === null && size.width > 0) onCameraChange(camera);
    const modifiers = modifiersOf(event);
    const target = targetUnderPointer(event);
    if (isBrushTool && !modifiers.ctrl) {
      const world = worldPoint(event);
      brushDragRef.current = { start: vertexFromWorldPoint(world.x, world.y), downTarget: target };
      return;
    }
    isPaintingRef.current = true;
    onPointerTarget(target, false, modifiers);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    onHoverTarget(targetUnderPointer(event));
    const pan = panDragRef.current;
    if (pan) {
      if (Math.hypot(event.clientX - pan.startX, event.clientY - pan.startY) > CLICK_MOVE_TOLERANCE_PX) pan.hasMoved = true;
      onCameraChange({
        zoom: camera.zoom,
        panX: pan.startPanX + event.clientX - pan.startX,
        panY: pan.startPanY + event.clientY - pan.startY,
      });
      return;
    }
    const brushDrag = brushDragRef.current;
    if (brushDrag) {
      onBrushPreview(brushLineToPointer(brushDrag, event));
      return;
    }
    if (!isPaintingRef.current) return;
    onPointerTarget(targetUnderPointer(event), true, modifiersOf(event));
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const pan = panDragRef.current;
    if (pan && pan.button === RIGHT_BUTTON && !pan.hasMoved && event.button === RIGHT_BUTTON) {
      onContextMenuRequest?.(targetUnderPointer(event), { x: event.clientX, y: event.clientY });
    }
    const brushDrag = brushDragRef.current;
    if (brushDrag) {
      const line = brushLineToPointer(brushDrag, event);
      if (isEmptyBrushLine(line)) onPointerTarget(brushDrag.downTarget, false, modifiersOf(event));
      else onBrushCommit(line);
      onBrushPreview(EMPTY_BRUSH_LINE);
    }
    stopDragging();
  }

  function stopDragging() {
    if (isPaintingRef.current) onPointerRelease();
    isPaintingRef.current = false;
    brushDragRef.current = null;
    panDragRef.current = null;
    setIsPanning(false);
  }

  const cursor = isPanning ? 'grabbing' : 'crosshair';

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={canvasRef}
        className={view.map ? 'simulator-canvas simulator-canvas--game-map' : 'simulator-canvas'}
        width={Math.round(size.width * (window.devicePixelRatio || 1))}
        height={Math.round(size.height * (window.devicePixelRatio || 1))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          onBrushPreview(EMPTY_BRUSH_LINE);
          stopDragging();
        }}
        onPointerLeave={() => onHoverTarget(null)}
        onContextMenu={(event) => event.preventDefault()}
        style={{ display: 'block', width: '100%', height: '100%', cursor, touchAction: 'none' }}
      />
    </div>
  );
}
