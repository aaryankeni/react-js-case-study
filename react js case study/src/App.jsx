import React, { useRef, useEffect, useCallback, useState } from 'react';
import useSimStore from './store/useSimStore';
import { SimulationEngine } from './engine/SimulationEngine';
import SandboxConsole from './components/SandboxConsole';
import SimulationStage from './components/SimulationStage';
import SandboxTelemetryHUD from './components/SandboxTelemetryHUD';

const GRID_W = 160;
const GRID_H = 120;
const LS_KEY = 'sandspiel_state_v1';

function App() {
  const engineRef   = useRef(null);
  const canvasRef   = useRef(null);
  const rafRef      = useRef(null);
  const imgDataRef  = useRef(null);
  const lastFrameTs = useRef(performance.now());
  const fpsHistory  = useRef([]);

  const {
    isPaused, diagnosticsMode,
    gravityStrength, viscosity,
    updateTelemetry
  } = useSimStore();

  // Stable mutable refs — read inside RAF without stale closure issues
  const isPausedRef    = useRef(false);
  const gravityRef     = useRef(1.0);
  const viscosityRef   = useRef(0.001);
  const diagRef        = useRef(false);

  // Sync refs on every render (cheap)
  isPausedRef.current  = isPaused;
  gravityRef.current   = gravityStrength;
  viscosityRef.current = viscosity;
  diagRef.current      = diagnosticsMode;

  // ===================== INIT ENGINE =====================
  // Called once after the canvas DOM node is confirmed mounted
  const initEngine = useCallback((canvas) => {
    const engine = new SimulationEngine(GRID_W, GRID_H);
    engineRef.current = engine;

    // Set canvas pixel size
    canvas.width  = GRID_W;
    canvas.height = GRID_H;

    // Create ImageData buffer (same size as grid)
    const ctx = canvas.getContext('2d');
    imgDataRef.current = ctx.createImageData(GRID_W, GRID_H);

    // Restore from localStorage
    try {
      const saved = localStorage.getItem(LS_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (data && Array.isArray(data.cells)) {
          data.cells.forEach(({ i, m }) => {
            if (i >= 0 && i < engine.N) engine.cells[i] = m;
          });
        }
      }
    } catch (_) { /* ignore */ }

    return engine;
  }, []);

  // ===================== CLEAR =====================
  const handleClear = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.cells.fill(0);
    engine.velX.fill(0);
    engine.velY.fill(0);
    engine.pressure.fill(0);
    engine.fireTTL.fill(0);
    engine.heat.fill(0);
    engine.moved.fill(0);
    localStorage.removeItem(LS_KEY);
  }, []);

  // ===================== INIT FIELD =====================
  const handleInit = useCallback(() => {
    handleClear();
  }, [handleClear]);

  // ===================== LOAD PRESET =====================
  const handleLoadPreset = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.loadMazePrest();
  }, []);

  // ===================== SAVE TO LS =====================
  const saveToLS = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      localStorage.setItem(LS_KEY, engine.exportJSON());
    } catch (_) { /* ignore quota */ }
  }, []);

  // ===================== RAF RENDER LOOP =====================
  const renderLoop = useCallback((ts) => {
    rafRef.current = requestAnimationFrame(renderLoop);

    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;

    // Lazy-init ImageData if somehow missing
    if (!imgDataRef.current) {
      const ctx = canvas.getContext('2d');
      imgDataRef.current = ctx.createImageData(GRID_W, GRID_H);
    }

    const raw = ts - lastFrameTs.current;
    const dt  = Math.min(raw / 1000, 0.05); // cap at 50ms
    lastFrameTs.current = ts;

    // Rolling FPS
    if (dt > 0) {
      fpsHistory.current.push(1 / dt);
      if (fpsHistory.current.length > 30) fpsHistory.current.shift();
    }
    const fps = fpsHistory.current.length > 0
      ? fpsHistory.current.reduce((a, b) => a + b, 0) / fpsHistory.current.length
      : 0;

    let latency = 0;
    if (!isPausedRef.current) {
      const t0 = performance.now();
      engine.step(dt, gravityRef.current, viscosityRef.current);
      latency = performance.now() - t0;

      updateTelemetry({
        settledCells:     engine.settledCells,
        activeFluidNodes: engine.activeFluidNodes,
        computeLatencyMs: latency,
        fps,
      });
    }

    // Write pixels to canvas
    engine.render();
    const imgData = imgDataRef.current;
    imgData.data.set(engine.pixelData);
    const ctx = canvas.getContext('2d');
    ctx.putImageData(imgData, 0, 0);
  }, [updateTelemetry]);

  // ===================== MOUNT EFFECT =====================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Init engine now that canvas is in the DOM
    initEngine(canvas);

    // Start RAF loop
    lastFrameTs.current = performance.now();
    rafRef.current = requestAnimationFrame(renderLoop);

    // Auto-save every 30s
    const saveInterval = setInterval(saveToLS, 30000);

    return () => {
      cancelAnimationFrame(rafRef.current);
      clearInterval(saveInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount only

  return (
    <div className="app-root">
      {/* Scanline CRT effect */}
      <div className="scanline" aria-hidden="true" />

      {/* Header */}
      <header className="app-header">
        <div className="app-header-title">
          ◈ FLUID DYNAMICS CELLULAR SAND SPIEL SANDBOX
        </div>
        <div className="app-header-sub">
          Navier-Stokes · Granular CA · Reaction Matrix
        </div>
        <div className="app-header-badge">
          <span className={`badge ${isPaused ? 'badge-paused' : 'badge-active'}`}>
            {isPaused ? '⏸ PAUSED' : '▶ LIVE'}
          </span>
          <span className="badge" style={{
            borderColor: 'var(--accent-primary)',
            color: 'var(--accent-primary)',
            background: 'rgba(0,170,255,0.08)',
          }}>
            {GRID_W}×{GRID_H}
          </span>
        </div>
      </header>

      {/* Body */}
      <div className="app-body">
        {/* Left panel */}
        <SandboxConsole
          onInit={handleInit}
          onClear={handleClear}
          onLoadPreset={handleLoadPreset}
        />

        {/* Center: stage + status + HUD */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <SimulationStage
            engineRef={engineRef}
            canvasRef={canvasRef}
            gridW={GRID_W}
            gridH={GRID_H}
          />

          {/* Status strip */}
          <div className="status-strip">
            <div className={`status-dot${isPaused ? ' paused' : ''}`} />
            <span>
              {isPaused ? 'Physics Loop: SUSPENDED' : 'Physics Loop: ACTIVE — 60fps requestAnimationFrame'}
            </span>
            <span style={{ marginLeft: 'auto', color: 'var(--text-dim)' }}>
              Incompressible Navier-Stokes · Gauss-Seidel Pressure Solve · Granular CA · Reactive Matrix
            </span>
          </div>

          {/* Telemetry HUD */}
          <SandboxTelemetryHUD
            engineRef={engineRef}
            canvasRef={canvasRef}
          />
        </div>
      </div>
    </div>
  );
}

export default App;
