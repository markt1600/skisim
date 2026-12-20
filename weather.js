import * as T from "three";
import { scene, camera, mobile, uniforms } from "./mountain";
// World-space particle lattice. Wrap beyond the fade radius so moving through
// a flurry yields parallax without respawning a cloud in front of the skier.
const geometry = new T.BufferGeometry(),
  count = 9000;
let positions = new Float32Array(count * 3);
for (let i = 0; i < positions.length; i++) positions[i] = Math.random() * 42;
geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
const mat = new T.ShaderMaterial({
  uniforms: { clock: uniforms.clock, pixel: { value: 1 } },
  transparent: true,
  depthWrite: false,
  vertexShader: `
 #include <common>
 #include <logdepthbuf_pars_vertex>
 uniform float clock,pixel;
 varying float fade;
 void main(){
  float seed=fract(position.y*.689+position.z);
  vec3 p=position+vec3(1.3*clock+.43*sin(clock+position.y),-(.8+.78*seed)*clock,.22*clock+sin(position.x+clock*.61)*.48);
  vec3 rel=mod(p-cameraPosition+21.,42.)-21.;
  float d=length(rel);
  fade=(1.-smoothstep(12.,21.,d))*smoothstep(.45,1.6,d)*(.54+.42*seed);
  vec4 v=viewMatrix*vec4(rel+cameraPosition,1.);
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp(pixel*(.009+.026*seed)/max(1.,-v.z),1.,10.);
  #include <logdepthbuf_vertex>
 }`,
  fragmentShader: `
 #include <logdepthbuf_pars_fragment>
 varying float fade;
 void main(){
  #include <logdepthbuf_fragment>
  float a=1.-smoothstep(.07,.49,length(gl_PointCoord-.5));
  gl_FragColor=vec4(.97,.985,1.,a*fade);
 }`,
});
const snow = new T.Points(geometry, mat);
snow.frustumCulled = false;
snow.visible = false;
snow.renderOrder = 3;
scene.add(snow);
export function flurry(active) {
  snow.visible = !!active;
  geometry.setDrawRange(
    0,
    Math.round((mobile ? 4600 : count) * Number(active)),
  );
  mat.uniforms.pixel.value =
    innerHeight * camera.projectionMatrix.elements[5] * 0.65;
}
