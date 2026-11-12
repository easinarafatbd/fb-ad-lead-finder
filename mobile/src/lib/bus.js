// A tiny message box between screens: "fly the map to this place" from Explore or Profile, read by the map
// when it comes back into view.
let pending = null;
const listeners = new Set();
export function flyTo(target) {
  pending = target; // { lng, lat, zoom, name? }
  listeners.forEach((f) => f(target));
}
export function takeFly() {
  const t = pending;
  pending = null;
  return t;
}
export function onFly(f) {
  listeners.add(f);
  return () => listeners.delete(f);
}
