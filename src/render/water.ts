import { Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { shared } from './materials'

/** Fundo em tela cheia: degradê vindo da luz e, no modo bonito, faixas claras ondulando. */
export function createWater(caustics: boolean): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { ...shared, uView: { value: [1, 1] } },
    defines: caustics ? { CAUSTICS: 1 } : {},
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() { vPos = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vPos;
      uniform vec2 uView; uniform float uTime, uSway, uSee, uSun; uniform vec3 uEye, uDeep, uShallow;
      void main() {
        vec2 offset = vPos * uView * 0.5;
        float sun = smoothstep(-1.1, 1.3, vPos.y * 0.7 - vPos.x * 0.55);
        vec3 col = mix(uDeep, uShallow, 0.15 + 0.75 * sun);
        #ifdef CAUSTICS
          vec2 q = (offset + uEye.xy * 0.35) / uSee * 2.2;
          float t = uTime * 0.16 * (0.3 + 0.7 * uSway);
          q += 0.55 * vec2(sin(q.y * 1.7 + t * 1.3), cos(q.x * 1.5 - t));
          q += 0.35 * vec2(cos(q.y * 2.9 - t * 1.1), sin(q.x * 3.1 + t * 1.6));
          float band = 1.0 - abs(sin(q.x * 1.25 + q.y * 0.8));
          col += vec3(0.24, 0.4, 0.31) * pow(band, 5.0) * (0.12 + 0.42 * sun) * uSun;
        #endif
        float far = smoothstep(uSee * 0.7, uSee * 1.35, length(offset));
        gl_FragColor = vec4(mix(col, uDeep, far * 0.7), 1.0);
      }`,
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}
