import React, { useRef, useCallback, useState } from 'react';
import useSimStore from '../store/useSimStore';
import ParticleViewportCanvas from './ParticleViewportCanvas';

/**
 * SimulationStage — the centerpiece simulation viewport.
 * Hosts the canvas, diagnostics overlay badge, brush indicator, coordinate display.
 */
const SimulationStage = ({ engineRef, canvasRef, gridW, gridH }) => {
  const { diagnosticsMode, selectedMaterial, brushSize } = useSimStore();
  const overlayCanvasRef = useRef(null);
  const [mouseCoord, setMouseCoord] = useState({ x: 0, y: 0 });

  const handleMouseCoord = useCallback((x, y) => {
    setMouseCoord({ x, y });
  }, []);

  const canvasDisplayW = Math.min(gridW * 4, 640);
  const canvasDisplayH = Math.min(gridH * 4, 480);

  return (
    <div className="simulation-stage">
      <div className="simulation-viewport">
        <div className="viewport-grid" />

        <div className="canvas-wrapper">
          {/* Corner bracket decorations */}
          <div className="canvas-corner tl" />
          <div className="canvas-corner tr" />
          <div className="canvas-corner bl" />
          <div className="canvas-corner br" />

          {/* Main physics canvas — receives the shared canvasRef from App */}
          <ParticleViewportCanvas
            engineRef={engineRef}
            canvasRef={canvasRef}
            onMouseCoord={handleMouseCoord}
            gridW={gridW}
            gridH={gridH}
          />

          {/* Diagnostics velocity-arrow overlay canvas */}
          <canvas
            ref={overlayCanvasRef}
            id="overlay-canvas"
            width={gridW}
            height={gridH}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width:  `${canvasDisplayW}px`,
              height: `${canvasDisplayH}px`,
              pointerEvents: 'none',
              imageRendering: 'pixelated',
              display: diagnosticsMode ? 'block' : 'none',
            }}
          />

          <div className="canvas-overlay-label">
            SIMULATION MATRIX — {gridW}×{gridH} CELLS
          </div>
        </div>

        {/* Active brush indicator */}
        <div className="brush-indicator">
          <div className="brush-indicator-label">Active Brush</div>
          <div className="brush-indicator-material">{selectedMaterial}</div>
          <div className="brush-indicator-label">Radius: {brushSize}px</div>
        </div>

        {/* Diagnostics overlay badge */}
        {diagnosticsMode && (
          <div className="diag-status">
            <div className="diag-status-text">◈ VECTOR OVERLAY ACTIVE</div>
          </div>
        )}

        {/* Cursor coordinate display */}
        <div style={{
          position: 'absolute',
          bottom: 8, left: 8,
          background: 'rgba(8,13,20,0.85)',
          border: '1px solid var(--border-dim)',
          borderRadius: '2px',
          padding: '3px 8px',
          pointerEvents: 'none',
          backdropFilter: 'blur(4px)',
        }}>
          <span className="coord-display">
            X:{String(mouseCoord.x).padStart(3, '0')} Y:{String(mouseCoord.y).padStart(3, '0')}
          </span>
        </div>
      </div>
    </div>
  );
};

export default SimulationStage;
