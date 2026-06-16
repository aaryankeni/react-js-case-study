import React, { useRef, useCallback } from 'react';
import useSimStore from '../store/useSimStore';
import { MAT } from '../engine/SimulationEngine';
import { MATERIALS } from './MaterialSelectionGrid';

// Map material string IDs to MAT enum values
const MAT_MAP = {};
MATERIALS.forEach(m => { MAT_MAP[m.id] = m.mat; });

/**
 * ParticleViewportCanvas — the interactive 60fps simulation canvas.
 * Handles pointer events to spawn material at grid coordinates.
 * The actual pixel rendering is done by App's RAF loop via putImageData.
 *
 * Props:
 *   engineRef    — ref to SimulationEngine instance
 *   canvasRef    — shared ref (owned by App) to the canvas DOM element
 *   onMouseCoord — callback(gx, gy) for coordinate display
 *   gridW/gridH  — grid dimensions
 */
const ParticleViewportCanvas = ({
  engineRef,
  canvasRef,
  onMouseCoord,
  gridW,
  gridH,
}) => {
  const isDrawing = useRef(false);
  const lastPos   = useRef(null);

  const { selectedMaterial, brushSize } = useSimStore();

  // Convert mouse/touch event → grid cell coordinate
  const getGridPos = useCallback((e, canvas) => {
    const rect   = canvas.getBoundingClientRect();
    const scaleX = canvas.width  / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      gx: Math.floor((clientX - rect.left) * scaleX),
      gy: Math.floor((clientY - rect.top)  * scaleY),
    };
  }, []);

  const paintAt = useCallback((gx, gy) => {
    const engine = engineRef.current;
    if (!engine) return;
    const mat = MAT_MAP[selectedMaterial] ?? MAT.SAND;
    engine.spawnMaterial(gx, gy, brushSize, mat);
  }, [engineRef, selectedMaterial, brushSize]);

  // Bresenham line — fills between last and current grid position for smooth strokes
  const paintLine = useCallback((x0, y0, x1, y1) => {
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    for (let iter = 0; iter < 500; iter++) { // safety cap
      paintAt(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 <  dx) { err += dx; y0 += sy; }
    }
  }, [paintAt]);

  const handlePointerDown = useCallback((e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    isDrawing.current = true;
    const { gx, gy } = getGridPos(e, canvas);
    lastPos.current = { gx, gy };
    paintAt(gx, gy);
  }, [canvasRef, getGridPos, paintAt]);

  const handlePointerMove = useCallback((e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { gx, gy } = getGridPos(e, canvas);
    if (onMouseCoord) onMouseCoord(gx, gy);
    if (!isDrawing.current) return;
    if (lastPos.current) {
      paintLine(lastPos.current.gx, lastPos.current.gy, gx, gy);
    }
    lastPos.current = { gx, gy };
  }, [canvasRef, getGridPos, onMouseCoord, paintLine]);

  const handlePointerUp = useCallback(() => {
    isDrawing.current = false;
    lastPos.current   = null;
  }, []);

  const displayW = Math.min(gridW * 4, 640);
  const displayH = Math.min(gridH * 4, 480);

  return (
    <canvas
      ref={canvasRef}
      id="particle-canvas"
      className="particle-canvas"
      width={gridW}
      height={gridH}
      onMouseDown={handlePointerDown}
      onMouseMove={handlePointerMove}
      onMouseUp={handlePointerUp}
      onMouseLeave={handlePointerUp}
      onTouchStart={handlePointerDown}
      onTouchMove={handlePointerMove}
      onTouchEnd={handlePointerUp}
      style={{
        width:  `${displayW}px`,
        height: `${displayH}px`,
      }}
    />
  );
};

export default ParticleViewportCanvas;
