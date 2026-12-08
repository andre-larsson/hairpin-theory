// Where the driver looks: to the sides and behind with two keys or the gamepad's right stick, which hold the look for
// as long as they are held, and anywhere with the mouse, dragged over the picture; the mouse's wheel moves the chase
// camera nearer or further off. Nothing here touches the browser, so the tests run it; pointer.ts listens to the
// mouse and hands in what it did.

/** Where the driver looks, from straight ahead: `yaw` to the right, `pitch` up, rad; `zoom`, by which the chase camera
 *  stands further off. As the camera's Look (render/camera.ts). */
export interface Looking { yaw: number; pitch: number; zoom: number }

/** A drag across the picture's width turns the look this far, rad, and one down its height tilts it this far. */
const TURN = 4.2, TILT = 2.2;
/** How far the look tilts: down, where the chase camera rises over the car, and up. */
export const TILT_RANGE: readonly [down: number, up: number] = [-1.1, 0.5];
/** How near and how far the wheel takes the chase camera, as a share of where it stands. */
export const ZOOM_RANGE: readonly [near: number, far: number] = [0.6, 2.6];

/** The look for what is held: the keys first (left, right, both for behind), then the stick, then what the mouse left. */
export function lookOf(left: boolean, right: boolean, stick: number | null, drag: Looking): Looking {
  if (left || right) return { yaw: left && right ? Math.PI : left ? -Math.PI / 2 : Math.PI / 2, pitch: 0, zoom: drag.zoom };
  if (stick !== null) return { yaw: stick, pitch: 0, zoom: drag.zoom };
  return drag;
}

/** The look after the pointer has moved by (dx, dy) of the picture's width and height: to the right turns right, up
 *  looks up. The turn is kept within one turn of zero. */
export function dragged(from: Looking, dx: number, dy: number): Looking {
  let yaw = (from.yaw + dx * TURN) % (2 * Math.PI);
  if (yaw > Math.PI) yaw -= 2 * Math.PI; else if (yaw < -Math.PI) yaw += 2 * Math.PI;
  return { yaw, pitch: Math.max(TILT_RANGE[0], Math.min(TILT_RANGE[1], from.pitch - dy * TILT)), zoom: from.zoom };
}
/** The look after the wheel has turned by `notches` (down is further off). */
export const zoomed = (from: Looking, notches: number): Looking => ({ ...from, zoom: Math.max(ZOOM_RANGE[0], Math.min(ZOOM_RANGE[1], from.zoom * 1.1 ** notches)) });
