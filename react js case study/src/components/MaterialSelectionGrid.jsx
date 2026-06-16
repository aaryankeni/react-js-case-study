import React from 'react';
import useSimStore from '../store/useSimStore';
import { MAT } from '../engine/SimulationEngine';

const MATERIALS = [
  {
    id: 'STONE',
    mat: MAT.STONE,
    label: 'Static Stone (Barrier)',
    color: '#5a6470',
    desc: 'Immovable barrier; reflects fluid',
  },
  {
    id: 'SAND',
    mat: MAT.SAND,
    label: 'Granular Sand',
    color: '#d4aa60',
    desc: 'Falls and slides into piles',
  },
  {
    id: 'WATER',
    mat: MAT.WATER,
    label: 'Fluid Water',
    color: '#2277dd',
    desc: 'Navier-Stokes incompressible fluid',
  },
  {
    id: 'OIL',
    mat: MAT.OIL,
    label: 'Oil',
    color: '#887722',
    desc: 'Floats on water; burns when ignited',
  },
  {
    id: 'FIRE',
    mat: MAT.FIRE,
    label: 'Fire',
    color: '#ff5522',
    desc: 'Rises, consumes oil, extinguished by water → steam',
  },
  {
    id: 'GAS',
    mat: MAT.GAS,
    label: 'Volatile Gas',
    color: '#88ddaa',
    desc: 'Rises, disperses, ignites near fire',
  },
  {
    id: 'ERASER',
    mat: MAT.ERASER,
    label: 'Clearing Eraser',
    color: '#cc3344',
    desc: 'Removes cells in brush area',
  },
];

/**
 * MaterialSelectionGrid — multi-row brush selector.
 * Each material shown with color swatch and descriptive label.
 */
const MaterialSelectionGrid = () => {
  const { selectedMaterial, setMaterial } = useSimStore();

  return (
    <div className="material-grid">
      {MATERIALS.map(m => (
        <button
          key={m.id}
          id={`mat-${m.id.toLowerCase()}`}
          className={`material-btn${selectedMaterial === m.id ? ' active' : ''}`}
          onClick={() => setMaterial(m.id)}
          title={m.desc}
        >
          <span
            className="material-swatch"
            style={{ background: m.color }}
          />
          <span>{m.label}</span>
        </button>
      ))}
    </div>
  );
};

export { MATERIALS };
export default MaterialSelectionGrid;
