// Single source of truth for the plaza layout. Shared by every world builder,
// the game cameras and the spawn logic so the playable area stays in sync.
export const ARENA_R = 34.0;      // playable cobblestone circle
export const PALISADE_R = 39.6;   // wooden wall ring
export const HOUSE_R = 45.6;      // house ring (fronts face the plaza)
export const CHURCH_Z = -46.4;    // church origin, north of the plaza
export const GATE_Z = 37.9;       // south gate origin
export const GATE_SCALE = 1.22;
export const GATE_GAP = 0.15;     // half-angle of the palisade opening at south
