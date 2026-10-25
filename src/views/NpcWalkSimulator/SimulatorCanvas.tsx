import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { fitCamera, screenToWorld, zoomCameraAt, zoomLimits } from './camera';
import type { Camera } from './camera';
import type { WallEdge } from '../../simulator/grid';
import type { Tile } from '../../simulator/tile';
import { CELL_SIZE, drawSimulation } from './drawSimulation';
import type { SimulationView } from './drawSimulation';
import { focusTileBounds } from './focusRegion';
import { pointerTargetFromWorldPoint } from './pointerTarget';
import type { PointerTarget } from './pointerTarget';
import { vertexFromWorldPoint, wallLineEdges } from './wallLine';
import type { Vertex } from './wallLine';
import { colors } from '../../theme';

const WHEEL_ZOOM_SPEED = 0.0015;
const WHEEL_LINE_HEIGHT_PX = 16;
const LEFT_BUTTON = 0;
const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;

interface Props {
  view: Omit<SimulationView, 'viewport' | 'zoom'>;
  frame: number;
  camera: Camera | null;
  onCameraChange: (camera: Camera | null) => void;
  onPointerTarget: (target: PointerTarget, isDragContinuation: boolean, isEraseModifier: boolean) => void;
  onHoverTile: (tile: Tile | null) => void;
  isWallTool: boolean;
  onWallPreview: (edges: WallEdge[]) => void;
  onWallCommit: (edges: WallEdge[]) => void;
}

interface WallDrag {
  start: Vertex;
  fallbackEdge: WallEdge;
}

interface PanDrag {
  startX: number;
  startY: number;
  startPanX: number;
  startPanY: number;
}

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName);
}

export default function SimulatorCanvas({
  view,
  frame,
  camera: cameraOverride,
  onCameraChange,
  onPointerTarget,
  onHoverTile,
  isWallTool,
  onWallPreview,
  onWallCommit,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPaintingRef = useRef(false);
  const panDragRef = useRef<PanDrag | null>(null);
  const wallDragRef = useRef<WallDrag | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const focus = focusTileBounds(view.setup);
  const fit = fitCamera(size.width, size.height, {
    x: focus.minX * CELL_SIZE,
    y: -(focus.maxY + 1) * CELL_SIZE,
    width: (focus.maxX - focus.minX + 1) * CELL_SIZE,
    height: (focus.maxY - focus.minY + 1) * CELL_SIZE,
  });
  const camera = cameraOverride ?? fit;
  const { minZoom, maxZoom } = zoomLimits(fit);

  const latestRef = useRef({ camera, minZoom, maxZoom, onCameraChange });
  useEffect(() => {
    latestRef.current = { camera, minZoom, maxZoom, onCameraChange };
  });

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
    function handleKey(event: KeyboardEvent) {
      if (event.code !== 'Space' || isTypingTarget(event.target)) return;
      setIsSpaceHeld(event.type === 'keydown');
      if (event.type === 'keydown') event.preventDefault();
    }
    window.addEventListener('keydown', handleKey);
    window.addEventListener('keyup', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('keyup', handleKey);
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
    context.setTransform(
      camera.zoom * pixelRatio,
      0,
      0,
      camera.zoom * pixelRatio,
      camera.panX * pixelRatio,
      camera.panY * pixelRatio,
    );
    drawSimulation(context, {
      ...view,
      zoom: camera.zoom,
      viewport: {
        left: -camera.panX / camera.zoom,
        top: -camera.panY / camera.zoom,
        right: (size.width - camera.panX) / camera.zoom,
        bottom: (size.height - camera.panY) / camera.zoom,
      },
    });
  }, [view, frame, camera, size]);

  function localPoint(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function worldPoint(event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const point = localPoint(event);
    return screenToWorld(camera, point.x, point.y);
  }

  function targetUnderPointer(event: PointerEvent<HTMLCanvasElement>): PointerTarget {
    const world = worldPoint(event);
    return pointerTargetFromWorldPoint(world.x, world.y);
  }

  function wallEdgesToPointer(drag: WallDrag, event: PointerEvent<HTMLCanvasElement>): WallEdge[] {
    const world = worldPoint(event);
    return wallLineEdges(drag.start, vertexFromWorldPoint(world.x, world.y));
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const wantsPan =
      event.button === MIDDLE_BUTTON || event.button === RIGHT_BUTTON || (event.button === LEFT_BUTTON && isSpaceHeld);
    if (wantsPan) {
      panDragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
      };
      setIsPanning(true);
      return;
    }
    if (event.button !== LEFT_BUTTON) return;
    if (cameraOverride === null && size.width > 0) onCameraChange(camera);
    const isEraseModifier = event.ctrlKey || event.metaKey;
    const target = targetUnderPointer(event);
    if (isWallTool && !isEraseModifier) {
      const world = worldPoint(event);
      wallDragRef.current = { start: vertexFromWorldPoint(world.x, world.y), fallbackEdge: target.nearestEdge };
      return;
    }
    isPaintingRef.current = true;
    onPointerTarget(target, false, isEraseModifier);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    onHoverTile(targetUnderPointer(event).tile);
    const pan = panDragRef.current;
    if (pan) {
      onCameraChange({
        zoom: camera.zoom,
        panX: pan.startPanX + event.clientX - pan.startX,
        panY: pan.startPanY + event.clientY - pan.startY,
      });
      return;
    }
    const wallDrag = wallDragRef.current;
    if (wallDrag) {
      onWallPreview(wallEdgesToPointer(wallDrag, event));
      return;
    }
    if (!isPaintingRef.current) return;
    onPointerTarget(targetUnderPointer(event), true, event.ctrlKey || event.metaKey);
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const wallDrag = wallDragRef.current;
    if (wallDrag) {
      const edges = wallEdgesToPointer(wallDrag, event);
      onWallCommit(edges.length > 0 ? edges : [wallDrag.fallbackEdge]);
      onWallPreview([]);
    }
    stopDragging();
  }

  function stopDragging() {
    isPaintingRef.current = false;
    wallDragRef.current = null;
    panDragRef.current = null;
    setIsPanning(false);
  }

  const cursor = isPanning ? 'grabbing' : isSpaceHeld ? 'grab' : 'crosshair';

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0 }}>
      <canvas
        ref={canvasRef}
        width={Math.round(size.width * (window.devicePixelRatio || 1))}
        height={Math.round(size.height * (window.devicePixelRatio || 1))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          onWallPreview([]);
          stopDragging();
        }}
        onPointerLeave={() => onHoverTile(null)}
        onContextMenu={(event) => event.preventDefault()}
        style={{ display: 'block', width: '100%', height: '100%', cursor, touchAction: 'none' }}
      />
    </div>
  );
}
