// Direction towards the sun: south-west, 23 degrees above the horizon.
export const SUN = (() => { const a = (235 * Math.PI) / 180, e = (23 * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)] })()
