import { useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';
import { colors } from '../../theme';
import { CELL_SIZE, drawSimulation } from './drawSimulation';
import type { SimulationView } from './drawSimulation';
import { pointerTargetFromCanvasPoint } from './pointerTarget';
import type { PointerTarget } from './pointerTarget';

interface Props {
  view: SimulationView;
  frame: number;
  onPointerTarget: (target: PointerTarget, isDragContinuation: boolean) => void;
}

export default function SimulatorCanvas({ view, frame, onPointerTarget }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDraggingRef = useRef(false);
  const { width, height } = view.setup;

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (context) drawSimulation(context, view);
  }, [view, frame]);

  function targetUnderPointer(event: PointerEvent<HTMLCanvasElement>): PointerTarget | null {
    const bounds = event.currentTarget.getBoundingClientRect();
    const scale = (width * CELL_SIZE) / bounds.width;
    return pointerTargetFromCanvasPoint(view.setup, (event.clientX - bounds.left) * scale, (event.clientY - bounds.top) * scale);
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    isDraggingRef.current = true;
    const target = targetUnderPointer(event);
    if (target) onPointerTarget(target, false);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!isDraggingRef.current) return;
    const target = targetUnderPointer(event);
    if (target) onPointerTarget(target, true);
  }

  function stopDragging() {
    isDraggingRef.current = false;
  }

  return (
    <canvas
      ref={canvasRef}
      width={width * CELL_SIZE}
      height={height * CELL_SIZE}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      style={{
        width: '100%',
        maxWidth: width * CELL_SIZE,
        aspectRatio: `${width} / ${height}`,
        border: `1px solid ${colors.borderStrong}`,
        borderRadius: 6,
        cursor: 'crosshair',
        touchAction: 'none',
      }}
    />
  );
}
