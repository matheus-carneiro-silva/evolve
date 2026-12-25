import { Color, DoubleSide, ShaderMaterial, Vector2, Vector3 } from 'three'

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

/** Criaturas: corpo gelatinoso com listras ou pintas, tudo animado no shader. */
export const creatureMaterial = () =>
  new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute vec3 accent; attribute vec4 motion; attribute float skin;
      attribute vec3 mood;  // fase, ameaça, ritmo do nado
      attribute vec2 look;  // direção do olhar, no espaço do corpo
      uniform float uTime; uniform float uSway;
      varying vec3 vColor, vAccent, vNormal, vWorld, vLocal; varying float vSkin, vMenace;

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
        vColor = color; vAccent = accent; vSkin = skin; vMenace = mood.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor, vAccent, vNormal, vWorld, vLocal; varying float vSkin, vMenace;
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
        if (vSkin > 1.5) mark = spots(vLocal.xy * 3.4);
        else if (vSkin > 0.5) mark = smoothstep(-0.12, 0.12, sin(vLocal.x * 8.0 + cos(vLocal.y * 4.5) * 0.9));
        mark *= smoothstep(-0.05, 0.25, vLocal.z);
        vec3 col = wet(mix(vColor, vAccent, mark), n, view, 1.0);
        float rim = smoothstep(0.62, 0.3, dot(n, view));
        col = mix(col, vec3(0.05, 0.03, 0.09), rim * vMenace * 0.92);
        gl_FragColor = vec4(murk(col, vWorld), 1.0);
      }`,
  })

/** Algas, pedras, plantas e formas do fundo: esferas moles. Só a comida tem listras. */
export const blobMaterial = (gloss: number, stripes: number) =>
  new ShaderMaterial({
    uniforms: { ...shared, uGloss: { value: gloss }, uStripes: { value: stripes } },
    vertexShader: /* glsl */ `
      attribute vec3 tint; attribute vec3 tint2; attribute float phase;
      uniform float uTime; uniform float uSway;
      varying vec3 vA, vB, vNormal, vWorld, vLocal;
      void main() {
        vec3 p = position;
        p *= 1.0 + 0.06 * sin(uTime * 1.7 + phase + position.y * 4.0) * uSway;
        mat4 m = modelMatrix * instanceMatrix;
        vec4 world = m * vec4(p, 1.0);
        world.xy += vec2(sin(uTime * 0.5 + phase), cos(uTime * 0.43 + phase)) * 0.05 * uSway;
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
        vec3 col = wet(mix(vA, vB, mix(0.25 + 0.35 * vLocal.y, band * 0.6, uStripes)), normalize(vNormal), normalize(cameraPosition - vWorld), uGloss);
        gl_FragColor = vec4(murk(col, vWorld), 1.0);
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
