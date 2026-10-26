import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { fitCamera, rotationMatrix, screenToWorld, turnsForTop, visibleWorldBounds, zoomCameraAt, zoomLimits } from './camera';
import type { Camera, CompassDirection } from './camera';
import { CELL_SIZE, drawSimulation } from './drawSimulation';
import type { SimulationView } from './drawSimulation';
import { focusTileBounds } from './focusRegion';
import { pointerTargetFromWorldPoint } from './pointerTarget';
import type { PointerTarget } from './pointerTarget';
import { EMPTY_BRUSH_LINE, brushLine, isEmptyBrushLine, vertexFromWorldPoint } from './wallLine';
import type { BrushLine, Vertex } from './wallLine';
import { colors } from '../../theme';

const WHEEL_ZOOM_SPEED = 0.0015;
const WHEEL_LINE_HEIGHT_PX = 16;
const LEFT_BUTTON = 0;
const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;

interface Props {
  view: Omit<SimulationView, 'viewport' | 'zoom' | 'turns'>;
  top: CompassDirection;
  frame: number;
  camera: Camera | null;
  onCameraChange: (camera: Camera | null) => void;
  onPointerTarget: (target: PointerTarget, isDragContinuation: boolean, isEraseModifier: boolean) => void;
  onHoverTarget: (target: PointerTarget | null) => void;
  isBrushTool: boolean;
  onBrushPreview: (line: BrushLine) => void;
  onBrushCommit: (line: BrushLine) => void;
}

interface BrushDrag {
  start: Vertex;
  downTarget: PointerTarget;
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
  top,
  frame,
  camera: cameraOverride,
  onCameraChange,
  onPointerTarget,
  onHoverTarget,
  isBrushTool,
  onBrushPreview,
  onBrushCommit,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPaintingRef = useRef(false);
  const panDragRef = useRef<PanDrag | null>(null);
  const brushDragRef = useRef<BrushDrag | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const turns = turnsForTop(top);
  const focus = focusTileBounds(view.setup);
  const fit = fitCamera(
    size.width,
    size.height,
    {
      x: focus.minX * CELL_SIZE,
      y: -(focus.maxY + 1) * CELL_SIZE,
      width: (focus.maxX - focus.minX + 1) * CELL_SIZE,
      height: (focus.maxY - focus.minY + 1) * CELL_SIZE,
    },
    undefined,
    turns,
  );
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
    const scale = camera.zoom * pixelRatio;
    const { a, b, c, d } = rotationMatrix(turns);
    context.setTransform(a * scale, b * scale, c * scale, d * scale, camera.panX * pixelRatio, camera.panY * pixelRatio);
    drawSimulation(context, {
      ...view,
      zoom: camera.zoom,
      turns,
      viewport: visibleWorldBounds(camera, size.width, size.height, turns),
    });
  }, [view, frame, camera, size, turns]);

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
    if (isBrushTool && !isEraseModifier) {
      const world = worldPoint(event);
      brushDragRef.current = { start: vertexFromWorldPoint(world.x, world.y), downTarget: target };
      return;
    }
    isPaintingRef.current = true;
    onPointerTarget(target, false, isEraseModifier);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    onHoverTarget(targetUnderPointer(event));
    const pan = panDragRef.current;
    if (pan) {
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
    onPointerTarget(targetUnderPointer(event), true, event.ctrlKey || event.metaKey);
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const brushDrag = brushDragRef.current;
    if (brushDrag) {
      const line = brushLineToPointer(brushDrag, event);
      if (isEmptyBrushLine(line)) onPointerTarget(brushDrag.downTarget, false, false);
      else onBrushCommit(line);
      onBrushPreview(EMPTY_BRUSH_LINE);
    }
    stopDragging();
  }

  function stopDragging() {
    isPaintingRef.current = false;
    brushDragRef.current = null;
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
