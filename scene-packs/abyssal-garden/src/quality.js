// Quality level chosen before world build (no localStorage in sandboxed iframe).
const params = new URLSearchParams(location.search);
export const mob = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
const mem = navigator.deviceMemory;

let lv = mob ? (mem > 7 ? 1 : 2) : (mem && mem <= 4 ? 2 : 0);
if (params.has('lv')) {
  const parsed = Number(params.get('lv')) | 0;
  lv = Math.max(0, Math.min(2, parsed));
}

export const LV = lv;
export const THIN = 1 << LV;
export const SHADOW = LV ? 2048 : 4096;
export const AA = LV > 1 ? 1 : 4;
export const WATER = LV > 1 ? 256 : 512;
export const RAYN = LV > 1 ? 12 : 34;
export const PARAMS = params;
