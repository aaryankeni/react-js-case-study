import { create } from 'zustand';

/**
 * Zustand store for high-level simulation configuration toggles.
 * The actual physics simulation state lives in raw memory buffers
 * outside React's lifecycle (in SimulationEngine.js).
 */
const useSimStore = create((set, get) => ({
  // --- Physics Config ---
  isPaused: false,
  diagnosticsMode: false,
  gravityStrength: 1.0,
  viscosity: 0.001,
  brushSize: 3,
  selectedMaterial: 'SAND',

  // --- Grid Config ---
  gridW: 160,
  gridH: 120,

  // --- Telemetry (updated each frame) ---
  settledCells: 0,
  activeFluidNodes: 0,
  computeLatencyMs: 0,
  fps: 0,

  // --- Actions ---
  togglePause: () => set(s => ({ isPaused: !s.isPaused })),
  toggleDiagnostics: () => set(s => ({ diagnosticsMode: !s.diagnosticsMode })),

  setMaterial: (m) => set({ selectedMaterial: m }),
  setBrushSize: (n) => set({ brushSize: Math.max(1, Math.min(12, parseInt(n) || 1)) }),
  setGravity: (v) => set({ gravityStrength: parseFloat(v) || 1.0 }),
  setViscosity: (v) => set({ viscosity: parseFloat(v) || 0.001 }),

  updateTelemetry: (t) => set({
    settledCells: t.settledCells,
    activeFluidNodes: t.activeFluidNodes,
    computeLatencyMs: t.computeLatencyMs,
    fps: t.fps,
  }),
}));

export default useSimStore;
