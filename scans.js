import * as T from "three";

// Adapted Artec full body scan and Lee Perry-Smith head. See README for
// credits and fitting details. Decode once and share across the rider pool.
const data = new DataView(await (await fetch("/rider-scan.bin")).arrayBuffer());
let offset = 0;
const linear = Float32Array.from(
  { length: 256 },
  (_, i) => new T.Color().setScalar(i / 255).convertSRGBToLinear().r,
);
function read() {
  const count = data.getUint32(offset, true),
    faces = data.getUint32(offset + 4, true);
  offset += 8;
  const xyz = new Float32Array(count * 3),
    colors = new Float32Array(count * 3);
  const indices = new Uint16Array(faces * 3);
  for (let i = 0; i < xyz.length; i++, offset += 2)
    xyz[i] = data.getInt16(offset, true) * 0.0001;
  for (let i = 0; i < colors.length; i++)
    colors[i] = linear[data.getUint8(offset++)];
  for (let i = 0; i < indices.length; i++, offset += 2)
    indices[i] = data.getUint16(offset, true);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(xyz, 3));
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}
export const faces = [read(), read()],
  trunk = read(),
  legs = [
    { shin: read(), thigh: read() },
    { shin: read(), thigh: read() },
  ];
