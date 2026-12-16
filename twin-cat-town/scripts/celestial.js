import { MathUtils, Vector3 } from './engine.js';

// One repeating equinox at 60° N, in local solar time. The harbour looks
// west (-Z). East (+Z) × north (+X) = up (+Y) in the town's world.
const rad = Math.PI / 180;
const latitude = 60 * rad;
export const pole = new Vector3(Math.cos(latitude), Math.sin(latitude), 0);
const transit = new Vector3(-pole.y, pole.x, 0); // Due south at noon.
const west = new Vector3(0, 0, -1);

export const cycleSeconds = 180;
const startMinute = 15 * 60 + 52;

export function dialMinutes(time) {
  const minutes = startMinute + time * 1440 / cycleSeconds;
  return minutes - 1440 * Math.floor(minutes / 1440);
}

export function townMinutes(time) {
  return Math.floor(dialMinutes(time));
}

// Equatorial to horizontal coordinates at zero declination. Earth's
// eastward spin carries the apparent sky west at 15° per solar hour.
// https://aa.usno.navy.mil/faq/alt_az
// Hold the full Moon opposite the Sun throughout this single-day loop.
export function daylightAt(time) {
  const hourAngle = (dialMinutes(time) / 720 - 1) * Math.PI;
  const meridian = Math.abs(hourAngle) === Math.PI / 2 ? 0 : Math.cos(hourAngle);
  const sun = transit.clone().multiplyScalar(meridian).addScaledVector(west, Math.sin(hourAngle));
  const moon = sun.clone().negate();
  const altitude = Math.asin(sun.y) / rad;
  const smooth = MathUtils.smoothstep;

  // Only scattered light before sunrise. The discs themselves are
  // occluded by the skyline, independently of exposure and lamp power.
  const twilight = .025 * smooth(altitude, -18, -6) + .16 * smooth(altitude, -6, 3);
  return {
    sun, moon, altitude, west: -sun.z,
    direct: sun.y >= 0 ? sun : moon,
    day: smooth(altitude, 7, 27),
    night: (1 - twilight) * (1 - smooth(altitude, 0, 10)),
    lamps: 1 - smooth(altitude, 1, 17),
    sunlight: smooth(altitude, 0, 7.5),
    moonlight: smooth(-altitude, 0, 9),
  };
}
