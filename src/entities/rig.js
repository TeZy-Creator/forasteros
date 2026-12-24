// Character rigs: geometry, materials and facial/clothing detail live in rigModel.js;
// the shared pose system, hit flash and weapon anchoring live in rigPose.js.
export { createRig } from './rigModel.js';
export {
  flashRig, updateRigEffects, weaponWorldPoints, guardPose, attackPose,
  applyPose, updateRigPose, applyDeathPose,
} from './rigPose.js';
