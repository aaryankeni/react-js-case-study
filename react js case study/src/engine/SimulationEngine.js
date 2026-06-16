/**
 * SimulationEngine.js
 * =====================================================================
 * Core physics engine for the Fluid Dynamics Cellular Sand Spiel Sandbox.
 * Operates entirely on raw TypedArrays, bypassing React lifecycle for
 * maximum 60fps performance on a 200×200 grid.
 *
 * Architecture:
 *  - Granular Cellular Automata: Sand, Stone, Oil particles
 *  - Eulerian Grid Navier-Stokes (simplified incompressible): Water, Gas
 *  - Dynamic Element Reactive Matrix: Fire->Steam, Fire->consume Oil
 * =====================================================================
 */

// ===================== MATERIAL TYPE CONSTANTS =====================
export const MAT = {
  EMPTY:  0,
  STONE:  1,
  SAND:   2,
  WATER:  3,
  OIL:    4,
  FIRE:   5,
  GAS:    6,
  STEAM:  7,
  ERASER: 99,
};

export const MATERIAL_COLORS = {
  [MAT.EMPTY]:  [6,   12,  20,  255],
  [MAT.STONE]:  [90,  100, 112, 255],
  [MAT.SAND]:   [210, 170, 90,  255],
  [MAT.WATER]:  [30,  100, 220, 255],
  [MAT.OIL]:    [100, 80,  20,  255],
  [MAT.FIRE]:   [255, 80,  20,  255],
  [MAT.GAS]:    [120, 200, 160, 255],
  [MAT.STEAM]:  [180, 210, 220, 255],
};

// Density rankings for fluid displacement (higher = sinks more)
const DENSITY = {
  [MAT.EMPTY]: 0,
  [MAT.GAS]:   1,
  [MAT.STEAM]: 2,
  [MAT.FIRE]:  3,
  [MAT.WATER]: 8,
  [MAT.OIL]:   6,
  [MAT.SAND]:  14,
  [MAT.STONE]: 999,
};

const FLUID_MATS = new Set([MAT.WATER, MAT.OIL]);
const GAS_MATS   = new Set([MAT.GAS, MAT.STEAM, MAT.FIRE]);
const LIQUID_MATS = new Set([MAT.WATER, MAT.OIL]);

export class SimulationEngine {
  constructor(W, H) {
    this.W = W;
    this.H = H;
    this.N = W * H;

    // --- Primary Cell Grid ---
    // Each cell: material type
    this.cells    = new Uint8Array(this.N);
    // Temperature / energy (0..255)
    this.heat     = new Uint8Array(this.N);
    // Moved flag for CA (prevents double-update per frame)
    this.moved    = new Uint8Array(this.N);

    // --- Eulerian Fluid Grid (float32 per cell) ---
    // Velocity fields
    this.velX     = new Float32Array(this.N);
    this.velY     = new Float32Array(this.N);
    // Pressure field
    this.pressure = new Float32Array(this.N);
    // Divergence scratch
    this.divBuf   = new Float32Array(this.N);
    // New velocity temps
    this.velXNew  = new Float32Array(this.N);
    this.velYNew  = new Float32Array(this.N);

    // --- Pixel buffer for canvas ImageData ---
    this.pixelData = new Uint8ClampedArray(this.N * 4);

    // --- Fire lifecycle counters ---
    this.fireTTL  = new Uint8Array(this.N);

    // Metrics
    this.settledCells    = 0;
    this.activeFluidNodes = 0;
  }

  // ===================== UTILITY =====================
  idx(x, y) { return y * this.W + x; }

  inBounds(x, y) {
    return x >= 0 && x < this.W && y >= 0 && y < this.H;
  }

  getCellSafe(x, y) {
    if (!this.inBounds(x, y)) return MAT.STONE; // treat out-of-bounds as stone
    return this.cells[this.idx(x, y)];
  }

  swap(i, j) {
    let t;
    t = this.cells[i]; this.cells[i] = this.cells[j]; this.cells[j] = t;
    t = this.velX[i];  this.velX[i]  = this.velX[j];  this.velX[j]  = t;
    t = this.velY[i];  this.velY[i]  = this.velY[j];  this.velY[j]  = t;
    t = this.heat[i];  this.heat[i]  = this.heat[j];  this.heat[j]  = t;
    t = this.fireTTL[i]; this.fireTTL[i] = this.fireTTL[j]; this.fireTTL[j] = t;
  }

  // ===================== SPAWN =====================
  spawnMaterial(cx, cy, radius, mat) {
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx*dx + dy*dy > r2) continue;
        const x = cx + dx, y = cy + dy;
        if (!this.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        if (mat === MAT.ERASER) {
          this.cells[i]    = MAT.EMPTY;
          this.velX[i]     = 0;
          this.velY[i]     = 0;
          this.fireTTL[i]  = 0;
          this.heat[i]     = 0;
        } else {
          if (this.cells[i] === MAT.EMPTY || this.cells[i] === MAT.GAS) {
            this.cells[i]    = mat;
            if (mat === MAT.FIRE) {
              this.fireTTL[i] = 80 + Math.floor(Math.random() * 60);
              this.heat[i]    = 220;
            } else if (mat === MAT.WATER) {
              this.velX[i] = (Math.random() - 0.5) * 0.4;
            }
          }
        }
      }
    }
  }

  // ===================== LOAD PRESET =====================
  loadMazePrest() {
    // Clear
    this.cells.fill(MAT.EMPTY);
    this.velX.fill(0); this.velY.fill(0);
    this.pressure.fill(0);
    this.fireTTL.fill(0); this.heat.fill(0);
    this.moved.fill(0);

    const { W, H } = this;
    // Bottom wall
    for (let x = 0; x < W; x++) this.cells[this.idx(x, H-1)] = MAT.STONE;
    // Outer walls
    for (let y = 0; y < H; y++) {
      this.cells[this.idx(0, y)]   = MAT.STONE;
      this.cells[this.idx(W-1, y)] = MAT.STONE;
    }

    // Horizontal shelves
    const shelves = [
      { y: Math.floor(H*0.25), x0: 10, x1: Math.floor(W*0.55), gap: null },
      { y: Math.floor(H*0.45), x0: Math.floor(W*0.35), x1: W-10, gap: null },
      { y: Math.floor(H*0.65), x0: 10, x1: Math.floor(W*0.6), gap: null },
    ];
    shelves.forEach(s => {
      for (let x = s.x0; x <= s.x1; x++) this.cells[this.idx(x, s.y)] = MAT.STONE;
    });

    // Vertical barriers
    const bars = [
      { x: Math.floor(W*0.3), y0: Math.floor(H*0.25), y1: Math.floor(H*0.45) },
      { x: Math.floor(W*0.65), y0: Math.floor(H*0.45), y1: Math.floor(H*0.65) },
    ];
    bars.forEach(b => {
      for (let y = b.y0; y <= b.y1; y++) this.cells[this.idx(b.x, y)] = MAT.STONE;
    });

    // Flood top section with water
    for (let y = 2; y < Math.floor(H*0.22); y++) {
      for (let x = 2; x < W-2; x++) {
        if (this.cells[this.idx(x,y)] === MAT.EMPTY) {
          this.cells[this.idx(x,y)] = MAT.WATER;
          this.velX[this.idx(x,y)] = (Math.random()-0.5)*0.2;
        }
      }
    }

    // Drop some sand
    for (let x = Math.floor(W*0.4); x < Math.floor(W*0.6); x++) {
      for (let y = Math.floor(H*0.28); y < Math.floor(H*0.42); y++) {
        if (this.cells[this.idx(x,y)] === MAT.EMPTY && Math.random() < 0.4) {
          this.cells[this.idx(x,y)] = MAT.SAND;
        }
      }
    }
  }

  // ===================== MAIN STEP =====================
  step(dt, gravityStrength, viscosity) {
    this.moved.fill(0);
    this._applyChemicalReactions();
    this._updateFire();
    this._stepGranular(gravityStrength);
    this._stepFluidAdvection(dt, gravityStrength);
    this._stepPressureSolve(dt, viscosity);
    this._computeMetrics();
  }

  // ===================== CHEMICAL REACTIONS =====================
  _applyChemicalReactions() {
    const { W, H, cells, fireTTL } = this;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = this.idx(x, y);
        const mat = cells[i];
        if (mat !== MAT.FIRE) continue;

        // Check 4-neighbors for reactions
        const neighbors = [
          this.inBounds(x,   y-1) ? this.idx(x,   y-1) : -1,
          this.inBounds(x,   y+1) ? this.idx(x,   y+1) : -1,
          this.inBounds(x-1, y)   ? this.idx(x-1, y)   : -1,
          this.inBounds(x+1, y)   ? this.idx(x+1, y)   : -1,
        ];

        for (const ni of neighbors) {
          if (ni < 0) continue;
          const nmat = cells[ni];

          if (nmat === MAT.WATER) {
            // Fire + Water => Steam
            cells[i]   = MAT.STEAM;
            cells[ni]  = MAT.STEAM;
            fireTTL[i] = 0;
            this.velY[i]  = -1.5;
            this.velY[ni] = -1.5;
            break;
          }
          if (nmat === MAT.OIL) {
            // Fire consumes oil => more fire
            cells[ni]   = MAT.FIRE;
            fireTTL[ni] = 120 + Math.floor(Math.random() * 60);
            this.heat[ni] = 240;
          }
          if (nmat === MAT.GAS && Math.random() < 0.06) {
            cells[ni]   = MAT.FIRE;
            fireTTL[ni] = 60 + Math.floor(Math.random() * 40);
            this.heat[ni] = 240;
          }
          if (nmat === MAT.SAND && Math.random() < 0.002) {
            // sand occasionally blackens near fire (no new material, just visual heat)
            this.heat[ni] = Math.min(255, this.heat[ni] + 20);
          }
        }
      }
    }
  }

  // ===================== FIRE UPDATE =====================
  _updateFire() {
    const { W, H, cells, fireTTL } = this;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = this.idx(x, y);
        if (cells[i] !== MAT.FIRE) continue;
        if (fireTTL[i] === 0) {
          cells[i] = MAT.EMPTY;
          continue;
        }
        fireTTL[i]--;
        // Fire rises
        if (y > 0) {
          const up = this.idx(x, y-1);
          if (cells[up] === MAT.EMPTY && Math.random() < 0.3) {
            cells[up] = MAT.FIRE;
            fireTTL[up] = Math.floor(fireTTL[i] * 0.6);
          }
        }
        // Spread horizontally slightly
        if (Math.random() < 0.05) {
          const dx = Math.random() < 0.5 ? -1 : 1;
          if (this.inBounds(x+dx, y)) {
            const si = this.idx(x+dx, y);
            if (cells[si] === MAT.EMPTY) {
              cells[si] = MAT.FIRE;
              fireTTL[si] = Math.floor(fireTTL[i] * 0.5);
            }
          }
        }
        this.velY[i] = -0.8;
        this.velX[i] *= 0.85;
      }
    }
  }

  // ===================== GRANULAR CELLULAR AUTOMATA =====================
  _stepGranular(gravityStrength) {
    const { W, H, cells, moved } = this;
    // Scan bottom-up for granular materials (sand, stone stays put)
    for (let y = H - 2; y >= 0; y--) {
      // Alternate scan direction each row to avoid bias
      const leftToRight = (y + Math.floor(performance.now()/100)) % 2 === 0;
      for (let xi = 0; xi < W; xi++) {
        const x = leftToRight ? xi : (W - 1 - xi);
        const i = this.idx(x, y);
        if (moved[i]) continue;

        const mat = cells[i];

        // --- SAND (granular solid) ---
        if (mat === MAT.SAND) {
          const below = y + 1;
          const downI = this.idx(x, below);

          if (cells[downI] === MAT.EMPTY || cells[downI] === MAT.WATER || cells[downI] === MAT.GAS || cells[downI] === MAT.STEAM) {
            this.swap(i, downI);
            moved[downI] = 1;
          } else {
            // Try diagonal slides
            const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
            let slid = false;
            for (const dx of dirs) {
              if (!this.inBounds(x+dx, below)) continue;
              const di = this.idx(x+dx, below);
              const sideMat = cells[this.inBounds(x+dx,y) ? this.idx(x+dx,y) : -1];
              if (cells[di] === MAT.EMPTY || cells[di] === MAT.WATER || cells[di] === MAT.GAS) {
                this.swap(i, di);
                moved[di] = 1;
                slid = true;
                break;
              }
            }
          }
        }

        // --- OIL (lower density than water — floats on top) ---
        if (mat === MAT.OIL) {
          const below = y + 1;
          if (below < H) {
            const downI = this.idx(x, below);
            const belowMat = cells[downI];

            if (belowMat === MAT.EMPTY || belowMat === MAT.GAS) {
              // Fall freely through empty/gas
              this.swap(i, downI);
              moved[downI] = 1;
            } else if (belowMat === MAT.WATER) {
              // *** OIL FLOATS: refuse to fall into water ***
              // Instead, spread horizontally on the water surface
              const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
              for (const dx of dirs) {
                if (!this.inBounds(x + dx, y)) continue;
                const si = this.idx(x + dx, y);
                const sMat = cells[si];
                if (sMat === MAT.EMPTY || sMat === MAT.GAS) {
                  this.swap(i, si);
                  moved[si] = 1;
                  break;
                }
                // Slide diagonally onto water surface at (x+dx, y)
                // only if diagonal-below is also water/blocked
              }
            } else {
              // Blocked by stone/sand: try diagonal-down
              const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
              let slid = false;
              for (const dx of dirs) {
                if (!this.inBounds(x + dx, below)) continue;
                const di = this.idx(x + dx, below);
                const dMat = cells[di];
                if (dMat === MAT.EMPTY || dMat === MAT.GAS) {
                  this.swap(i, di);
                  moved[di] = 1;
                  slid = true;
                  break;
                }
              }
              // Spread laterally if still blocked
              if (!slid) {
                const dirs2 = Math.random() < 0.5 ? [-1, 1] : [1, -1];
                for (const dx of dirs2) {
                  if (!this.inBounds(x + dx, y)) continue;
                  const si = this.idx(x + dx, y);
                  if (cells[si] === MAT.EMPTY || cells[si] === MAT.GAS) {
                    this.swap(i, si);
                    moved[si] = 1;
                    break;
                  }
                }
              }
            }
          }
        }

        // --- WATER density-displacement: water sinks through oil ---
        // Water (density 8) > Oil (density 6): water displaces oil upward
        if (mat === MAT.WATER && !moved[i]) {
          const below = y + 1;
          if (below < H) {
            const downI = this.idx(x, below);
            if (cells[downI] === MAT.OIL && !moved[downI]) {
              // Water sinks, oil rises — swap them
              this.swap(i, downI);
              moved[downI] = 1;
              moved[i] = 1;
            }
          }
        }

        // --- STEAM (rises, disperses) ---
        if (mat === MAT.STEAM) {
          const above = y - 1;
          if (above >= 0) {
            const upI = this.idx(x, above);
            if (cells[upI] === MAT.EMPTY || cells[upI] === MAT.GAS) {
              this.swap(i, upI);
              moved[upI] = 1;
            } else {
              const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
              for (const dx of dirs) {
                if (!this.inBounds(x+dx, y)) continue;
                const si = this.idx(x+dx, y);
                if (cells[si] === MAT.EMPTY) {
                  this.swap(i, si);
                  moved[si] = 1;
                  break;
                }
              }
            }
          } else {
            // At top boundary, steam dissipates
            if (Math.random() < 0.02) cells[i] = MAT.EMPTY;
          }
          // Steam cools over time
          if (this.heat[i] > 0) this.heat[i] = Math.max(0, this.heat[i] - 2);
        }

        // --- GAS (rises, spreads) ---
        if (mat === MAT.GAS) {
          const above = y - 1;
          if (above >= 0) {
            const upI = this.idx(x, above);
            if (cells[upI] === MAT.EMPTY) {
              this.swap(i, upI);
              moved[upI] = 1;
              continue;
            }
          }
          const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
          for (const dx of dirs) {
            if (!this.inBounds(x+dx, y)) continue;
            const si = this.idx(x+dx, y);
            if (cells[si] === MAT.EMPTY) {
              this.swap(i, si);
              moved[si] = 1;
              break;
            }
          }
          // Gas disperses at top
          if (y === 0 && Math.random() < 0.03) cells[i] = MAT.EMPTY;
        }
      }
    }
  }

  // ===================== EULERIAN FLUID ADVECTION =====================
  /**
   * Simplified Navier-Stokes for WATER:
   * 1) Apply gravity body force
   * 2) Advect velocity field (semi-Lagrangian)
   * 3) Diffuse (viscosity)
   * Then pressure solve in separate pass.
   */
  _stepFluidAdvection(dt, gravityStrength) {
    const { W, H, cells, velX, velY, velXNew, velYNew } = this;
    const g = gravityStrength * 4.0;

    // Reset new velocity buffers
    velXNew.fill(0);
    velYNew.fill(0);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = this.idx(x, y);
        const mat = cells[i];
        if (mat !== MAT.WATER) continue;

        // Apply gravity
        let vy = velY[i] + g * dt;
        let vx = velX[i];

        // Damping
        vx *= 0.97;
        vy = Math.min(vy * 0.97, 6.0);

        // Semi-Lagrangian backtrack
        const bx = x - vx * dt;
        const by = y - vy * dt;
        const ibx = Math.floor(bx), iby = Math.floor(by);

        // Bilinear sample velocity
        let svx = 0, svy = 0, total = 0;
        for (let dy2 = 0; dy2 <= 1; dy2++) {
          for (let dx2 = 0; dx2 <= 1; dx2++) {
            const sx = ibx + dx2, sy = iby + dy2;
            if (!this.inBounds(sx, sy)) continue;
            const si = this.idx(sx, sy);
            if (cells[si] === MAT.STONE) continue;
            const wx = 1 - Math.abs(bx - sx);
            const wy = 1 - Math.abs(by - sy);
            const w  = wx * wy;
            svx   += velX[si] * w;
            svy   += velY[si] * w;
            total += w;
          }
        }
        if (total > 0) { svx /= total; svy /= total; }
        else { svx = vx; svy = vy; }

        velXNew[i] = svx;
        velYNew[i] = svy + g * dt;

        // Move water cell via CA if velocity sufficient
        this._moveFluidCell(x, y, velXNew[i], velYNew[i]);
      }
    }

    // Copy back
    for (let i = 0; i < this.N; i++) {
      if (cells[i] === MAT.WATER) {
        velX[i] = velXNew[i];
        velY[i] = velYNew[i];
      }
    }
  }

  _moveFluidCell(x, y, vx, vy) {
    const { W, H, cells, moved } = this;
    const i = this.idx(x, y);
    if (moved[i]) return;

    const speed2 = vx*vx + vy*vy;
    if (speed2 < 0.02) {
      // Try spread laterally for slow water
      if (vy >= 0) {
        const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
        for (const dx of dirs) {
          if (!this.inBounds(x+dx, y)) continue;
          const si = this.idx(x+dx, y);
          if (cells[si] === MAT.EMPTY) {
            this.swap(i, si);
            moved[si] = 1;
            return;
          }
        }
      }
      return;
    }

    // Direction of motion
    const tx = x + Math.round(Math.sign(vx));
    const ty = y + Math.round(Math.sign(vy));

    if (this.inBounds(tx, ty)) {
      const ti = this.idx(tx, ty);
      // Water displaces oil (water is denser) and empty/gas cells
      if (cells[ti] === MAT.EMPTY || cells[ti] === MAT.GAS ||
          cells[ti] === MAT.STEAM || cells[ti] === MAT.OIL) {
        this.swap(i, ti);
        moved[ti] = 1;
        return;
      }
    }

    // Blocked: try directly below (water sinks through oil too)
    if (this.inBounds(x, y+1)) {
      const di = this.idx(x, y+1);
      if (cells[di] === MAT.EMPTY || cells[di] === MAT.GAS || cells[di] === MAT.OIL) {
        this.swap(i, di);
        moved[di] = 1;
        return;
      }
    }

    // Blocked below: try lateral
    const dirs = Math.random() < 0.5 ? [-1, 1] : [1, -1];
    for (const dx of dirs) {
      if (!this.inBounds(x+dx, y)) continue;
      const si = this.idx(x+dx, y);
      if (cells[si] === MAT.EMPTY) {
        this.swap(i, si);
        moved[si] = 1;
        return;
      }
    }
  }

  // ===================== PRESSURE SOLVE (GAUSS-SEIDEL) =====================
  /**
   * Enforce mass conservation: ∇·u = 0
   * Iterative Gauss-Seidel relaxation on pressure Poisson equation.
   * This creates realistic pressure-driven lateral flow and obstacle bypass.
   */
  _stepPressureSolve(dt, viscosity) {
    const { W, H, cells, velX, velY, pressure, divBuf } = this;
    const iterations = 6;
    const overRelax  = 1.7; // SOR factor

    // Compute divergence
    for (let y = 1; y < H-1; y++) {
      for (let x = 1; x < W-1; x++) {
        const i = this.idx(x, y);
        if (cells[i] !== MAT.WATER) { divBuf[i] = 0; continue; }

        const sx = cells[this.idx(x+1,y)] === MAT.STONE ? 0 : 1;
        const wx = cells[this.idx(x-1,y)] === MAT.STONE ? 0 : 1;
        const sy = cells[this.idx(x,y+1)] === MAT.STONE ? 0 : 1;
        const ny = cells[this.idx(x,y-1)] === MAT.STONE ? 0 : 1;

        const div = (
          (sx ? velX[this.idx(x+1,y)] : 0) - (wx ? velX[this.idx(x-1,y)] : 0) +
          (sy ? velY[this.idx(x,y+1)] : 0) - (ny ? velY[this.idx(x,y-1)] : 0)
        ) * 0.5;
        divBuf[i] = div;
      }
    }

    // Gauss-Seidel iterations
    pressure.fill(0);
    for (let iter = 0; iter < iterations; iter++) {
      for (let y = 1; y < H-1; y++) {
        for (let x = 1; x < W-1; x++) {
          const i = this.idx(x, y);
          if (cells[i] !== MAT.WATER) continue;

          const px = pressure[this.idx(x+1,y)];
          const mx = pressure[this.idx(x-1,y)];
          const py = pressure[this.idx(x,y+1)];
          const my = pressure[this.idx(x,y-1)];

          const sx = cells[this.idx(x+1,y)] === MAT.STONE ? 0 : 1;
          const wx = cells[this.idx(x-1,y)] === MAT.STONE ? 0 : 1;
          const sy = cells[this.idx(x,y+1)] === MAT.STONE ? 0 : 1;
          const ny = cells[this.idx(x,y-1)] === MAT.STONE ? 0 : 1;
          const numNeighbors = sx + wx + sy + ny;
          if (numNeighbors === 0) continue;

          const newP = (sx*px + wx*mx + sy*py + ny*my - divBuf[i]) / numNeighbors;
          pressure[i] += overRelax * (newP - pressure[i]);
        }
      }
    }

    // Apply pressure gradient to velocity
    for (let y = 1; y < H-1; y++) {
      for (let x = 1; x < W-1; x++) {
        const i = this.idx(x, y);
        if (cells[i] !== MAT.WATER) continue;

        const dpx = (pressure[this.idx(x+1,y)] - pressure[this.idx(x-1,y)]) * 0.5;
        const dpy = (pressure[this.idx(x,y+1)] - pressure[this.idx(x,y-1)]) * 0.5;

        velX[i] -= dpx;
        velY[i] -= dpy;

        // Viscosity diffusion
        if (viscosity > 0) {
          const vxAvg = (
            velX[this.idx(x+1,y)] + velX[this.idx(x-1,y)] +
            velX[this.idx(x,y+1)] + velX[this.idx(x,y-1)]
          ) * 0.25;
          const vyAvg = (
            velY[this.idx(x+1,y)] + velY[this.idx(x-1,y)] +
            velY[this.idx(x,y+1)] + velY[this.idx(x,y-1)]
          ) * 0.25;
          velX[i] += viscosity * 20 * (vxAvg - velX[i]);
          velY[i] += viscosity * 20 * (vyAvg - velY[i]);
        }

        // Boundary conditions: zero velocity at stone
        if (cells[this.idx(x+1,y)] === MAT.STONE) velX[i] = Math.min(0, velX[i]);
        if (cells[this.idx(x-1,y)] === MAT.STONE) velX[i] = Math.max(0, velX[i]);
        if (cells[this.idx(x,y+1)] === MAT.STONE) velY[i] = Math.min(0, velY[i]);
        if (cells[this.idx(x,y-1)] === MAT.STONE) velY[i] = Math.max(0, velY[i]);
      }
    }
  }

  // ===================== METRICS =====================
  _computeMetrics() {
    const { N, cells, velX, velY } = this;
    let settled = 0, fluidActive = 0;
    for (let i = 0; i < N; i++) {
      const m = cells[i];
      if (m === MAT.SAND || m === MAT.STONE) settled++;
      if (m === MAT.WATER || m === MAT.OIL) {
        if (velX[i]*velX[i] + velY[i]*velY[i] > 0.01) fluidActive++;
      }
    }
    this.settledCells     = settled;
    this.activeFluidNodes = fluidActive;
  }

  // ===================== RENDER =====================
  /**
   * Writes RGBA values to pixelData for use with ImageData.
   * Each cell is exactly 1 pixel (canvas is scaled via CSS).
   */
  render(showDiagnostics) {
    const { W, H, cells, pixelData, velX, velY, fireTTL, heat } = this;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i  = this.idx(x, y);
        const pi = i * 4;
        const mat = cells[i];
        const base = MATERIAL_COLORS[mat] || MATERIAL_COLORS[MAT.EMPTY];
        let r = base[0], g = base[1], b = base[2];

        // Fire flicker
        if (mat === MAT.FIRE) {
          const fl = Math.random();
          r = Math.min(255, 200 + fl * 55);
          g = Math.floor(20 + fl * 100 * (fireTTL[i] / 160));
          b = 0;
        }
        // Steam opacity
        if (mat === MAT.STEAM) {
          const opacity = Math.min(1.0, heat[i] / 200 + 0.3);
          r = Math.floor(r * opacity + 6  * (1-opacity));
          g = Math.floor(g * opacity + 12 * (1-opacity));
          b = Math.floor(b * opacity + 20 * (1-opacity));
        }
        // Water – tint by velocity
        if (mat === MAT.WATER) {
          const speed = Math.min(1, Math.sqrt(velX[i]*velX[i] + velY[i]*velY[i]) / 3);
          r = Math.floor(r + speed * 60);
          b = Math.min(255, b + speed * 30);
          g = Math.floor(g + speed * 20);
        }
        // Sand – heat tint
        if (mat === MAT.SAND && heat[i] > 50) {
          r = Math.min(255, r + 40);
          g = Math.max(0, g - 30);
        }

        pixelData[pi]   = r;
        pixelData[pi+1] = g;
        pixelData[pi+2] = b;
        pixelData[pi+3] = 255;
      }
    }
  }

  // ===================== DIAGNOSTICS OVERLAY =====================
  /**
   * Returns arrow vectors for fluid velocity overlay.
   * Sampled on a coarse grid for performance.
   */
  getVelocityArrows(step = 6) {
    const { W, H, cells, velX, velY } = this;
    const arrows = [];
    for (let y = step; y < H - step; y += step) {
      for (let x = step; x < W - step; x += step) {
        const i = this.idx(x, y);
        if (cells[i] !== MAT.WATER) continue;
        const vx = velX[i], vy = velY[i];
        const speed2 = vx*vx + vy*vy;
        if (speed2 < 0.005) continue;
        arrows.push({ x, y, vx, vy });
      }
    }
    return arrows;
  }

  // ===================== EXPORT =====================
  exportJSON() {
    const arr = [];
    for (let i = 0; i < this.N; i++) {
      if (this.cells[i] !== MAT.EMPTY) {
        arr.push({ i, m: this.cells[i] });
      }
    }
    return JSON.stringify({ W: this.W, H: this.H, cells: arr });
  }
}
