export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function latLonToVec3(lat: number, lon: number, r: number): Vec3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return {
    x: -r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.cos(phi),
    z: r * Math.sin(phi) * Math.sin(theta),
  };
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function clusterColor(rank: number): Rgb {
  const t = Math.min(1, Math.max(0, (rank - 1) / 4));
  return { r: Math.round(30 + 225 * t), g: Math.round(200 - 160 * t), b: 30 };
}

export interface DensePin {
  id: string;
  lat: number;
  lon: number;
}

export interface MergedPin {
  lat: number;
  lon: number;
  ids: string[];
}

export function mergeDense(pins: DensePin[], deg: number): MergedPin[] {
  const out: MergedPin[] = [];
  for (const p of pins) {
    const hit = out.find((o) => Math.abs(o.lat - p.lat) <= deg && Math.abs(o.lon - p.lon) <= deg);
    if (hit) {
      hit.ids.push(p.id);
    } else {
      out.push({ lat: p.lat, lon: p.lon, ids: [p.id] });
    }
  }
  return out;
}