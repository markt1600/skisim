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
const [relief, access, tracks] = await Promise.all(
  ["relief.webp", "access.png", "tracks.png"].map((n) =>
    loader.loadAsync("/" + n),
  ),
);
tracks.wrapS = tracks.wrapT = T.RepeatWrapping;
tracks.anisotropy = 8;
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
export function H(x, z) {
  let r = Math.max(Math.abs(x), Math.abs(z));
  if (r > 8000) return sample(far, 1001, x, z, 60);
  let y = sample(near, 1601, x, z, 10);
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
export const uniforms = {
  snowType: { value: 0 },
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
    c.rotate(-0.69);
    c.scale(h, h);
    c.fillStyle = "#253e65a0";
    c.beginPath();
    c.ellipse(0, 0, 0.15, 0.1, 0, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(0, 0);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i <= 40; i++) {
        let t = j ? 1 - i / 40 : i / 40;
        c.lineTo(
          (j ? 1 : -1) * (0.025 + 0.16 * (1 - t) * (0.35 + Math.random())),
          t * 1.54,
        );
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
uniform float snowType;
uniform sampler2D powder,tracked,drifts;
uniform sampler2D relief,access,tracks,grain,winter,trails,shade;
uniform vec2 origin,skier;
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
void main(){piste=surface;wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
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
 vec3 col=mix(horizon,vec3(.095,.34,.64),pow(smoothstep(.0,.88,y),.52));
 vec2 q=d.xz/(y+.065)*2.6+vec2(clock*.003,0.);
 float cloud=fb(q+fb(q*2.)*1.9)*.77+fb(q*7.)*.23;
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
 vec2 localUV=(p-vec2(150.,-3250.))*vec2(3.,-3.)/1024.+.5;
 vec2 road=texture2D(access,localUV).rg*step(max(abs(localUV.x-.5),abs(localUV.y-.5)),.499);
 float woods=mix(1.-smoothstep(1450.,1830.,h+f*260.),1.-smoothstep(.03,.96,snow),local);
 woods*=smoothstep(10.,25.,trail)*smoothstep(50.,300.,r);
 float light=clamp(dot(normal,sun)*.86+.13+(f-.5)*.12,0.,1.);
 light=mix(light,info.g,local*.71);
 float grit=fb(p*.16+f*4.);
 vec3 c=mix(vec3(.51,.65,.84),vec3(1.045,1.034,1.0),sqrt(light));
 c*=1.-vec3(.43,.32,.19)*info.r*local;
 c+=(grit-.5)*.047;
 // Local snow coordinates follow the centreline. Independent grain scales
 // keep the snow field stable as the camera turns and changes speed.
 float depth=snowType;
 float groom=(1.-smoothstep(.62,1.04,abs(piste.x)/max(1.,piste.z)))*step(1.,piste.z)*(1.-smoothstep(19.,34.,r));
 groom*=1.-snowType;
 vec2 q=p+vec2(f,grit)*.11;
 vec3 drift=texture2D(drifts,p/79.+.03*f).rgb;
 vec3 fine=texture2D(powder,q/2.65).rgb;
 vec3 lumps=texture2D(powder,mat2(.82,.57,-.57,.82)*p/9.7+drift.xy*.05).rgb;
 vec3 packed=texture2D(tracked,p/5.1).rgb;
 float chopped=clamp(.1+.52*smoothstep(.35,.8,f)+.16*snowType,0.,1.);
 vec2 bumps=(fine.xy-.577)*.86+(lumps.xy-.577)*(.53+.35*(1.-groom))+
 (packed.xy-.586)*chopped+(drift.xy-.5)*1.3;
 float nearSnow=1.-smoothstep(37.,155.,r);
 vec3 micro=normalize(normal+vec3(bumps.x,0.,-bumps.y)*nearSnow);
 float delta=dot(micro-normal,sun);
 float ao=(fine.b-.65)*.36+(packed.b-.72)*.29+(lumps.b-.65)*.48;
 float soft=(drift.b-.54)*.14;
 c*=.957;
 c+=nearSnow*(ao+delta*.54)+soft*(1.-smoothstep(120.,420.,r));
 float wave=piste.x+.023*sin(piste.y*.55)+.005*sin(piste.y*1.1);
 float seam=abs(fract(wave/4.6)-.5);
 float corr=cos(wave*136.6)*.036*(1.-smoothstep(.008,.035,fwidth(wave)));
 float stripe=(.5-smoothstep(.47,.50,seam))*.024;
 c+=groom*(corr+stripe);
 vec2 curve=vec2(piste.x,piste.y);
 float marks=texture2D(tracks,curve/55.).r-.50;
 float worn=texture2D(tracks,mat2(.89,-.46,.46,.89)*q/91.).r-.50;
 c+=marks*.59*groom+worn*.27*nearSnow*(1.-depth*.9);
 c=mix(c,vec3(.83,.9,.99)+.15*light,.13*depth*nearSnow);
 vec3 halfV=normalize(sun-normalize(v));
 c+=vec3(.97,.98,1.)*pow(max(0.,dot(micro,halfV)),34.)*.17*nearSnow;
 
 float rock=smoothstep(.27,.46,1.-normal.y+f*.25+grit*.15+detail*.055)*smoothstep(13.,50.,trail);
 c=mix(c,vec3(.17,.20,.24)*(.7+f+detail*.44+light*.6),rock);
 float crowns=texture2D(grain,p*.00061, -3.).r;
 float facets=texture2D(grain,p*.00023, -2.).r;
 vec3 forestColor=vec3(.056,.116,.159)+(.093*light+.054*grit+.105*f+.22*pow(crowns,3.)+.12*facets);
 c=mix(c,forestColor,woods*.99);
 c=mix(c,vec3(.39,.44,.49)+grit*.13+grainy*.045,smoothstep(.38,.69,road.r));
 c+=.058*road.g*(1.-smoothstep(.05,.45,road.r));
 vec2 sh=(p-origin)/256.;
 float shadow=texture2D(shade,sh+.5).r;
 c*=mix(vec3(.55,.69,.87),vec3(1.),mix(shadow,1.,smoothstep(.39,.49,max(abs(sh.x),abs(sh.y)))));
 vec2 boot=p-skier;
 c*=1.-.27*exp(-dot(boot,boot)*3.);
 float ridge=cos(trail*51.)*.024*(1.-smoothstep(2.,10.,r))*(1.-smoothstep(10.,17.,trail));
 c+=(grainy-.5)*.056+(detail-.5)*.042+(f-.5)*.038;
 c+=.24*smoothstep(.93,1.,grainy)*exp(-.15*r);
 c=mix(c,c*vec3(1.13,.91,.79),warm);
 float fog=1.-exp(-r*(.000052+storm*.0045));
 gl_FragColor=vec4(mix(c,horizon,fog),1.);
`);
const axis = [0];
for (let [step, count] of [
  [0.5, 48],
  [2, 20],
  [5, 26],
  [10, 30],
  [30, 40],
  [85, 56],
  [200, 120],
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
  last.x = 1e6;
  uniforms.snowType.value =
    snow === "natural" ? (r.d > 2 ? 0.76 : 0.08) : +snow;
}
const terrain = new T.Mesh(geo, land);
terrain.frustumCulled = false;
scene.add(terrain);
let last = V(1e5, 0, 0);
function updateGround(x, z) {
  if (Math.hypot(last.x - x, last.z - z) < 13) return;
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
        let rough =
          clamp(Math.abs(u) / Math.max(w, 1) - 0.52) + uniforms.snowType.value;
        let drift =
          Math.sin(0.47 * a + 0.23 * b) * Math.cos(0.65 * b - 0.4 * a) * 0.13 +
          Math.sin(a * 1.91 + b * 0.87) * Math.sin(b * 1.56 - a * 0.72) * 0.057;
        y += drift * (0.13 + rough * 1.15) * clamp((36 - r) / 15);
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
  uniforms.clock.value = t;
  scene.fog.density = 0.00034 + uniforms.storm.value * 0.003;
  renderer.render(scene, camera);
}
