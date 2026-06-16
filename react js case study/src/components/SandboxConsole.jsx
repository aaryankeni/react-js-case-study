import React from 'react';
import useSimStore from '../store/useSimStore';
import ToolbarActionStrip from './ToolbarActionStrip';
import MaterialSelectionGrid from './MaterialSelectionGrid';

/**
 * SandboxConsole — left-panel simulation control station.
 * Contains: ToolbarActionStrip, MaterialSelectionGrid,
 * physics config rails (brush, gravity, viscosity, diagnostics toggle).
 */
const SandboxConsole = ({ onInit, onClear, onLoadPreset }) => {
  const {
    brushSize, setBrushSize,
    gravityStrength, setGravity,
    viscosity, setViscosity,
    diagnosticsMode, toggleDiagnostics,
  } = useSimStore();

  return (
    <div className="sandbox-console">

      {/* ── Section: Actions ── */}
      <div className="console-section">
        <div className="console-section-title">Simulation Controls</div>
        <ToolbarActionStrip
          onInit={onInit}
          onClear={onClear}
          onLoadPreset={onLoadPreset}
        />
      </div>

      {/* ── Section: Material Brush ── */}
      <div className="console-section">
        <div className="console-section-title">Material Brush Matrix</div>
        <MaterialSelectionGrid />
      </div>

      {/* ── Section: Brush Config ── */}
      <div className="console-section">
        <div className="console-section-title">Brush Parameters</div>
        <div className="config-rail">
          <div className="config-row">
            <span className="config-label">Radius (px):</span>
            <input
              id="input-brush-size"
              type="number"
              className="config-input"
              min={1} max={12}
              value={brushSize}
              onChange={e => setBrushSize(e.target.value)}
            />
          </div>
          <input
            type="range"
            className="config-range"
            min={1} max={12}
            value={brushSize}
            onChange={e => setBrushSize(e.target.value)}
          />
        </div>
      </div>

      {/* ── Section: Physics Config ── */}
      <div className="console-section">
        <div className="console-section-title">Physics Parameters</div>
        <div className="config-rail">
          <div className="config-row">
            <span className="config-label">Gravity (g):</span>
            <input
              id="input-gravity"
              type="number"
              className="config-input"
              min={0} max={5} step={0.1}
              value={gravityStrength}
              onChange={e => setGravity(e.target.value)}
            />
          </div>
          <input
            type="range"
            className="config-range"
            min={0} max={5} step={0.1}
            value={gravityStrength}
            onChange={e => setGravity(e.target.value)}
          />

          <div className="config-row" style={{ marginTop: 6 }}>
            <span className="config-label">Viscosity (ν):</span>
            <input
              id="input-viscosity"
              type="number"
              className="config-input"
              min={0} max={1} step={0.001}
              value={viscosity}
              onChange={e => setViscosity(e.target.value)}
            />
          </div>
          <input
            type="range"
            className="config-range"
            min={0} max={0.05} step={0.001}
            value={viscosity}
            onChange={e => setViscosity(e.target.value)}
          />
        </div>
      </div>

      {/* ── Section: Display Toggles ── */}
      <div className="console-section">
        <div className="console-section-title">Display Options</div>
        <div className="config-rail">
          <label
            className="toggle-switch"
            htmlFor="toggle-diag"
            onClick={toggleDiagnostics}
            style={{ cursor: 'pointer' }}
          >
            <div className={`toggle-track${diagnosticsMode ? ' on' : ''}`}>
              <div className="toggle-thumb" />
            </div>
            <span>Diagnostics Mode</span>
          </label>
          <div style={{
            fontFamily: 'var(--font-ui)',
            fontSize: '12pt',
            color: 'var(--text-dim)',
            lineHeight: 1.4,
            marginTop: 4,
            paddingLeft: 4,
          }}>
            {diagnosticsMode
              ? '◈ Velocity vector mesh overlay active — orange arrows show fluid flow direction.'
              : 'Toggle to superimpose velocity vector mesh.'}
          </div>
        </div>
      </div>

      {/* ── Section: Legend ── */}
      <div className="console-section">
        <div className="console-section-title">Reaction Matrix</div>
        <div style={{
          fontFamily: 'var(--font-ui)',
          fontSize: '12pt',
          color: 'var(--text-dim)',
          lineHeight: 1.6,
          padding: '2px 4px',
        }}>
          <div>🔥 + 💧 → Steam ↑</div>
          <div>🔥 + Oil → Spread</div>
          <div>🔥 + Gas → Ignite</div>
          <div>Sand floats on Water</div>
          <div>Oil floats on Water</div>
        </div>
      </div>

    </div>
  );
};

export default SandboxConsole;
