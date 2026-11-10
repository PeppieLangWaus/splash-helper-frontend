import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent, RefObject } from 'react';
import { VIEW_INSETS, easeInOutCubic, fitCamera, interpolateCamera, rotationMatrix, screenToWorld, turnsForTop, visibleWorldBounds, zoomCameraAt, zoomLimits } from './camera';
import type { Camera, CompassDirection, ViewInsets } from './camera';
import { DEFAULT_OBSTACLE_STYLE, drawSimulation } from './drawSimulation';
import type { ObstacleStyle } from './drawSimulation';
import { subscribeToClickImageLoads } from './drawClicks';
import { subscribeToSpellImageLoads } from './drawSpells';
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
const CAMERA_TRANSITION_MS = 900;

/** When the latest tick ran and how long the models take to slide to their new true tiles. */
export interface TickMotion {
  startedAt: number;
  durationMs: number;
}

function motionProgress(motion: TickMotion | null): number {
  if (!motion) return 1;
  return Math.min(1, Math.max(0, (performance.now() - motion.startedAt) / motion.durationMs));
}

interface Props {
  view: Omit<SimulationView, 'viewport' | 'zoom' | 'turns' | 'obstacleStyle' | 'progress'>;
  motion: TickMotion | null;
  top: CompassDirection;
  frame: number;
  focusBounds: TileBounds;
  insets?: ViewInsets;
  /** When this changes (compared by identity), the camera glides from where it is to the one that fits `focusBounds`, instead of jumping. */
  transitionKey?: unknown;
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
  pickCursor?: CSSProperties['cursor'];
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
  const border = styles.getPropertyValue('--simulator-obstacle-border').trim() || DEFAULT_OBSTACLE_STYLE.border;
  return { fill, previewFill, border };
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
  motion,
  top,
  frame,
  focusBounds,
  insets = VIEW_INSETS,
  transitionKey,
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
  pickCursor,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPaintingRef = useRef(false);
  const panDragRef = useRef<PanDrag | null>(null);
  const brushDragRef = useRef<BrushDrag | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [mapImagesLoaded, setMapImagesLoaded] = useState(0);
  const [gliding, setGliding] = useState<Camera | null>(null);

  const turns = turnsForTop(top);
  const fit = fitCamera(size.width, size.height, worldRectOfTiles(focusBounds), insets, turns);
  const camera = cameraOverride ?? gliding ?? fit;
  const { minZoom, maxZoom } = zoomLimits(fit);

  const latestRef = useRef({ camera, fit, size, turns, minZoom, maxZoom, onCameraChange });
  const seenTransitionKeyRef = useRef(transitionKey);
  const glideFrameRef = useRef(0);

  useLayoutEffect(() => {
    if (Object.is(seenTransitionKeyRef.current, transitionKey)) return;
    seenTransitionKeyRef.current = transitionKey;
    const { camera: from, size: viewSize } = latestRef.current;
    cancelAnimationFrame(glideFrameRef.current);
    if (viewSize.width === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const startedAt = performance.now();
    function glide(now: number) {
      const latest = latestRef.current;
      const progress = Math.min(1, (now - startedAt) / CAMERA_TRANSITION_MS);
      if (progress >= 1) {
        setGliding(null);
        return;
      }
      setGliding(interpolateCamera(from, latest.fit, easeInOutCubic(progress), latest.size.width, latest.size.height, latest.turns));
      glideFrameRef.current = requestAnimationFrame(glide);
    }
    glide(startedAt);
  }, [transitionKey]);

  useEffect(() => () => cancelAnimationFrame(glideFrameRef.current), []);

  useEffect(() => {
    latestRef.current = { camera, fit, size, turns, minZoom, maxZoom, onCameraChange };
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
    const redrawOnImageLoad = () => {
      if (pendingFrame !== 0) return;
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = 0;
        setMapImagesLoaded((count) => count + 1);
      });
    };
    const unsubscribeMap = subscribeToMapImageLoads(redrawOnImageLoad);
    const unsubscribeSpells = subscribeToSpellImageLoads(redrawOnImageLoad);
    const unsubscribeClicks = subscribeToClickImageLoads(redrawOnImageLoad);
    return () => {
      unsubscribeMap();
      unsubscribeSpells();
      unsubscribeClicks();
      cancelAnimationFrame(pendingFrame);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const pixelRatio = window.devicePixelRatio || 1;
    const scale = camera.zoom * pixelRatio;
    const { a, b, c, d } = rotationMatrix(turns);
    const obstacleStyle = obstacleStyleOf(canvas);
    const viewport = visibleWorldBounds(camera, size.width, size.height, turns);

    const paintedTick = view.simulation.tick;
    let animationFrame = 0;
    function paint() {
      // The simulation is advanced in place before React re-renders, so a frame from the last tick must not draw the new tick with its old progress.
      if (view.simulation.tick !== paintedTick) return;
      const progress = motionProgress(motion);
      context!.setTransform(1, 0, 0, 1, 0, 0);
      context!.fillStyle = colors.bg;
      context!.fillRect(0, 0, canvas!.width, canvas!.height);
      context!.setTransform(a * scale, b * scale, c * scale, d * scale, camera.panX * pixelRatio, camera.panY * pixelRatio);
      drawSimulation(context!, { ...view, zoom: camera.zoom, turns, obstacleStyle, viewport, progress });
      if (progress < 1) animationFrame = requestAnimationFrame(paint);
    }
    paint();
    return () => cancelAnimationFrame(animationFrame);
  }, [view, frame, motion, camera, size, turns, mapImagesLoaded]);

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
    return brushLine(drag.start, vertexFromWorldPoint(world.x, world.y), world);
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

  const cursor = isPanning ? 'grabbing' : (pickCursor ?? 'crosshair');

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
