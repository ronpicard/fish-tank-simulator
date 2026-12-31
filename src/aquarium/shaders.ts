// The scenery works in display colours, the same space as the photograph.
export const waterChunk = /* glsl */ `
  uniform float uTime;
  uniform float uMood;
  uniform float uLight;
  vec3 tankLight(vec3 color) {
    vec3 dusk = color * vec3(1.10, 0.86, 0.71);
    vec3 night = color * vec3(0.24, 0.41, 0.77);
    vec3 lit = mix(color, dusk, clamp(uMood, 0.0, 1.0));
    lit = mix(lit, night, clamp(uMood - 1.0, 0.0, 1.0));
    return lit * uLight;
  }
  /** Under moonlight the coral pigments glow, as they do beneath blue aquarium lamps. */
  vec3 coralGlow(vec3 color) {
    float high = max(color.r, max(color.g, color.b)), low = min(color.r, min(color.g, color.b));
    float vivid = smoothstep(0.16, 0.50, high - low);
    return pow(color, vec3(0.9)) * vec3(0.85, 1.05, 0.8) * vivid * 1.05 * clamp(uMood - 1.0, 0.0, 1.0);
  }
  float caustics(vec2 p) {
    float t = uTime * 0.42;
    p = mod(p, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    for (int n = 0; n < 3; n++) {
      float s = t * (1.0 - 3.0 / float(n + 1));
      i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + s) / 0.006), p.y / (cos(i.y + s) / 0.006)));
    }
    c = 1.17 - pow(c / 3.0, 1.4);
    return clamp(pow(abs(c), 8.0), 0.0, 1.0);
  }
  float shafts(vec2 p) {
    float a = sin(p.x * 7.0 + p.y * 2.2 + uTime * 0.21) + sin(p.x * 13.0 + p.y * 3.1 - uTime * 0.16) * 0.7 + sin(p.x * 23.0 + p.y * 4.4 + uTime * 0.27) * 0.35;
    return smoothstep(0.25, 2.0, a);
  }
`

/** Soft corals in the photograph, as centre, reach and base height in photograph pixels. */
export const swayChunk = /* glsl */ `
  vec2 swayAt(vec2 px, vec2 center, vec2 reach, float phase) {
    vec2 d = (px - center) / reach;
    float inside = 1.0 - smoothstep(0.55, 1.05, length(d));
    float lift = smoothstep(0.75, -0.8, d.y);
    float wave = sin(uTime * 1.05 + phase + px.x * 0.018 + px.y * 0.012) + 0.5 * sin(uTime * 1.7 + phase * 2.0 - px.x * 0.031);
    return vec2(wave * 3.1, cos(uTime * 1.3 + phase + px.x * 0.05) * 0.9) * inside * lift;
  }
  vec2 sway(vec2 px) {
    vec2 o = swayAt(px, vec2(388.0, 462.0), vec2(98.0, 72.0), 0.0);
    o += swayAt(px, vec2(541.0, 482.0), vec2(38.0, 38.0), 1.9);
    o += swayAt(px, vec2(494.0, 532.0), vec2(52.0, 40.0), 3.1) * 0.7;
    o += swayAt(px, vec2(630.0, 582.0), vec2(96.0, 72.0), 4.4);
    o += swayAt(px, vec2(1000.0, 610.0), vec2(44.0, 34.0), 2.6) * 0.6;
    o += swayAt(px, vec2(1258.0, 476.0), vec2(78.0, 56.0), 5.2) * 0.8;
    o += swayAt(px, vec2(1354.0, 572.0), vec2(76.0, 58.0), 0.9);
    return o;
  }
`

export const planeVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/** The photographed room and tank. Outside the picture its edges simply continue. */
export const photoFragment = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uSurfaceTime;
  uniform vec3 uDrop;
  varying vec2 vUv;
  ${waterChunk}
  ${swayChunk}
  void main() {
    vec2 uv = clamp(vUv, vec2(0.002), vec2(0.998));
    float beyond = length(max(abs(vUv - 0.5) - 0.5, 0.0));
    float water = smoothstep(0.085, 0.095, uv.x) * (1.0 - smoothstep(0.906, 0.917, uv.x));
    water *= smoothstep(0.176, 0.189, uv.y) * (1.0 - smoothstep(0.834, 0.849, uv.y));
    float surface = exp(-pow((uv.y - 0.846) * 115.0, 2.0));
    float drop = exp(-pow(abs(abs(uv.x - uDrop.x) - uDrop.y * 0.05) * 60.0, 2.0)) * exp(-uDrop.y * 1.3);
    uv.y += (sin(uv.x * 76.0 - uSurfaceTime * 4.0) * 0.0015 + sin(uv.x * 260.0) * drop * 0.004) * surface;
    vec2 px = vec2(uv.x * 1672.0, (1.0 - uv.y) * 941.0);
    uv += sway(px) * vec2(1.0 / 1672.0, 1.0 / 941.0);
    vec3 color = texture2D(uTexture, uv).rgb;
    vec3 inside = tankLight(color) + coralGlow(color);
    // Moving light: beams through open water, a bright net over sand and rock.
    float lit = max(color.r, max(color.g, color.b));
    float day = 1.0 - 0.72 * clamp(uMood - 1.0, 0.0, 1.0);
    vec2 floorAt = vec2(uv.x * 20.0, (px.y - 560.0) / 941.0 * 46.0);
    inside += inside * caustics(floorAt) * smoothstep(430.0, 640.0, px.y) * smoothstep(0.12, 0.42, lit) * 0.75 * day;
    float open = 1.0 - smoothstep(0.16, 0.34, color.r);
    inside += vec3(0.055, 0.10, 0.12) * shafts(vec2((uv.x - 0.5) * 2.4 + (uv.x - 0.5) * (0.85 - uv.y) * 0.7, uv.y)) * smoothstep(0.30, 0.86, uv.y) * open * uLight * day;
    color = mix(color, inside, water);
    color *= exp(-beyond * 5.5);
    gl_FragColor = vec4(color, 1.0);
  }
`

/** Cut-out reef. It writes depth, so fish can pass both behind and in front of it. */
export const reefFragment = /* glsl */ `
  uniform sampler2D uTexture;
  uniform vec4 uPiece;
  uniform vec4 uSource;
  uniform float uHaze;
  uniform vec3 uWater;
  uniform float uCut;
  varying vec2 vUv;
  varying vec3 vWorld;
  ${waterChunk}
  ${swayChunk}
  void main() {
    vec2 uv = uPiece.xy + vUv * uPiece.zw;
    vec2 px = vec2(uSource.x + uv.x * uSource.z, uSource.y + (1.0 - uv.y) * uSource.w);
    uv += sway(px) / uSource.zw;
    vec4 texel = texture2D(uTexture, uv);
    if (uCut < 0.4) {
      // Bed the photographed base into the drawn sand instead of ending on a straight edge.
      float side = smoothstep(0.0, 0.07, min(vUv.x, 1.0 - vUv.x));
      float ragged = sin(vUv.x * 61.0) * 0.012 + sin(vUv.x * 143.0) * 0.007;
      texel.a *= smoothstep(0.045, 0.125, vUv.y + ragged) * mix(side, 1.0, smoothstep(0.12, 0.30, vUv.y));
    }
    if (texel.a < uCut) discard;
    vec3 color = tankLight(texel.rgb) + coralGlow(texel.rgb);
    float day = 1.0 - 0.72 * clamp(uMood - 1.0, 0.0, 1.0);
    color += color * caustics(vWorld.xy * vec2(5.0, 7.0)) * 0.8 * day * smoothstep(0.10, 0.45, texel.r);
    // Distance fades into blue, keeping the back of the reef behind the front.
    color = mix(color, tankLight(uWater), uHaze);
    gl_FragColor = vec4(color, texel.a);
  }
`

/** Open water of the tall tank, matched to the photograph from surface to sand. */
export const waterFragment = /* glsl */ `
  uniform float uAspect;
  varying vec2 vUv;
  ${waterChunk}
  void main() {
    float y = vUv.y;
    vec3 color = mix(vec3(0.052, 0.160, 0.235), vec3(0.028, 0.128, 0.225), smoothstep(0.10, 0.36, y));
    color = mix(color, vec3(0.040, 0.190, 0.335), smoothstep(0.35, 0.74, y));
    color = mix(color, vec3(0.085, 0.300, 0.470), smoothstep(0.70, 0.96, y));
    vec2 q = vec2((vUv.x - 0.5) * uAspect, y);
    color *= 1.0 - dot(q, vec2(q.x, 0.0)) * 1.5;
    color = tankLight(color);
    float day = 1.0 - 0.66 * clamp(uMood - 1.0, 0.0, 1.0);
    float beam = shafts(vec2(q.x * (1.9 - y * 0.75) + 0.1, y * 0.8));
    vec3 tint = mix(vec3(0.13, 0.26, 0.30), vec3(0.30, 0.21, 0.13), clamp(uMood, 0.0, 1.0) * (1.0 - clamp(uMood - 1.0, 0.0, 1.0)));
    color += tint * beam * smoothstep(0.18, 0.95, y) * uLight * day;
    // Break up banding on dark gradients.
    color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(color, 1.0);
  }
`

export const sandFragment = /* glsl */ `
  uniform vec3 uWater;
  uniform vec4 uShade[4];
  varying vec3 vWorld;
  ${waterChunk}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
  }
  void main() {
    vec2 p = vWorld.xz;
    float grain = noise(p * vec2(150.0, 95.0)) * 0.6 + noise(p * vec2(330.0, 210.0)) * 0.4;
    float dunes = noise(p * vec2(3.2, 6.0)) * 0.6 + noise(p * vec2(9.0, 19.0)) * 0.4;
    vec3 color = vec3(0.74, 0.785, 0.86) * (0.80 + dunes * 0.26 + (grain - 0.5) * 0.30);
    for (int i = 0; i < 4; i++) {
      vec2 d = (p - uShade[i].xy) / uShade[i].zw;
      color *= 1.0 - 0.62 * (1.0 - smoothstep(0.35, 1.35, length(d)));
    }
    color = tankLight(color);
    float day = 1.0 - 0.7 * clamp(uMood - 1.0, 0.0, 1.0);
    color += color * caustics(p * vec2(4.6, 4.2)) * 0.85 * day;
    color = mix(color, tankLight(uWater), smoothstep(-0.3, -2.3, vWorld.z) * 0.80);
    color *= mix(0.72, 1.0, smoothstep(0.62, 0.30, vWorld.z));
    gl_FragColor = vec4(color, 1.0);
  }
`
/** The cut edge of the sand bed, pressed against the front glass. */
export const sandFaceFragment = /* glsl */ `
  varying vec3 vWorld;
  varying vec2 vUv;
  ${waterChunk}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
  }
  void main() {
    float grain = noise(vWorld.xy * vec2(190.0, 230.0)) * 0.6 + noise(vWorld.xy * vec2(75.0, 95.0)) * 0.4;
    vec3 color = mix(vec3(0.13, 0.16, 0.20), vec3(0.42, 0.45, 0.50), smoothstep(0.2, 1.0, vUv.y)) * (0.45 + grain * 1.05);
    gl_FragColor = vec4(tankLight(color), 1.0);
  }
`

/** The underside of the water surface, looking up from inside the tank. */
export const surfaceFragment = /* glsl */ `
  uniform vec3 uDrop;
  uniform vec3 uWater;
  varying vec3 vWorld;
  ${waterChunk}
  void main() {
    vec2 p = vWorld.xz;
    float t = uTime * 1.5;
    float ring = length(p - vec2(uDrop.x, uDrop.z)) - uDrop.y * 0.42;
    float splash = exp(-ring * ring * 60.0) * exp(-uDrop.y * 1.1);
    float wave = sin(p.x * 9.0 + t + sin(p.y * 6.0 - t * 0.6) * 1.6) + sin(p.y * 15.0 - t * 1.2 + sin(p.x * 5.0 + t * 0.4) * 2.0) + splash * 4.0;
    float glint = pow(clamp(wave * 0.25 + 0.5, 0.0, 1.0), 5.0);
    float lamp = exp(-dot(p - vec2(0.0, -0.5), p - vec2(0.0, -0.5)) * 1.1);
    vec3 color = vec3(0.075, 0.26, 0.40) + vec3(0.42, 0.62, 0.70) * glint * (0.34 + lamp * 0.8) + vec3(0.10, 0.18, 0.22) * lamp;
    color = tankLight(color);
    float far = smoothstep(0.2, -2.2, vWorld.z);
    gl_FragColor = vec4(color, 1.0 - far * 0.94);
  }
`
/** Air above the waterline: a dim glow from the lamp and the bright meniscus. */
export const airFragment = /* glsl */ `
  uniform float uSurfaceTime;
  uniform float uSurface;
  varying vec3 vWorld;
  ${waterChunk}
  void main() {
    float line = uSurface + sin(vWorld.x * 11.0 - uSurfaceTime * 2.6) * 0.006 + sin(vWorld.x * 27.0 + uSurfaceTime * 1.9) * 0.003;
    float above = vWorld.y - line;
    if (above < -0.012) discard;
    vec3 night = vec3(0.10, 0.17, 0.34), warm = vec3(0.92, 0.66, 0.44), cool = vec3(0.60, 0.79, 0.93);
    vec3 lamp = mix(mix(cool, warm, clamp(uMood, 0.0, 1.0)), night, clamp(uMood - 1.0, 0.0, 1.0));
    float glow = exp(-vWorld.x * vWorld.x * 1.6);
    vec3 color = vec3(0.045, 0.058, 0.072) + lamp * glow * (0.20 + 0.16 * smoothstep(0.0, 0.3, above));
    float edge = exp(-pow(above / 0.009, 2.0));
    color += lamp * edge * 0.75;
    gl_FragColor = vec4(color * uLight, smoothstep(-0.012, -0.004, above));
  }
`

export const plantVertex = /* glsl */ `
  uniform float uFlow;
  uniform vec4 uLure;
  attribute vec4 aRoot;
  attribute vec4 aShape;
  varying vec2 vUv;
  varying float vShade;
  varying float vDepth;
  varying float vKind;
  uniform float uTime;
  void main() {
    vUv = uv;
    float t = uv.y, phase = aRoot.w, tall = aShape.x;
    float bend = t * t;
    vec3 p = vec3(aRoot.x, aRoot.y + t * tall, aRoot.z);
    float slow = sin(uTime * 0.75 + phase + aRoot.x * 1.8 - t * 1.6);
    float quick = sin(uTime * 1.6 + phase * 1.7 - t * 3.4);
    p.x += (slow * 0.13 + quick * 0.035 * t + 0.10 * uFlow + aShape.z) * bend * tall * (0.35 + uFlow * 0.55);
    p.z += cos(uTime * 0.6 + phase) * bend * tall * 0.05;
    p.y -= bend * abs(slow) * 0.03 * tall;
    // Blades lean away from a finger on the glass.
    vec2 away = p.xy - uLure.xy;
    p.x += sign(away.x + 0.001) * exp(-dot(away, away) * 9.0) * uLure.w * 0.16 * t;
    float taper = aShape.w > 0.5 ? 1.0 : smoothstep(0.0, 0.10, t) * (1.0 - pow(t, 5.0)) * 0.75 + 0.25 * (1.0 - t);
    float turn = 0.75 + 0.25 * sin(phase * 3.0 + t * 2.2 + uTime * 0.3);
    p.x += position.x * aShape.y * taper * turn;
    vShade = fract(phase * 1.618);
    vDepth = p.z;
    vKind = aShape.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`
export const plantFragment = /* glsl */ `
  uniform vec3 uWater;
  varying vec2 vUv;
  varying float vShade;
  varying float vDepth;
  varying float vKind;
  ${waterChunk}
  void main() {
    float x = vUv.x * 2.0 - 1.0, t = vUv.y;
    vec3 low = vec3(0.045, 0.125, 0.085), high = mix(vec3(0.24, 0.50, 0.20), vec3(0.42, 0.56, 0.20), vShade);
    float light = smoothstep(0.0, 0.9, t);
    if (vKind > 1.5) { low = vec3(0.11, 0.035, 0.06); high = mix(vec3(0.40, 0.13, 0.20), vec3(0.47, 0.20, 0.17), vShade); }
    if (vKind > 0.5 && vKind < 1.5) { low = vec3(0.04, 0.10, 0.06); high = mix(vec3(0.20, 0.40, 0.14), vec3(0.30, 0.46, 0.17), vShade); }
    if (vKind > 0.5) {
      // Feathery fronds: a midrib with rows of leaflets.
      float reach = pow(sin(clamp(t * 1.06 - 0.06, 0.0, 1.0) * 3.14159), 0.6);
      float row = fract(t * 26.0 - abs(x) * 1.7);
      float leaflet = step(abs(x), reach) * step(abs(row - 0.5), 0.36 * (1.0 - abs(x) * 0.55));
      if (leaflet < 0.5 && abs(x) > 0.07) discard;
      light *= 0.82 + 0.18 * (1.0 - abs(row - 0.5) * 2.0);
    } else {
      light *= 0.80 + 0.20 * smoothstep(0.0, 0.5, abs(x)) - 0.12 * step(0.86, abs(x));
    }
    vec3 color = tankLight(mix(low, high, light));
    float day = 1.0 - 0.72 * clamp(uMood - 1.0, 0.0, 1.0);
    color += color * caustics(vec2(vShade * 4.0 + x * 0.3, t * 6.0)) * 0.9 * day;
    color = mix(color, tankLight(uWater), smoothstep(0.1, -2.1, vDepth) * 0.72);
    gl_FragColor = vec4(color, 1.0);
  }
`

/** Bubbles rise from the rocks and the filter; specks drift through the light. */
export const bubbleVertex = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uSurface;
  attribute vec4 aSeed;
  varying float vAlpha;
  varying float vSpeck;
  void main() {
    vec3 p = position;
    vSpeck = step(0.5, aSeed.w);
    float size;
    if (vSpeck > 0.5) {
      p.x += sin(uTime * 0.09 + aSeed.x * 40.0) * 0.22;
      p.y += sin(uTime * 0.07 + aSeed.y * 40.0) * 0.16;
      vAlpha = 0.20 + 0.16 * sin(uTime * 0.5 + aSeed.x * 60.0);
      size = 0.008 + aSeed.z * 0.006;
    } else {
      float travel = fract(uTime * (0.10 + aSeed.z * 0.05) + aSeed.x);
      p.x += sin(travel * 19.0 + aSeed.y * 6.3) * 0.016 + (aSeed.y - 0.5) * 0.05 * travel;
      p.y = mix(position.y, uSurface, travel);
      vAlpha = smoothstep(0.0, 0.06, travel) * (1.0 - smoothstep(0.93, 1.0, travel)) * 0.55;
      size = (0.014 + aSeed.z * 0.022) * (0.8 + travel * 0.5);
    }
    vec4 view = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = max(1.5, size * uScale / -view.z);
  }
`
export const bubbleFragment = /* glsl */ `
  uniform float uLight;
  uniform float uMood;
  varying float vAlpha;
  varying float vSpeck;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q);
    float rim = smoothstep(0.22, 0.42, d) * (1.0 - smoothstep(0.44, 0.5, d));
    float shine = 1.0 - smoothstep(0.03, 0.12, length(q - vec2(-0.14, -0.16)));
    float shape = mix(rim * 0.7 + shine, 1.0 - smoothstep(0.1, 0.5, d), vSpeck);
    float night = clamp(uMood - 1.0, 0.0, 1.0);
    gl_FragColor = vec4(vec3(0.78, 0.90, 0.95), shape * vAlpha * (1.0 - night * 0.55) * min(1.0, uLight));
  }
`
