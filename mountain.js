import * as T from "three";
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  mix = (a, b, t) => a + (b - a) * t;
export const V = (...a) => new T.Vector3(...a);
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(69, 1, 0.055, 48000);
const renderer = new T.WebGLRenderer({
  antialias: true,
  logarithmicDepthBuffer: true,
  powerPreference: "high-performance",
});
renderer.domElement.id = "world";
document.body.prepend(renderer.domElement);
scene.add(camera);
export let mobile = matchMedia("(pointer:coarse)").matches || innerWidth < 730;
export function compact(value) {
  mobile = value;
  document.body.classList.toggle("compact", mobile);
  resize();
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.05 : 1.6));
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
compact(mobile);
export function canvas(w, h = w) {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
}
let loader = new T.TextureLoader();
const bin = async (n) =>
  new Uint16Array(await (await fetch("/" + n + ".bin")).arrayBuffer());
const [near, far, winter, summer, trails] = await Promise.all([
  bin("snow"),
  bin("range"),
  ...["winter.webp", "satellite.webp", "trails.png"].map((n) =>
    loader.loadAsync("/" + n),
  ),
]);
export const imagery = [
  winter.image,
  summer.image,
  (await loader.loadAsync("/spring.webp")).image,
];
function pixels(tex) {
  let w = tex.image.width,
    c = canvas(w);
  c.drawImage(tex.image, 0, 0);
  return c.getImageData(0, 0, w, w).data;
}
// NRCan 2016 Squamish, local 1 m bare-earth residuals relative to Mapzen.
const patches = await Promise.all(
  [
    ["star", -50, -3260],
    ["creek", -3260, -770],
    ["village", -848, -3490],
    ["west", -3450, -1100],
  ].map(async ([key, x, z]) => {
    const tex = await loader.loadAsync("/" + key + "-lidar.png"),
      p = pixels(tex),
      n = tex.image.width;
    const heights = new Int16Array(n * n),
      canopy = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) {
      heights[i] = p[i * 4] * 256 + p[i * 4 + 1] - 32768;
      canopy[i] = p[i * 4 + 2];
    }
    tex.dispose();
    return { x, z, n, heights, canopy, scale: key === "west" ? 0.1 : 0.01 };
  }),
);
function lidar(x, z, layer) {
  if (x < -1550) {
    const edge = Math.max(Math.abs(x + 3260), Math.abs(z + 770));
    if (edge < 432) return readPatch(patches[1], x, z, layer);
    const west = readPatch(patches[3], x, z, layer);
    if (edge >= 516) return west;
    return mix(
      readPatch(patches[1], x, z, layer),
      west,
      clamp((edge - 432) / 84),
    );
  }
  if (x > -228) return readPatch(patches[0], x, z, layer);
  const village = readPatch(patches[2], x, z, layer);
  if (x < -600) return village;
  const blend = clamp((x + 600) / 340);
  return mix(village, readPatch(patches[0], x, z, layer), blend);
}
function readPatch(t, x, z, layer) {
  let u = x - t.x + (t.n - 1) * 0.5,
    v = z - t.z + (t.n - 1) * 0.5;
  if (u < 0 || u >= t.n - 1 || v < 0 || v >= t.n - 1) return 0;
  let i = Math.floor(v) * t.n + Math.floor(u),
    a = t[layer];
  return (
    mix(
      mix(a[i], a[i + 1], u % 1),
      mix(a[i + t.n], a[i + t.n + 1], u % 1),
      v % 1,
    ) * (layer === "canopy" ? 0.2 : t.scale)
  );
}
export const canopyAt = (x, z) => lidar(x, z, "canopy");
const [relief, access, tracks] = await Promise.all(
  ["relief.webp", "access.png", "tracks.png"].map((n) =>
    loader.loadAsync("/" + n),
  ),
);
tracks.wrapS = tracks.wrapT = T.RepeatWrapping;
tracks.anisotropy = 8;
const pavement = pixels(access);
export function onRoad(x, z) {
  const u = Math.round(512 + (x - 150) * 3),
    v = Math.round(512 + (z + 3250) * 3);
  return (
    u >= 0 &&
    u < 1024 &&
    v >= 0 &&
    v < 1024 &&
    pavement[4 * (v * 1024 + u)] > 96
  );
}
const cover = pixels(relief),
  dist = pixels(trails);
export function gap(x, z) {
  return (
    dist[(Math.round(2000 + z / 4) * 4001 + Math.round(2000 + x / 4)) * 4] ??
    255
  );
}
export function density(x, z) {
  return clamp(
    cover[
      (Math.round(800 + z / 10) * 1601 + Math.round(800 + x / 10)) * 4 + 2
    ] / 255,
  );
}
function sample(a, n, x, z, s) {
  x = clamp(x / s + (n - 1) / 2, 0, n - 1.001);
  z = clamp(z / s + (n - 1) / 2, 0, n - 1.001);
  let i = Math.floor(x) + n * Math.floor(z),
    u = x % 1;
  return (
    mix(mix(a[i], a[i + 1], u), mix(a[i + n], a[i + n + 1], u), z % 1) * 0.1
  );
}
// Form a skiable bench across steep traverses. Sample directly under
// the projected centre so longitudinal pitch and rollers are preserved.
export function H(x, z) {
  return routeHeight(x, z, route);
}
export function routeHeight(x, z, route) {
  const ground = bareEarth(x, z);
  const saddle = route?.style?.type === "saddle";
  if (saddle) {
    // Limit the cut to the approach and lip. The raw DEM carries the high
    // west shoulder across the piste and misses the east snow bank.
    const [x0, z0] = route.p[0];
    if (Math.abs(x - x0) > 44 || z > z0 + 16 || z < z0 - 155) return ground;
  } else if (
    route?.style?.type !== "traverse" &&
    route?.shape !== "bench" &&
    route?.shape !== "narrow"
  )
    return ground;
  const point = route.surface(x, z, true);
  if (!point) return ground;
  const [side, d, width, vx, vz] = point;
  if (saddle) {
    const weight = clamp((d + 8) / 16) * clamp((135 - d) / 70);
    const edge = Math.abs(side) - width;
    const cut = clamp((3 - edge) / 5) * clamp((14 - Math.abs(side)) / 2);
    const centre = bareEarth(x + side * vz, z - side * vx);
    const bank =
      Math.exp(-(((edge - 3) / 2.6) ** 2)) * clamp((14 - Math.abs(side)) / 3);
    return (
      ground +
      weight *
        (0.77 * (centre - ground) * cut * cut * (3 - 2 * cut) +
          bank * (side > 0 ? 1.9 : 0.6))
    );
  }
  if (route.home) {
    // Limit the cut where both arms of the switchback share a bank.
    const half = Math.min(width, 7.7),
      edge = Math.abs(side) - half;
    const w =
      clamp((3 - edge) / 3.6) *
      clamp(Math.min(d, route.len - d) / 10) *
      clamp((Math.abs(d - route.turn) + 3) / 14);
    const centre = bareEarth(x + side * vz, z - side * vx);
    const berm =
      clamp((d - 105) / 40) *
      clamp((route.turn - 10 - d) / 35) *
      Math.exp(-(((edge - 1.1) / 1.05) ** 2)) *
      (side > 0 ? 0.52 : 0.21);
    return (
      ground + clamp(centre - ground, -4, 4) * 0.94 * w * w * (3 - 2 * w) + berm
    );
  }
  const blend =
    clamp((width * 1.55 - Math.abs(side)) / (width * 0.85)) *
    clamp(Math.min(d, route.len - d) / 12);
  const centre = bareEarth(x + side * vz, z - side * vx);
  return (
    ground +
    clamp(centre - ground, -4, 4) * 0.89 * blend * blend * (3 - 2 * blend)
  );
}
export function bareEarth(x, z) {
  let r = Math.max(Math.abs(x), Math.abs(z));
  if (r > 8000) return sample(far, 1001, x, z, 60);
  let y = sample(near, 1601, x, z, 10) + lidar(x, z, "heights");
  return r < 7350 ? y : mix(y, sample(far, 1001, x, z, 60), (r - 7350) / 650);
}
const [powder, tracked, drifts] = await Promise.all(
  ["snow_02", "snow_01", "snow_field_aerial"].map(async (name) => {
    let m = await loader.loadAsync("/" + name + ".webp");
    m.wrapS = m.wrapT = T.RepeatWrapping;
    m.anisotropy = 4;
    return m;
  }),
);
const noise = canvas(512),
  img = noise.createImageData(512, 512);
for (let i = 0; i < img.data.length; i += 4) {
  let v = Math.random() * 255;
  img.data.set([v, v, v, 255], i);
}
noise.putImageData(img, 0, 0);
const grain = new T.CanvasTexture(noise.canvas);
grain.wrapS = grain.wrapT = T.RepeatWrapping;
const shadow = canvas(1024),
  shade = new T.CanvasTexture(shadow.canvas);
// Local height field refreshed when the forest tile moves. Heights use
// two colour channels so texture filtering preserves sub-metre slopes.
export const roofs = [];
const atlas = canvas(256);
const obstacleMap = new T.CanvasTexture(atlas.canvas);
obstacleMap.generateMipmaps = false;
obstacleMap.minFilter = T.LinearFilter;
function encodeHeights(x, z) {
  const map = atlas.createImageData(256, 256);
  for (let row = 0; row < 256; row++)
    for (let col = 0; col < 256; col++) {
      const pos = (row * 256 + col) * 4;
      const height = Math.round(H(x + col - 127.5, z + 127.5 - row) * 16);
      map.data[pos] = height >> 8;
      map.data[pos + 1] = height & 255;
      map.data[pos + 3] = 255;
    }
  atlas.putImageData(map, 0, 0);
  for (const [cx, cz, y, polygon] of roofs) {
    if (Math.abs(cx - x) > 210 || Math.abs(cz - z) > 210) continue;
    const height = Math.round(y * 16);
    atlas.fillStyle = "rgb(" + (height >> 8) + "," + (height & 255) + ",0)";
    atlas.beginPath();
    for (const [u, v] of polygon) atlas.lineTo(128 + u - x, 128 + z - v);
    atlas.closePath();
    atlas.fill();
  }
  obstacleMap.needsUpdate = true;
}

export const cliff = await loader.loadAsync("/cliff.jpg");
cliff.wrapS = cliff.wrapT = T.RepeatWrapping;
cliff.colorSpace = T.SRGBColorSpace;
cliff.anisotropy = 4;
// Shade the 60 m regional DEM once. The distant mesh has 200 m triangles,
// so deriving its lighting from triangle normals alone erases narrow gullies.
function ridgeMap() {
  const n = 1001,
    rgba = new Uint8Array(n * n * 4);
  // Offsets towards the directional light, in cells. Heights are decimetres.
  const rays = [1, 2, 3, 5, 8, 12, 18, 26].map((x) => [
    Math.round((x * 0.67) / 0.82) * n - x,
    (600 * x * 0.67) / 0.82,
  ]);
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const i = z * n + x,
        j = 4 * i,
        h = far[i];
      const left = far[i - (x > 0 ? 1 : 0)],
        right = far[i + (x < n - 1 ? 1 : 0)];
      const back = far[i - (z > 0 ? n : 0)],
        front = far[i + (z < n - 1 ? n : 0)];
      const dx = (right - left) / 1200,
        dz = (front - back) / 1200;
      const up = 1 / Math.sqrt(1 + dx * dx + dz * dz);
      let shade = 0;
      if (x >= 26 && z < n - 22)
        for (let k = 0; k < rays.length; k++) {
          const ray = rays[k];
          shade = Math.max(
            shade,
            (far[i + ray[0]] - h - ray[1]) / (110 + ray[1] * 0.08),
          );
        }
      rgba[j] = 255 * clamp(((0.67 + 0.82 * dx - 0.67 * dz) * up) / 1.254);
      rgba[j + 1] =
        255 * clamp(0.5 + (4 * h - left - right - back - front) / 950);
      rgba[j + 2] = 255 * clamp((1 - up) * 3);
      rgba[j + 3] = 255 * clamp(shade);
    }
  const tex = new T.DataTexture(rgba, n, n);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
export const uniforms = {
  approachEnd: { value: 0 },
  ridges: { value: ridgeMap() },
  bedrock: { value: cliff },
  obstacles: { value: obstacleMap },
  useRays: { value: 1 },
  wake: { value: null },
  wakeOrigin: { value: new T.Vector2(1e6, 1e6) },
  pose: { value: new T.Vector4() },
  frozen: { value: 0 },
  naturalCover: { value: 1 },
  snowType: { value: 0 },
  textureRelief: { value: 0 },
  powder: { value: powder },
  tracked: { value: tracked },
  drifts: { value: drifts },
  skier: { value: new T.Vector2(-9999, -9999) },
  relief: { value: relief },
  access: { value: access },
  tracks: { value: tracks },
  grain: { value: grain },
  winter: { value: winter },
  trails: { value: trails },
  shade: { value: shade },
  origin: { value: new T.Vector2() },
  storm: { value: 0 },
  warm: { value: 0 },
  clock: { value: 0 },
};
export function shadows(x, z, trees) {
  if (!mobile) encodeHeights(x, z);
  let c = shadow;
  c.fillStyle = "white";
  c.fillRect(0, 0, 1024, 1024);
  uniforms.origin.value.set(x, z);
  c.save();
  c.translate(512, 512);
  c.scale(4, -4);
  for (let [a, b, h] of trees) {
    if (Math.abs(a - x) > 155 || Math.abs(b - z) > 155) continue;
    c.save();
    c.translate(a - x, b - z);
    // Project a crown opposite the sun, shortening it on rising ground.
    const grade = (H(a + 6.1, b - 5) - H(a - 6.1, b + 5)) * 0.1;
    const length = clamp(1.58 / Math.max(0.24, 1 + grade), 0.68, 3.4);
    c.rotate(-2.257);
    c.scale(h, h);
    c.fillStyle = "#121212ed";
    c.beginPath();
    c.ellipse(0, 0, 0.165, 0.115, 0, 0, 7);
    c.fill();
    c.fillRect(-0.014, 0, 0.028, length * 0.92);
    // Leave openings between boughs for shafts of light on the snow.
    c.beginPath();
    for (let side of [-1, 1]) {
      for (let j = 0; j < 36; j++) {
        const i = side < 0 ? j : 35 - j,
          t = i / 36;
        const reach =
          (0.035 + 0.17 * (1 - t) ** 0.72) *
          (0.84 + 0.15 * Math.sin(i * 14 + a + b * 3));
        const lift = Math.sin(i * 4.2 + b + side) * 0.018;
        c.moveTo(0, (t - 0.021) * length);
        c.lineTo(side * reach * 0.65, (t - 0.026 + lift) * length);
        c.lineTo(side * reach, (t - 0.04 + lift) * length);
        c.lineTo(side * reach * 0.47, (t + 0.003 + lift) * length);
        c.lineTo(0, (t + 0.032) * length);
        c.closePath();
      }
    }
    c.fill();
    c.restore();
  }
  c.restore();
  shade.needsUpdate = true;
}
const header = `
#include <logdepthbuf_pars_fragment>
varying vec3 piste;
uniform float snowType,textureRelief,naturalCover,frozen,approachEnd;
uniform sampler2D powder,tracked,drifts;
uniform sampler2D bedrock,ridges;
uniform sampler2D relief,access,tracks,grain,winter,trails,shade;
uniform vec2 origin,skier,wakeOrigin;
uniform vec4 pose;
uniform sampler2D wake,obstacles;uniform float useRays;
float limb(vec2 p,vec2 a,vec2 b,float w){
  vec2 v=b-a;
  float d=length(p-a-v*clamp(dot(p-a,v)/max(.00001,dot(v,v)),0.,1.));
  return 1.-smoothstep(w*.65,w+.055,d);
}
uniform float storm,warm,clock;
varying vec3 wp;
float n(vec2 p){return texture2D(grain,p/512.).r;}
float fb(vec2 p){return .52*n(p)+.26*n(p*2.1)+.14*n(p*4.3)+.08*n(p*8.7);}
vec3 sun=normalize(vec3(-.82,.67,.67));
vec3 horizon=vec3(.79,.884,.97);
`;
function material(body) {
  return new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 wp;
attribute vec3 surface; varying vec3 piste;
uniform sampler2D wake;
uniform vec2 wakeOrigin;
uniform float snowType;
void main(){piste=surface;wp=(modelMatrix*vec4(position,1.)).xyz;
 vec2 w=(wp.xz-wakeOrigin)/24.;
 if(max(abs(w.x),abs(w.y))<.49){
  vec2 groove=texture2D(wake,w+.5).rg;
  wp.y+=(groove.g*.045-groove.r*.079)*(.17+snowType)*(1.-smoothstep(.4,.49,max(abs(w.x),abs(w.y))));
 }
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
#include <logdepthbuf_vertex>
}`,
    fragmentShader:
      header +
      "\nvoid main(){\n#include <logdepthbuf_fragment>\n" +
      body +
      "\n}",
  });
}
const sky = new T.Mesh(
  new T.SphereGeometry(37000, 48, 24),
  material(`
 vec3 d=normalize(wp-cameraPosition);
 float y=max(d.y,0.),s=max(dot(d,sun),0.);
 vec3 col=mix(horizon,vec3(.04,.208,.48),pow(smoothstep(.0,.88,y),.52));
 vec2 q=d.xz/(y+.065)*2.6+vec2(clock*.003,0.);
 float cloud=fb(q*.65+fb(q*1.7)*1.45)*.69+fb(q*4.1)*.23+fb(q*12.)*.08;
 float sheets=smoothstep(.41,.68,cloud);
 col=mix(col,vec3(.79,.827,.88)+.14*fb(q*3.4),sheets*.7);
 col=mix(col,vec3(.99,.99,1.),smoothstep(.51,.74,cloud)*smoothstep(0.,.15,y)*.89);
 col+=vec3(1.,.87,.65)*(.21*pow(s,6.)+.46*pow(s,90.)+smoothstep(.9997,.99994,s));
 col=mix(col,col*vec3(1.18,.88,.75)+vec3(.13,.035,.01),warm);
 gl_FragColor=vec4(mix(col,vec3(.75,.81,.87)+cloud*.1,storm),1.);
`),
);
scene.add(sky);
const land = material(`
 vec2 p=wp.xz,uv=p/16004.+.5;
 vec3 v=wp-cameraPosition;
 float r=length(v),h=wp.y;
 vec3 normal=normalize(cross(dFdx(wp),dFdy(wp)));if(normal.y<0.)normal=-normal;
 float f=fb(p*.045),grainy=n(p*75.),detail=fb(p*1.7);
 float local=1.-smoothstep(7400.,8000.,max(abs(p.x),abs(p.y)));
 float trail=mix(120.,texture2D(trails,vec2(uv.x,1.-uv.y)).r*255.,local);
 vec3 info=texture2D(relief,vec2(uv.x,1.-uv.y)).rgb;
 float snow=1.-info.b;
 vec4 ridge=texture2D(ridges,p/60060.+.5);
 float remote=smoothstep(540.,3400.,r);
 float regional=remote*(1.-local*.74);
 vec3 winterPixel=texture2D(winter,vec2(uv.x,1.-uv.y)).rgb;
 float reflectance=dot(winterPixel,vec3(.25,.57,.18));
 float clearing=smoothstep(.19,.8,reflectance);
 float mapped=local*smoothstep(380.,1250.,r);
 vec2 localUV=(p-vec2(150.,-3250.))*vec2(3.,-3.)/1024.+.5;
 vec2 road=texture2D(access,localUV).rg*step(max(abs(localUV.x-.5),abs(localUV.y-.5)),.499);
 float woods=mix(1.-smoothstep(1450.,1830.,h+f*260.),1.-smoothstep(.03,.96,snow),local);
 woods=mix(woods,1.-clearing,.32*mapped);
 // Near the skier the route must be clear. Across the valley use the
 // observed opening rather than stamping every centreline at one width.
 woods*=mix(smoothstep(10.,25.,trail),1.,smoothstep(320.,1050.,r))*smoothstep(50.,300.,r);
 float light=clamp(dot(normal,sun)*.86+.13+(f-.5)*.12,0.,1.);
 light=mix(light,info.g,local*.71);
 light=mix(light,clamp(ridge.r*1.28-.13+.38*(ridge.g-.5),0.,1.),regional*.87);
 float grit=fb(p*.16+f*4.);
 vec3 c=mix(vec3(.51,.65,.84),vec3(1.045,1.034,1.0),sqrt(light));
 c*=1.-vec3(.43,.32,.19)*info.r*local;
 c+=(grit-.5)*.047;
 // Local snow coordinates follow the centreline. Independent grain scales
 // keep the snow field stable as the camera turns and changes speed.
 float pocket=sin(p.x*.066+p.y*.032)*cos(p.y*.114-p.x*.018);
 float depth=clamp(snowType+naturalCover*(.14*(info.r-.36)+(.056+.062*snowType)*pocket),0.,1.);
 float groom=(1.-smoothstep(.62,1.04,abs(piste.x)/max(1.,piste.z)))*step(1.,piste.z)*(1.-smoothstep(19.,34.,r));
 groom*=1.-depth;
 // The hand-packed access track has boot scuffs, not groomer corduroy.
 float pathSnow=step(1.,approachEnd)*step(1.,piste.z)*(1.-smoothstep(approachEnd-6.,approachEnd+5.,piste.y))*(1.-smoothstep(12.,28.,r));
 groom*=1.-pathSnow;
 vec2 q=p+vec2(f,grit)*.11;
 vec3 drift=texture2D(drifts,p/79.+.03*f).rgb;
 vec3 fine=texture2D(powder,q/2.65).rgb;
 vec3 lumps=texture2D(powder,mat2(.82,.57,-.57,.82)*p/9.7+drift.xy*.05).rgb;
 vec3 packed=texture2D(tracked,p/5.1).rgb;
 float churn=smoothstep(.31,.68,fb(p*.155+drift.xy*.39));
 float chopped=clamp(.08+.46*churn+.16*snowType+.39*textureRelief,0.,1.);
 groom*=1.-churn*.72;
 vec2 bumps=(fine.xy-.577)*.86+(lumps.xy-.577)*(.53+.35*(1.-groom))+
 (packed.xy-.586)*chopped+(drift.xy-.5)*1.3;
 float nearSnow=1.-smoothstep(23.,96.,r);
 float glaze=max(frozen,naturalCover*(1.-smoothstep(.08,.48,snowType))*smoothstep(.61,.9,sin(p.x*.134+p.y*.071)*cos(p.y*.276-p.x*.041)));
 vec3 micro=normalize(normal+vec3(bumps.x,0.,-bumps.y)*nearSnow*(1.-.75*glaze));
 float glint=pow(max(0.,dot(micro,normalize(sun-normalize(v)))),85.);
 c=mix(c,c*vec3(.79,.875,.968)+vec3(.36,.39,.44)*glint,glaze*nearSnow*(1.-.65*storm));
 float delta=dot(micro-normal,sun);
 float ao=(fine.b-.65)*.36+(packed.b-.72)*.29+(lumps.b-.65)*.48;
 float soft=(drift.b-.54)*.14;
 c*=.932;
 c+=nearSnow*(ao+delta*.50)*mix(1.,.51,groom)+soft*(1.-smoothstep(120.,420.,r));
 float wave=piste.x+.023*sin(piste.y*.55)+.005*sin(piste.y*1.1);
 float seam=abs(fract(wave/4.6)-.5);
 float corr=cos(wave*136.6)*.036*(1.-smoothstep(.008,.035,fwidth(wave)));
 float stripe=(.5-smoothstep(.47,.50,seam))*.024;
 c+=groom*(corr+stripe);
 vec2 sole=vec2(abs(piste.x)-.168,piste.y+.35*step(0.,piste.x));
 sole.x+=.081*sin(piste.y*1.87);
 sole.y=(fract(sole.y/.715)-.5)*.715;
 float printDepth=1.-smoothstep(.68,1.21,length(sole/vec2(.083,.166)));
 c-=pathSnow*(.026*churn+printDepth*(.07+.04*cos(sole.y*142.))*(1.-smoothstep(6.,15.,r)));
 vec2 curve=vec2(piste.x,piste.y);
 float marks=texture2D(tracks,curve/55.).r-.50;
 float worn=texture2D(tracks,mat2(.89,-.46,.46,.89)*q/91.).r-.50;
 // Ski traffic tends to polish the centre and pile loose snow on the shoulders.
 vec2 lane=vec2(piste.x+.31*sin(piste.y*.21+f),piste.y);
 float rake=texture2D(tracked,lane/vec2(4.2,21.)).g-.58;
 float stria=texture2D(powder,lane/vec2(.94,12.)).r-.57;
 // Shallow pairs of edge cuts, with a sunward berm and shaded trough.
 // Integrate across the pixel footprint to fade subpixel edges in motion.
 float trackX=piste.x+1.63*sin(.154*piste.y+.8)+.61*sin(.259*piste.y);
 float across=fract(trackX/6.87+.5)*6.87-3.435;
 float edge=abs(across)-.184;
 float footprint=max(.012,fwidth(trackX));
 float sigma=.024+.44*footprint;
 float cutShape=exp(-edge*edge/(sigma*sigma));
 float lip=exp(-pow(abs((edge-.055)/(sigma*1.32)),2.));
 float trackWeight=(.024/sigma)*(1.-smoothstep(.04,.16,footprint))*groom*(.42+.58*churn);
 c+=trackWeight*(vec3(.138,.137,.119)*lip-vec3(.202,.162,.105)*cutShape);
 c+=groom*(marks*.55+rake*.16+stria*.29)+worn*.135*nearSnow*(1.-depth*.9);
 // Directional wind crust, fine-grained glints and blue ambient light
 // in the compressed, shaded side of the grooves.
 vec2 blown=vec2(.87*p.x+.49*p.y,.87*p.y-.49*p.x);
 float crust=texture2D(drifts,blown/vec2(14.,4.)+drift.xy*.14).b-.54;
 c+=crust*(.08+.16*textureRelief)*nearSnow;
 c-=vec3(.085,.059,.025)*max(0.,-delta)*chopped*nearSnow;
 float sparkle=pow(max(0.,dot(micro,normalize(sun-normalize(v)))),62.);
 c+=smoothstep(.79,.98,grainy)*sparkle*light*.64*nearSnow;
 c=mix(c,vec3(.83,.9,.99)+.15*light,.13*depth*nearSnow);
 vec3 halfV=normalize(sun-normalize(v));
 c+=vec3(.97,.98,1.)*pow(max(0.,dot(micro,halfV)),34.)*.17*nearSnow;
 
 float rock=smoothstep(.27,.46,1.-normal.y+f*.25+grit*.15+detail*.055)*smoothstep(13.,50.,trail)*(1.-smoothstep(.04,.6,road.g));
 // Project rock in world space on the two vertical planes so that
 // near-vertical faces don't stretch a top-down image into streaks.
 vec2 seamUV=vec2(.14*f, .074*grit+.021*detail);
 vec3 west=texture2D(bedrock,wp.zy/vec2(18.,14.)+seamUV).rgb;
 vec3 north=texture2D(bedrock,wp.xy/vec2(19.,14.)+seamUV).rgb;
 vec3 faceColor=mix(north,west,smoothstep(.18,.82,abs(normal.x)));
 float steep=smoothstep(.21,.35,1.-normal.y+.074*(grit-.5));
 float ledge=smoothstep(.63,.83,normal.y+.15*(detail-.5));
 rock=max(rock*.73,steep*smoothstep(6.,18.,trail)*(1.-woods));
 vec3 stone=(sqrt(max(vec3(.0),faceColor))*.68+vec3(.062,.073,.089))*(.62+.54*light);
 c=mix(c,stone,rock*(1.-.54*ledge));
 float crowns=texture2D(grain,p*.00061, -3.).r;
 float facets=texture2D(grain,p*.00023, -2.).r;
 vec3 forestColor=vec3(.035,.07,.082)+(.057*light+.034*grit+.064*f+.13*pow(crowns,3.)+.064*facets);
 c=mix(c,forestColor,woods*.99);
 // The plough leaves dirty, irregular rims along the turnaround.
 float pavement=smoothstep(.35,.64,road.r+.19*(grit-.5)+.1*(detail-.5));
 float thaw=smoothstep(.44,.67,grit*.44+f*.38+detail*.18);
 vec3 asphalt=vec3(.38,.37,.355)+.11*detail+.055*grainy-.094*thaw;
 asphalt+=vec3(.061,.075,.089)*thaw*(1.-abs(normalize(v).y));
 // Short brick walk at the homes and apron before Painted Cliff Road.
 float apron=step(1.,approachEnd)*step(1.,piste.z)*(1.-smoothstep(9.,19.,r))*max(1.-smoothstep(4.,4.25,abs(piste.y-3.)),1.-smoothstep(.92,1.04,abs(piste.y-130.)));
 apron*=1.-smoothstep(1.05,1.16,abs(piste.x))*(1.-pavement);
 vec2 brick=piste.xy/vec2(.31,.156);
 brick.x+=.5*mod(floor(brick.y),2.);
 vec2 joint=abs(fract(brick)-.5);
 float mortar=smoothstep(.44,.498,max(joint.x,joint.y));
 asphalt=mix(asphalt,vec3(.44,.403,.357)+.07*grit-.086*mortar+.032*sin(dot(floor(brick),vec2(71.,37.))),apron);
 c=mix(c,asphalt,max(apron,pavement));
 c*=1.-.18*road.g*(1.-pavement)*smoothstep(.17,.5,road.r);
 // Preserve the mapped forest openings and shaded faces without tinting
 // the foreground snow with the satellite capture's blue cast.
 c*=1.+mapped*.26*(reflectance-.12-.64*snow);
 c*=1.+regional*(.36*(ridge.g-.5)-.16*ridge.b);
 c*=mix(vec3(1.),vec3(.52,.641,.79),ridge.a*remote*(1.-storm)*(1.-local*.72));
 float sunPatch=fb((p+vec2(clock*1.7,0.))*.0027);
 float shadeLevel=smoothstep(.395,.62,sunPatch);
 c*=mix(vec3(.66,.735,.847),vec3(1.035,1.012,.989),shadeLevel);
 c+=.058*road.g*(1.-smoothstep(.05,.45,road.r));
 vec2 sh=(p-origin)/256.;
 float shadow=texture2D(shade,sh+.5).r;
 float occlusion=(1.-shadow)*(1.-smoothstep(.39,.49,max(abs(sh.x),abs(sh.y))));
 // Trace towards the key light, leaving a small normal bias for the
 // difference between the rendered snow mesh and the bare earth raster.
 if(useRays>.5&&r<95.){
   float visibility=1.;
   float travel=1.55;
   for(int i=0;i<16;i++){
     vec3 probe=wp+sun*travel;
     vec2 coord=(probe.xz-origin)/256.+.5;
     if(max(abs(coord.x-.5),abs(coord.y-.5))>.494)break;
     float top=dot(texture2D(obstacles,coord).rg,vec2(4080.,15.9375));
     float margin=.28+.035*travel;
     visibility=min(visibility,smoothstep(-margin,margin,probe.y+.43-top));
     if(visibility<.015)break;
     travel+=1.+travel*.16;
   }
   occlusion=max(occlusion,(1.-visibility)*(1.-smoothstep(58.,95.,r)));
 }
 // Shared direct sunlight term. A roof and a tree blocking the same
 // ray cannot each remove the same light. See VISION.md for RGB ratios.
 vec3 shadeTint=mix(vec3(.675,.711,.768),vec3(.45,.54,.68),shadeLevel);
 c*=mix(vec3(1.),shadeTint,occlusion*(1.-.93*storm));


 vec2 boot=p-skier;
 vec2 uvWake=(p-wakeOrigin)/24.;
 vec2 cut=texture2D(wake,uvWake+.5).rg;
 float fade=1.-smoothstep(.405,.49,max(abs(uvWake.x),abs(uvWake.y)));
 if(fade>0.){
   vec2 du=vec2(1./512.,0.);
   vec2 gradient=vec2(texture2D(wake,uvWake+.5+du).r-texture2D(wake,uvWake+.5-du).r,
     texture2D(wake,uvWake+.5+du.yx).r-texture2D(wake,uvWake+.5-du.yx).r);
   float rim=dot(gradient,sun.xz);
   c+=fade*(vec3(.12,.135,.145)*cut.g-vec3(.145,.108,.069)*cut.r+rim*(.08+depth*.085));
 }
 if(dot(boot,boot)<36.){
   vec2 fwd=pose.xy,side=vec2(-fwd.y,fwd.x);
   vec2 ray=vec2(1.224,-1.)*pose.w;
   vec2 hips=ray*.83+side*pose.z*.13;
   vec2 neck=ray*1.38+side*pose.z*.34+fwd*.16;
   float person=max(limb(boot,hips,neck,.225),limb(boot,neck,neck+ray*.22+fwd*.08,.16));
   for(int i=0;i<2;i++){
     float s=float(i)*2.-1.;
     vec2 ankle=side*.21*s,hand=ray*.91+fwd*.38+side*(s*.44+pose.z*.26);
     person=max(person,limb(boot,ankle,hips+side*.09*s,.093));
     person=max(person,limb(boot,neck+side*.16*s,hand,.076));
     person=max(person,limb(boot,hand,side*.63*s-fwd*.5,.009)*.7);
   }
   c*=1.-.22*exp(-dot(boot,boot)*3.);
   c*=1.-vec3(.42,.33,.19)*person*(1.-storm*.85)*(1.-info.r);
 }
 c+=(grainy-.5)*.056+(detail-.5)*.042+(f-.5)*.038;
 c+=.24*smoothstep(.93,1.,grainy)*exp(-.15*r);
 c=mix(c,c*vec3(1.13,.91,.79),warm);
 c=mix(c,c*vec3(.83,.88,.94)+vec3(.022,.018,.012),storm*.86);
 // Lower sight lines pass through denser air than sunlit summits.
 float air=mix(.000079,.000034,smoothstep(600.,2050.,(h+cameraPosition.y)*.5));
 float fog=1.-exp(-r*(air+storm*.0045));
 // Broken cloud banks occupy valleys below the ridge line.
 float cloudElev=1250.+240.*(fb(p*.00073)-.5);
 float bank=exp(-pow(abs(h-cloudElev)/270.,2.))*smoothstep(2100.,6000.,r);
 float veil=bank*(.09+.35*fb(p*.0019+clock*.002));
 c=mix(c,vec3(.855,.88,.92),veil);
 // A continuous highlight shoulder retains detail on sunlit snow.
 c-=max(c-.823,vec3(0.))*.23;
 c=mix(c,c*vec3(.934,.963,1.023),smoothstep(120.,2300.,r)*.72);
 float glare=pow(max(dot(normalize(v),sun),0.),9.)*(1.-storm);
 c+=glare*vec3(.11,.084,.055)*smoothstep(18.,1600.,r);
 gl_FragColor=vec4(mix(c,horizon,fog),1.);
`);
const axis = [0];
for (let [step, count] of [
  // Keep a dense, grid-aligned landing surface around the camera and
  // progressively relax the spacing across the valley.
  [mobile ? 1 / 3 : 0.25, mobile ? 45 : 60],
  [0.5, 26],
  [1, 36],
  [2.5, 52],
  [10, 30],
  [30, 40],
  [85, 56],
  [240, 100],
])
  for (let i = 0; i < count; i++) axis.push(axis.at(-1) + step);
axis.unshift(
  ...axis
    .slice(1)
    .reverse()
    .map((x) => -x),
);
let N = axis.length,
  geo = new T.PlaneGeometry(1, 1, N - 1, N - 1),
  pos = geo.attributes.position;
let surface = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
geo.setAttribute("surface", surface);
let route;
export function surfaceFor(r, snow = "natural") {
  route = r;
  uniforms.approachEnd.value = r.star ? r.walk + 2 : 0;
  uniforms.frozen.value = +(snow === "ice");
  if (snow === "ice") snow = "0";
  uniforms.naturalCover.value = +(snow === "natural");
  last.x = 1e6;
  uniforms.snowType.value =
    snow === "natural" ? (r.style?.depth ?? (r.d > 2 ? 0.66 : 0.08)) : +snow;
  uniforms.textureRelief.value = r.style?.rough ?? (r.d > 2 ? 0.34 : 0.1);
}
const terrain = new T.Mesh(geo, land);
terrain.name = "Mountain surface";
terrain.frustumCulled = false;
scene.add(terrain);
let last = V(1e5, 0, 0);
// The same snow surface drives mesh displacement and ski suspension.
// Use the same coordinates and exposure channel as the snow shader.
// Natural snow varies through shaded terrain. Explicit snow overrides
// stay uniform for repeatable runs and comparisons.
export function iceAt(x, z) {
  if (uniforms.frozen.value) return 1;
  if (!uniforms.naturalCover.value) return 0;
  const smooth = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  };
  return (
    (1 - smooth((uniforms.snowType.value - 0.08) / 0.4)) *
    smooth(
      (Math.sin(x * 0.134 + z * 0.071) * Math.cos(z * 0.276 - x * 0.041) -
        0.61) /
        0.29,
    )
  );
}
export function snowAt(x, z) {
  const depth = uniforms.snowType.value;
  if (!uniforms.naturalCover.value) return depth;
  const exposure =
    cover[(Math.round(800 + z / 10) * 1601 + Math.round(800 + x / 10)) * 4] /
      255 || 0;
  const pocket =
    Math.sin(x * 0.066 + z * 0.032) * Math.cos(z * 0.114 - x * 0.018);
  return clamp(
    depth + 0.14 * (exposure - 0.36) + (0.056 + 0.062 * depth) * pocket,
  );
}
export function snowRelief(a, b, coord = route?.surface?.(a, b)) {
  if (!coord) return 0;
  const [u, v, w] = coord;
  if (route?.star && v < route.entry + 3 && onRoad(a, b)) return 0;
  const rough =
    clamp(Math.abs(u) / Math.max(w, 1) - 0.52) +
    snowAt(a, b) * (route?.style?.local?.(v, 1) ?? 1);
  const drift =
    Math.sin(0.47 * a + 0.23 * b) * Math.cos(0.65 * b - 0.4 * a) * 0.13 +
    Math.sin(a * 1.91 + b * 0.87) * Math.sin(b * 1.56 - a * 0.72) * 0.057;
  let berm = 0;
  if (route?.star && v < route.merge && w > 0) {
    const driveway = v < route.cross;
    const gap = Math.abs(u) - (driveway ? 2.6 : w - 0.53);
    const high = driveway
      ? 0.71
      : u < 0
        ? 0.56 + 0.28 * clamp((v - route.walk) / 6)
        : 0.41;
    const strength =
      clamp((route.merge - v) / 8) *
      clamp((v - 3) / 6) *
      (driveway
        ? clamp((route.cross - v - 2) / 6)
        : clamp((v - route.entry + 2) / 3));
    berm =
      high *
      strength *
      Math.exp(-((gap - 1.12) ** 2) / 1.22) *
      (0.96 + 0.12 * Math.sin(0.88 * v) + drift);
  } else if (w > 0 && w <= 13) {
    berm =
      clamp((Math.abs(u) - w * 0.72) * 0.65) *
      0.31 *
      Math.exp(-((Math.abs(u) - w) ** 2) / 11);
  }
  // Unequal turn troughs and compacted ridges. The same offsets
  // feed geometry and boot suspension, so the bumps survive a restart.
  if (w > 0 && !route.star) {
    const edge = clamp(1 - Math.max(0, Math.abs(u) - w) * 0.24);
    const phase =
      v + 0.64 * Math.sin(u * 1.17 + v * 0.31) + 0.27 * Math.sin(v * 0.49);
    const ridges =
      Math.sin(phase * 1.22) * Math.cos(u * 1.58 + 0.29 * Math.sin(v * 0.8));
    const pile = Math.pow(0.5 + 0.5 * ridges, 2.5) - 0.22;
    berm +=
      edge *
      (route.sectionAt?.(v, 1) ?? 1) *
      uniforms.textureRelief.value *
      (pile * 0.48 + 0.064 * Math.sin(phase * 0.82));
    const flank = route.sectionAt?.(v, 0) ?? 0;
    if (flank && !route.style?.bank) {
      // Lateral terrain samples give the uphill side. Feather the raised snow
      // outside the corridor rather than introducing a ridge under the skis.
      const edge = Math.sign(flank) * u - w;
      berm +=
        Math.abs(flank) *
        clamp((edge + 1.2) / 3.6) *
        clamp((9 - edge) / 5) *
        (0.81 + 0.14 * Math.sin(v * 0.17));
    }
    if (route.style?.bank) {
      const side = u * route.style.bank - w * 0.8;
      berm +=
        clamp((side + 1.7) / 4) *
        clamp((11 - side) / 5) *
        (1.4 + 0.35 * Math.sin(v * 0.074));
    }
    if (route.style?.type === "park") {
      const local = ((v % 68) + 68) % 68;
      const lip = Math.max(0, 1 - Math.abs(u) / 5.8);
      berm +=
        lip *
        lip *
        clamp((local - 18) / 11) ** 2 *
        clamp((38 - local) / 9) *
        1.34;
    }
  }
  return drift * (0.13 + rough * 1.15) + berm;
}
function updateGround(x, z) {
  if (Math.max(Math.abs(last.x - x), Math.abs(last.z - z)) < 10) return;
  x = Math.round(x / 10) * 10;
  z = Math.round(z / 10) * 10;
  last.set(x, 0, z);
  let i = 0;
  for (let dz of axis)
    for (let dx of axis) {
      let a = x + dx,
        b = z + dz,
        r = Math.max(Math.abs(dx), Math.abs(dz)),
        y = H(a, b);
      let coord = r < 52 && route.surface ? route.surface(a, b) : null;
      if (coord) {
        let [u, v, w] = coord;
        surface.setXYZ(i, u, v, w);
        y += snowRelief(a, b, coord) * clamp((36 - r) / 15);
      } else surface.setXYZ(i, 50, 0, 0);
      pos.setXYZ(i++, a, y, b);
    }
  surface.needsUpdate = true;
  pos.needsUpdate = true;
}
scene.fog = new T.FogExp2(0xc9e0f6, 0.00034);
let light = new T.DirectionalLight(0xfff1d9, 2.15);
light.position.set(-82, 67, 67);
scene.add(light, new T.HemisphereLight(0xe1f2ff, 0xa2b3d3, 1.95));
export function render(t) {
  let { x, z } = camera.position;
  updateGround(x, z);
  sky.position.copy(camera.position);
  if (!mobile && !uniforms.useRays.value)
    encodeHeights(uniforms.origin.value.x, uniforms.origin.value.y);
  uniforms.useRays.value = mobile ? 0 : 1;
  uniforms.clock.value = t;
  scene.fog.density = 0.00034 + uniforms.storm.value * 0.003;
  light.intensity = 2.15 * (1 - 0.83 * uniforms.storm.value);
  light.color.setRGB(
    1,
    0.88 - 0.23 * uniforms.warm.value,
    0.7 - 0.32 * uniforms.warm.value,
  );
  scene.fog.color.setRGB(
    0.59 + 0.11 * uniforms.warm.value,
    0.745 - 0.05 * uniforms.warm.value,
    0.92 - 0.15 * uniforms.storm.value - 0.24 * uniforms.warm.value,
  );
  renderer.render(scene, camera);
}
