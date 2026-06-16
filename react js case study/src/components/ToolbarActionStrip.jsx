import React, { useCallback } from 'react';
import useSimStore from '../store/useSimStore';

/**
 * ToolbarActionStrip — horizontal action buttons for simulation control.
 * All buttons use 12pt Times New Roman per design spec.
 */
const ToolbarActionStrip = ({ onInit, onClear, onLoadPreset }) => {
  const { isPaused, togglePause } = useSimStore();

  return (
    <div className="toolbar-action-strip">
      <button
        id="btn-init"
        className="toolbar-btn btn-accent"
        onClick={onInit}
        title="Initialize Simulation Field — Reset physics state and re-initialize grid"
      >
        ⦿ Initialize Simulation Field
      </button>

      <button
        id="btn-pause"
        className="toolbar-btn"
        onClick={togglePause}
        title={isPaused ? 'Resume physics loop' : 'Pause physics loop'}
      >
        {isPaused ? '▶ Resume Physics Loop' : '⏸ Pause Physics Loop'}
      </button>

      <button
        id="btn-clear"
        className="toolbar-btn btn-danger"
        onClick={onClear}
        title="Clear All Cells — Wipe the simulation grid"
      >
        ✕ Clear All Cells
      </button>

      <button
        id="btn-preset"
        className="toolbar-btn"
        onClick={onLoadPreset}
        title="Load Structured Fluid Maze Preset — A pre-built obstacle course"
      >
        ◈ Load Structured Fluid Maze Preset
      </button>
    </div>
  );
};

export default ToolbarActionStrip;
