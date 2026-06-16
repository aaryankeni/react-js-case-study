import React, { useCallback } from 'react';
import useSimStore from '../store/useSimStore';

/**
 * SandboxTelemetryHUD — bottom-docked performance monitor.
 * Displays: Settled Cells, Active Fluid Nodes, Compute Latency, FPS.
 * Includes export and screenshot buttons.
 */
const SandboxTelemetryHUD = ({ engineRef, canvasRef }) => {
  const {
    settledCells, activeFluidNodes,
    computeLatencyMs, fps,
  } = useSimStore();

  // Export simulation grid state as JSON
  const handleExportJSON = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const json = engine.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `sandbox_state_${Date.now()}.json`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  }, [engineRef]);

  // Download canvas screenshot as PNG
  const handleScreenshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url  = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `sandbox_snapshot_${Date.now()}.png`;
    link.href = url;
    link.click();
  }, [canvasRef]);

  const fpsColor = fps >= 55 ? 'var(--accent-success)'
    : fps >= 30 ? 'var(--accent-warning)'
    : 'var(--accent-danger)';

  const latColor = computeLatencyMs <= 8  ? 'var(--accent-success)'
    : computeLatencyMs <= 16 ? 'var(--accent-warning)'
    : 'var(--accent-danger)';

  return (
    <div className="telemetry-hud">
      <div className="hud-metrics">
        {/* Metric 1: Settled Cells */}
        <div className="hud-metric">
          <div className="hud-metric-label">Total Settled Cells</div>
          <div className="hud-metric-value value-live">{settledCells.toLocaleString()}</div>
        </div>

        {/* Metric 2: Active Fluid Nodes */}
        <div className="hud-metric">
          <div className="hud-metric-label">Active Fluid Particle Nodes</div>
          <div className="hud-metric-value value-live" style={{ color: 'var(--accent-primary)' }}>
            {activeFluidNodes.toLocaleString()}
          </div>
        </div>

        {/* Metric 3: Compute Latency */}
        <div className="hud-metric">
          <div className="hud-metric-label">Matrix Compute Execution Latency</div>
          <div className="hud-metric-value value-live" style={{ color: latColor }}>
            {computeLatencyMs.toFixed(1)}
            <span className="hud-metric-unit">ms</span>
          </div>
        </div>

        {/* Metric 4: FPS */}
        <div className="hud-metric">
          <div className="hud-metric-label">Frame Rate Frequency</div>
          <div className="hud-metric-value value-live" style={{ color: fpsColor }}>
            {fps.toFixed(1)}
            <span className="hud-metric-unit">Hz</span>
          </div>
        </div>
      </div>

      {/* Utility actions */}
      <div className="hud-actions">
        <button
          id="btn-export-json"
          className="hud-btn"
          onClick={handleExportJSON}
          title="Export Canvas State Layout to Flat JSON Asset String"
        >
          ⬇ Export Canvas State Layout to Flat JSON Asset String
        </button>
        <button
          id="btn-screenshot"
          className="hud-btn"
          onClick={handleScreenshot}
          title="Download Screen Capture Snapshot"
        >
          📷 Download Screen Capture Snapshot
        </button>
      </div>
    </div>
  );
};

export default SandboxTelemetryHUD;
