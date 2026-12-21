import * as T from "three";
import { canvas, mobile } from "./mountain";

// Wall tone, joinery, window divisions, siding axis, glass fraction.
// Named lodges follow their exterior references. Remaining values are inferred.
const finishes = {
  "Woodrun Lodge": ["#a09289", "#cad7d6", 3, 0, 0.82],
  "The Aspens": ["#8a715e", "#46362d", 2, 1, 0.68],
  "Coast Blackcomb Suites": ["#9f998e", "#ede7d7", 3, 0, 0.59],
  "First Tracks Lodge": ["#89664d", "#503427", 3, 1, 0.73],
  "The Legends": ["#a16f52", "#583827", 2, 1, 0.72],
  "Greystone Lodge": ["#918c80", "#5e493a", 2, 0, 0.62],
  "Glacier Lodge": ["#bba988", "#675141", 3, 1, 0.65],
  "Roundhouse Lodge": ["#79442e", "#372f2b", 4, 1, 0.9],
  Rendezvous: ["#8b4d39", "#393030", 3, 0, 0.88],
  "The Crystal Lodge": ["#a68c70", "#443632", 2, 1, 0.66],
};
const plaster = [
  "#aa9b84",
  "#c8bda9",
  "#9b9689",
  "#a78e7d",
  "#b1a897",
  "#968478",
];
const timber = [
  "#795846",
  "#87644a",
  "#69483a",
  "#996748",
  "#847562",
  "#595953",
];
export function facadeAtlas(count) {
  const side = Math.ceil(Math.sqrt(count)),
    tile = mobile ? 64 : 128;
  const c = canvas(side * tile),
    tex = new T.CanvasTexture(c.canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const positions = [],
    uv = [],
    ids = [];
  function paint(id, name, type, alt) {
    let seed = Math.imul(id + 29, 13007);
    const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const wood = alt > 1150 || rand() < 0.54;
    const [wall, trim, panes, vertical, span] = finishes[name] || [
      pick(wood ? timber : plaster),
      pick(["#ded8c9", "#493830", "#4b4641", "#876045"]),
      pick([2, 2, 3, 4]),
      rand() > 0.54,
      /industrial|garage/.test(type) ? 0.36 : 0.48 + 0.33 * rand(),
    ];
    c.save();
    c.translate((id % side) * tile, Math.floor(id / side) * tile);
    c.scale(tile / 128, tile / 128);
    c.beginPath();
    c.rect(0, 0, 128, 128);
    c.clip();
    const rect = (color, ...args) => {
      c.fillStyle = color;
      c.fillRect(...args);
    };
    rect(wall, 0, 0, 128, 128);
    const pitch = 128 / (10 + Math.floor(rand() * 11));
    for (let j = 0; j < 128; j += pitch) {
      const board = (p, s, w, l, color) =>
        vertical ? rect(color, p, s, w, l) : rect(color, s, p, l, w);
      board(j, 0, pitch, 128, rand() < 0.5 ? "#29160814" : "#fff4ca12");
      board(j, 0, 1, 128, "#21190e64");
      board(j + 1, 0, 0.8, 128, "#f6eff136");
      for (let k = 0; k < 4; k++)
        board(
          j + rand() * pitch,
          rand() * 125,
          0.62,
          12 + rand() * 46,
          "#291e1730",
        );
    }
    const w = Math.round(128 * span),
      x = Math.floor((128 - w) / 2),
      y = 15 + Math.floor(rand() * 13),
      h = Math.floor(58 + rand() * 21);
    rect("#25180e63", x - 5, y - 3, w + 9, h + 13);
    rect(trim, x - 3, y - 3, w + 6, h + 7);
    rect("#141c24", x, y, w, h);
    for (let i = 0; i < panes; i++) {
      const a = x + 1.7 + (w * i) / panes,
        b = w / panes - 3.4;
      const sky = c.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, "#7895ac");
      sky.addColorStop(0.52, "#415b70");
      sky.addColorStop(1, "#192c38");
      rect(sky, a, y + 2, b, h - 4);
      if (i) rect(trim, a - 2.9, y, 2.3, h);
    }
    if (rand() < 0.83 || panes > 2)
      rect(trim, x, y + h * (0.22 + 0.2 * rand()), w, 2.25);
    rect("#362c24", x - 5, y + h + 3, w + 10, 4);
    rect("#e4edf1", x - 5, y + h + 2, w + 10, 2);
    rect("#221b174b", 0, 0, 128, 8);
    rect(trim, 0, 118, 128, 10);
    rect("#251d1b", 0, 125, 128, 3);
    rect("#d5e2ec", 0, 117, 128, 2);
    c.restore();
  }
  function apply(shader) {
    shader.vertexShader =
      "attribute float facade; varying float block;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nblock=facade;",
      );
    shader.fragmentShader =
      "varying float block;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
   float indexId=floor(block+.5);
   vec2 cell=vec2(mod(indexId,${side}.),${side - 1}.-floor(indexId/${side}.));
   vec2 pane=fract(vMapUv);
   vec2 coord=(cell+mix(vec2(.013),vec2(.987),pane))/${side}.;
   // Differentiate the continuous coordinates before the atlas wrap.
   vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
   float lod=clamp(log2(max(.001,max(length(dx),length(dy))*${tile}.)),0.,${mobile ? 3 : 4}.);
   vec3 wall=textureLod(map,coord,lod).rgb;
   float glass=smoothstep(.015,.046,wall.b-wall.r)*(1.-smoothstep(.39,.58,wall.r));
   vec2 room=floor(vMapUv)+vec2(indexId*2.7,indexId*.31);
   float seed=fract(sin(dot(room,vec2(15.873,3.079)))*13879.);
   vec3 eye=normalize(vViewPosition);
   vec3 reflected=inverseTransformDirection(reflect(-eye,normalize(vNormal)),viewMatrix);
   float hills=.05+.085*sin(13.*reflected.x)+.064*sin(35.*reflected.z)+.021*sin(137.*reflected.x);
   vec3 sky=mix(vec3(.026,.052,.069),vec3(.38,.56,.74),smoothstep(hills-.024,hills+.014,reflected.y));
   float curtain=smoothstep(.19+seed*.2,.25+seed*.2,abs(pane.x-.5+eye.x*.055));
   vec3 inside=mix(vec3(.024,.035,.049),vec3(.76,.385,.124),step(.81,seed));
   inside=mix(inside,vec3(.215,.184,.137)*(.8+.2*cos(pane.x*170.)),curtain);
   vec3 reflectedPane=mix(inside,sky,.32+.5*pow(1.-abs(dot(eye,normalize(vNormal))),3.));
   diffuseColor.rgb*=mix(wall,reflectedPane,glass*.91)*(.7+.3*smoothstep(0.,.29,1.-pane.y));
   `,
      );
  }
  return { paint, positions, uv, ids, tex, apply };
}
