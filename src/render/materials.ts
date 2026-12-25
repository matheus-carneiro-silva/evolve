import { Color, DoubleSide, ShaderMaterial, Vector2, Vector3 } from 'three'
import type { Texture } from 'three'

/** Valores comuns a todos os materiais, atualizados uma vez por quadro. */
export const shared = {
  uTime: { value: 0 },
  /** Intensidade dos movimentos decorativos; menor com "reduzir movimento". */
  uSway: { value: 1 },
  uEye: { value: new Vector3() },
  /** Distância em que a névoa começa. */
  uSee: { value: 10 },
  uDeep: { value: new Color('#0b4f59') },
  uShallow: { value: new Color('#2aa39b') },
  /** Quanto o sol atravessa a água deste ambiente. */
  uSun: { value: 1 },
  uTexel: { value: new Vector2(1, 1) },
}

const FOG = /* glsl */ `
  uniform vec3 uEye; uniform float uSee; uniform vec3 uDeep; uniform vec3 uShallow;
  vec3 murk(vec3 col, vec3 world) {
    float far = smoothstep(uSee * 0.82, uSee * 1.3, distance(world.xy, uEye.xy));
    float down = 1.0 - exp(min(world.z, 0.0) / (uSee * 0.55));
    vec3 water = mix(uDeep, uShallow, 0.35);
    return mix(mix(col, water, down * 0.96), uDeep, far * 0.88 * (1.0 - down * 0.6));
  }`

const LIGHT = /* glsl */ `
  const vec3 SUN = normalize(vec3(-0.5, 0.62, 0.78));
  vec3 wet(vec3 base, vec3 n, vec3 view, float gloss) {
    float wrap = clamp(dot(n, SUN) * 0.7 + 0.3, 0.0, 1.0);
    vec3 col = mix(base * vec3(0.27, 0.4, 0.5), base * 1.1, wrap);
    float edge = 1.0 - max(dot(n, view), 0.0);
    col += (base * 0.45 + vec3(0.2, 0.36, 0.32)) * pow(edge, 2.6) * 0.8;
    float shine = max(dot(n, normalize(SUN + view)), 0.0);
    return col + vec3(1.0, 0.98, 0.9) * (pow(shine, 80.0) * 0.9 + pow(shine, 12.0) * 0.12) * gloss;
  }`

/** Altura do bloco a partir da distância até a superfície: beirada redonda e topo ondulado. */
const BLOCK = /* glsl */ `
  uniform sampler2D uMap; uniform float uReach, uTall;
  vec2 depths(vec2 p) { return texture2D(uMap, p / (2.0 * uReach) + 0.5).rg; }  // agora, inteiro
  float height(vec2 p) {
    float t = clamp(depths(p).x / (1.6 * uTall), 0.0, 1.0);
    float lumps = 0.3 * sin(p.x / uTall * 1.2 + sin(p.y / uTall * 0.9)) * sin(p.y / uTall * 1.1 + 0.6);
    return uTall * (-0.9 + (2.2 + lumps) * sqrt(1.0 - (1.0 - t) * (1.0 - t)));
  }`

/** Criaturas: corpo gelatinoso com listras ou pintas, tudo animado no shader. */
export const creatureMaterial = () =>
  new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute vec3 accent; attribute vec4 motion; attribute float skin;
      attribute vec4 mood;  // fase, ameaça, ritmo do nado, golpe recente
      attribute vec2 look;  // direção do olhar, no espaço do corpo
      uniform float uTime; uniform float uSway;
      varying vec3 vColor, vAccent, vNormal, vWorld, vLocal; varying float vSkin, vMenace, vHurt;

      mat2 spin(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

      void main() {
        vec3 p = position; vec3 n = normal;
        float beat = uTime * (5.0 + 5.0 * mood.z) + mood.x;
        if (motion.x > 0.5 && motion.x < 1.5) {
          p.y += sin(motion.y * 6.5 - beat * 1.2) * 0.26 * motion.y * uSway;
        } else if (motion.x < 2.5 && motion.x > 1.5) {
          mat2 r = spin(sin(beat) * 0.34 * motion.y * uSway);
          p.xy = r * (p.xy - motion.zw) + motion.zw; n.xy = r * n.xy;
        } else if (motion.x < 3.5 && motion.x > 2.5) {
          mat2 r = spin((0.16 + 0.2 * sin(beat * 0.6)) * motion.y);
          p.xy = r * (p.xy - motion.zw) + motion.zw; n.xy = r * n.xy;
        } else if (motion.x > 3.5) {
          p.xy += look * motion.y;
        }
        p.y += sin(p.x * 2.3 + beat * 0.8) * 0.11 * smoothstep(0.35, -1.4, p.x) * uSway;
        p += normal * sin(uTime * 2.2 + mood.x + position.x * 3.0) * 0.012 * uSway * step(motion.x, 0.5);
        mat4 m = modelMatrix * instanceMatrix;
        vec4 world = m * vec4(p, 1.0);
        vWorld = world.xyz; vNormal = mat3(m) * n; vLocal = position;
        vColor = color; vAccent = accent; vSkin = skin; vMenace = mood.y; vHurt = mood.w;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor, vAccent, vNormal, vWorld, vLocal; varying float vSkin, vMenace, vHurt; uniform float uTime;
      ${FOG}
      ${LIGHT}
      float spots(vec2 p) {
        vec2 cell = floor(p); float d = 1.0;
        for (int i = 0; i < 9; i++) {
          vec2 c = cell + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0);
          vec2 h = fract(sin(vec2(dot(c, vec2(12.9, 78.2)), dot(c, vec2(39.3, 11.1)))) * 4375.5);
          d = min(d, distance(p, c + 0.25 + h * 0.5) / (0.22 + h.x * 0.2));
        }
        return 1.0 - smoothstep(0.8, 1.0, d);
      }
      void main() {
        vec3 n = normalize(vNormal), view = normalize(cameraPosition - vWorld);
        float mark = 0.0;
        float vein = abs(sin(vLocal.x * 9.0 + sin(vLocal.y * 11.0) * 1.3));
        if (vSkin > 2.5) mark = smoothstep(0.42, 0.1, vein) * (0.55 + 0.45 * sin(uTime * 3.0 + vLocal.x * 4.0));
        else if (vSkin > 1.5) mark = spots(vLocal.xy * 3.4);
        else if (vSkin > 0.5) mark = smoothstep(-0.12, 0.12, sin(vLocal.x * 8.0 + cos(vLocal.y * 4.5) * 0.9));
        if (vSkin < 2.5) mark *= smoothstep(-0.05, 0.25, vLocal.z);
        vec3 col = wet(mix(vColor, vAccent, mark), n, view, 1.0);
        float rim = smoothstep(0.62, 0.3, dot(n, view));
        col = mix(col, vec3(0.05, 0.03, 0.09), rim * vMenace * 0.92);
        col = mix(col, vec3(1.0, 0.32, 0.26), vHurt * 0.75);
        gl_FragColor = vec4(murk(col, vWorld), 1.0);
      }`,
  })

/** Algas, plantas e formas do fundo: esferas moles. Só a comida tem listras; `rough` faz pedra com limo. */
export const blobMaterial = (gloss: number, stripes: number, rough = false) =>
  new ShaderMaterial({
    defines: rough ? { ROUGH: 1 } : {},
    uniforms: { ...shared, uGloss: { value: gloss }, uStripes: { value: stripes } },
    vertexShader: /* glsl */ `
      attribute vec3 tint; attribute vec3 tint2; attribute float phase;
      uniform float uTime; uniform float uSway;
      varying vec3 vA, vB, vNormal, vWorld, vLocal;
      void main() {
        vec3 p = position;
        #ifdef ROUGH
        p *= 1.0 + 0.05 * sin(position.x * 5.0 + phase) * sin(position.y * 6.0 - phase);
        #else
        p *= 1.0 + 0.06 * sin(uTime * 1.7 + phase + position.y * 4.0) * uSway;
        #endif
        mat4 m = modelMatrix * instanceMatrix;
        vec4 world = m * vec4(p, 1.0);
        #ifndef ROUGH
        world.xy += vec2(sin(uTime * 0.5 + phase), cos(uTime * 0.43 + phase)) * 0.05 * uSway;
        #endif
        vWorld = world.xyz; vLocal = position; vA = tint; vB = tint2;
        vNormal = mat3(m) * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vA, vB, vNormal, vWorld, vLocal; uniform float uGloss, uStripes;
      ${FOG}
      ${LIGHT}
      void main() {
        float band = smoothstep(-0.15, 0.15, sin(vLocal.y * 7.0 + sin(vLocal.x * 5.0)));
        #ifdef ROUGH
        vec2 q = vWorld.xy * 0.9;
        vec2 dent = vec2(sin(q.x * 2.1 + sin(q.y * 1.7) * 1.6), sin(q.y * 2.4 + sin(q.x * 1.9) * 1.5));
        float moss = smoothstep(0.35, 1.1, sin(q.x * 0.8 + sin(q.y * 1.3)) + sin(q.y * 0.9 + sin(q.x * 0.7) * 1.4));
        vec3 rock = mix(mix(vA, vB, 0.5 + 0.28 * dent.x * dent.y), vec3(0.36, 0.56, 0.33), moss * 0.7);
        vec3 bumpy = normalize(normalize(vNormal) + vec3(dent * 0.22, 0.0));
        gl_FragColor = vec4(murk(wet(rock, bumpy, normalize(cameraPosition - vWorld), uGloss), vWorld), 1.0);
        return;
        #endif
        vec3 col = wet(mix(vA, vB, mix(0.25 + 0.35 * vLocal.y, band * 0.6, uStripes)), normalize(vNormal), normalize(cameraPosition - vWorld), uGloss);
        gl_FragColor = vec4(murk(col, vWorld), 1.0);
      }`,
  })

/** Bloco de fartura: casca folhosa por fora e polpa clara onde morderam. A forma vem do mapa de profundidade. */
export const blockMaterial = (map: Texture, reach: number, cell: number, meat: boolean, tall: number) =>
  new ShaderMaterial({
    defines: meat ? { MEAT: 1 } : {},
    uniforms: {
      ...shared,
      uMap: { value: map },
      uReach: { value: reach },
      uCell: { value: cell },
      uDry: { value: 0 },
      // Um bloco maior é maior em tudo: altura, veios e casca.
      uTall: { value: tall },
    },
    vertexShader: /* glsl */ `
      ${BLOCK}
      varying vec3 vWorld; varying vec2 vAt;
      void main() {
        vAt = position.xy;
        vec4 world = modelMatrix * vec4(position.xy, height(position.xy), 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${BLOCK}
      varying vec3 vWorld; varying vec2 vAt; uniform float uDry, uCell;
      ${FOG}
      ${LIGHT}
      void main() {
        vec2 d = depths(vAt);
        if (d.x < 0.0) discard;
        vec2 e = vec2(uCell, 0.0);
        vec3 n = normalize(vec3(height(vAt - e) - height(vAt + e), height(vAt - e.yx) - height(vAt + e.yx), 2.0 * uCell));
        vec2 q = vAt / uTall;
        d /= uTall;
        float wave = sin(q.x * 1.1 + sin(q.y * 0.8) * 1.4) + sin(q.y * 1.3 + sin(q.x * 0.7) * 1.2);
        float vein = smoothstep(0.28, 0.0, abs(wave));
        vec3 skin = mix(vec3(0.33, 0.63, 0.24), vec3(0.62, 0.84, 0.38), vein * 0.55);
        float grain = 0.5 + 0.5 * sin(q.x * 7.0 + sin(q.y * 9.0)) * sin(q.y * 8.0);
        vec3 pulp = mix(vec3(0.86, 0.9, 0.5), vec3(1.0, 0.98, 0.76), grain);
        #ifdef MEAT
        // Couro pálido por fora, carne com costelas por dentro.
        skin = mix(vec3(0.72, 0.5, 0.5), vec3(0.88, 0.72, 0.66), vein * 0.6);
        float rib = smoothstep(0.75, 0.95, sin(q.x * 1.9));
        pulp = mix(mix(vec3(0.82, 0.24, 0.27), vec3(0.95, 0.45, 0.42), grain), vec3(1.0, 0.95, 0.84), rib);
        #endif
        float bitten = smoothstep(0.02, 0.3, d.y - d.x) * smoothstep(1.0, 0.45, d.x);
        vec3 base = mix(mix(skin, pulp, bitten), vec3(0.36, 0.38, 0.27), uDry * 0.85);
        vec3 col = wet(base, n, normalize(cameraPosition - vWorld), 0.55 * (1.0 - uDry));
        gl_FragColor = vec4(murk(col, vWorld), 1.0);
      }`,
  })

/** Bolha translúcida: cistos, que racham a cada golpe, e a espuma do jato. */
export const bubbleMaterial = () =>
  new ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 bubble;  // rachado de 0 a 1, opacidade, fase
      uniform float uTime, uSway;
      varying vec3 vNormal, vWorld, vLocal, vBubble;
      void main() {
        vec3 p = position * (1.0 + 0.03 * sin(uTime * 1.9 + bubble.z + position.x * 3.0) * uSway);
        mat4 m = modelMatrix * instanceMatrix;
        vec4 world = m * vec4(p, 1.0);
        vWorld = world.xyz; vLocal = position; vBubble = bubble;
        vNormal = mat3(m) * normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal, vWorld, vLocal, vBubble;
      ${FOG}
      void main() {
        vec3 n = normalize(vNormal), view = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - max(dot(n, view), 0.0), 2.0);
        float shine = pow(max(dot(n, normalize(normalize(vec3(-0.5, 0.62, 0.78)) + view)), 0.0), 60.0);
        vec2 q = vLocal.xy * 3.2 + vBubble.z;
        float line = abs(sin(q.x * 1.7 + sin(q.y * 2.3) * 1.2) + sin(q.y * 1.9 + sin(q.x * 2.9)) * 0.8);
        float crack = vBubble.x > 0.0 ? smoothstep(0.05 + 0.16 * vBubble.x, 0.0, line) : 0.0;
        vec3 col = mix(vec3(0.62, 0.93, 0.9), vec3(1.0), rim + shine);
        col = mix(col, vec3(1.0, 0.97, 0.82), crack);
        float alpha = clamp(0.16 + rim * 0.7 + shine + crack * 0.85, 0.0, 1.0) * vBubble.y;
        gl_FragColor = vec4(murk(col, vWorld), alpha);
      }`,
  })

/** Barra de vida: cheia à esquerda, com a cor de quanto resta. */
export const lifeMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float share; varying vec2 vUv; varying float vShare;
      void main() { vUv = uv; vShare = share; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vShare;
      void main() {
        vec3 full = mix(vec3(1.0, 0.33, 0.3), vec3(0.62, 0.9, 0.36), smoothstep(0.25, 0.7, vShare));
        float on = step(vUv.x, vShare);
        gl_FragColor = vec4(mix(vec3(0.02, 0.16, 0.19), full, on), mix(0.6, 0.95, on));
      }`,
  })

/** Véu redondo e macio: rastro de veneno, descarga e a sucção do chefe. */
export const veilMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 veil;  // cor e opacidade
      attribute float hollow;  // 0 cheio, 1 só o aro
      varying vec2 vUv; varying vec4 vVeil; varying float vHollow;
      void main() { vUv = uv * 2.0 - 1.0; vVeil = veil; vHollow = hollow; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec4 vVeil; varying float vHollow;
      void main() {
        float r = length(vUv);
        float full = pow(max(0.0, 1.0 - r), 0.8);
        float rim = smoothstep(0.7, 0.92, r) * smoothstep(1.0, 0.94, r);
        gl_FragColor = vec4(vVeil.rgb, vVeil.a * mix(full, rim, vHollow));
      }`,
  })

/** Lama: mancha escura de beirada irregular, que se mexe devagar. */
export const mudMaterial = () =>
  new ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld;
      void main() { vUv = uv * 2.0 - 1.0; vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld; uniform float uTime, uSway;
      ${FOG}
      void main() {
        float a = atan(vUv.y, vUv.x), r = length(vUv) * 1.12;
        float edge = 1.0 + 0.05 * sin(a * 5.0 + vWorld.x * 0.004) + 0.03 * sin(a * 11.0);
        vec2 q = vWorld.xy * 0.09;
        float t = uTime * 0.12 * uSway;
        q += vec2(sin(q.y * 1.3 + t), cos(q.x * 1.1 - t)) * 0.9;
        float swirl = 0.5 + 0.5 * sin(q.x * 1.7 + sin(q.y * 2.1) * 1.4);
        vec3 col = mix(vec3(0.17, 0.12, 0.09), vec3(0.36, 0.27, 0.18), swirl);
        gl_FragColor = vec4(murk(col, vWorld), 0.9 * smoothstep(edge, edge - 0.16, r));
      }`,
  })

/** Mancha macia embaixo de cada criatura. */
export const shadowMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() { gl_FragColor = vec4(0.01, 0.13, 0.17, 0.5 * pow(max(0.0, 1.0 - length(vUv)), 1.4)); }`,
  })
