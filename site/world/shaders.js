// All the paint. Every layer of the world is a flat painting plus "light maps";
// these shaders mix them with the outfit's colours, so one painting can be any hour of the day.

const HEAD = `#version 300 es
precision highp float;
`;

// One rectangle, placed in screen units (1 = the height of the window).
export const QUAD_VS = `#version 300 es
in vec2 p;
uniform vec4 box;      // x, y, width, height (clip space)
uniform vec4 uvBox;    // u, v, du, dv
uniform vec3 spin;     // cos, sin, aspect fix
uniform vec2 pivot;
out vec2 uv; out vec2 q;
void main(){
  q = p;
  uv = uvBox.xy + p * uvBox.zw;
  vec2 d = (p - pivot) * box.zw;
  d.x *= spin.z;
  d = vec2(d.x * spin.x - d.y * spin.y, d.x * spin.y + d.y * spin.x);
  d.x /= spin.z;
  gl_Position = vec4(box.xy + pivot * box.zw + d, 0., 1.);
}`;

export const SKY_FS = HEAD + `
in vec2 q; out vec4 o;
uniform sampler2D noise, grain;
uniform vec3 top, mid, low, glare;
uniform vec4 sun;      // x, y, disc size, strength
uniform vec4 moon;     // x, y, size, strength
uniform float aspect, time, stars, lift, streaks, shoot;
vec4 N(vec2 p){ return texture(noise, p); }
float star(vec2 p, float cell, float cut){
  vec2 g = p * cell, i = floor(g), f = fract(g) - .5;
  vec4 r = texelFetch(grain, ivec2(mod(i, 256.)), 0);
  if (r.r < cut) return 0.;
  vec2 c = (r.gb - .5) * .7;
  float tw = .65 + .35 * sin(time * (1. + r.a * 2.5) + r.b * 40.);
  return smoothstep(.13, .0, length(f - c)) * tw * (.25 + .75 * (r.r - cut) / (1. - cut));
}
void main(){
  vec2 p = vec2((q.x - .5) * aspect, q.y);
  float y = q.y + lift * .22;
  float wob = (N(vec2(p.x * .11, q.y * .32)).r - .5) * .05;
  vec3 c = mix(low, mid, smoothstep(.16, .60, y + wob));
  c = mix(c, top, smoothstep(.46, 1.08, y + wob));
  // broad brush marks
  float br = N(vec2(p.x * .33 + .2, q.y * 1.1)).g * .6 + N(vec2(p.x * .9, q.y * 3.1)).b * .4;
  c *= 1. + (br - .5) * .07;
  // high thin cloud
  float ci = N(vec2(p.x * .13 + time * .0009, q.y * .85 + p.x * .06)).r * .62 + N(vec2(p.x * .42 - time * .0012, q.y * 2.6)).g * .38;
  ci = smoothstep(.60, .86, ci) * smoothstep(.30, .70, q.y) * streaks;
  c = mix(c, mix(low, vec3(1.), .35), ci * .55);
  if (stars > .01){
    float s = star(p + 3.1, 22., .80) + star(p * 1.03 + 9.7, 41., .78) * .7 + star(p + 17.3, 74., .72) * .42;
    float band = smoothstep(.20, .0, abs(p.y - .62 - p.x * .42 + (N(p * .24).r - .5) * .22));
    s += star(p + 31., 118., .62) * band * .55;
    c += (vec3(.80, .88, 1.) * s * 1.25 + mix(vec3(.14, .13, .36), vec3(.30, .18, .34), N(p * .5).g) * band * (.35 + .6 * N(p * 1.7).r) * .42) * stars * smoothstep(.22, .55, q.y);
    if (shoot > 0. && shoot < 1.){
      vec2 a = vec2(aspect * .18, .94) + vec2(-.62, -.24) * shoot, d = p - a, dir = normalize(vec2(.62, .24));
      float al = dot(d, dir), ac = abs(dot(d, vec2(-dir.y, dir.x)));
      c += vec3(1., .98, .9) * smoothstep(.0028, .0, ac) * smoothstep(.20, .0, al) * step(0., al) * sin(shoot * 3.1416) * stars;
    }
  }
  if (moon.w > .01){
    float d = length(p - moon.xy);
    float disc = smoothstep(moon.z, moon.z * .94, d);
    float sea = smoothstep(.42, .62, N((p - moon.xy) * 3.4 + .37).r);
    c = mix(c, mix(vec3(1., .98, .90), vec3(.86, .87, .90), sea), disc * moon.w);
    c += vec3(.62, .70, 1.) * (exp(-d * 9.) * .34 + exp(-d * 2.6) * .13) * moon.w * (1. - disc);
  }
  if (sun.w > .01){
    float d = length(p - sun.xy);
    c += glare * (exp(-d * 2.4) * .55 + exp(-d * 9.) * .75) * sun.w;
    c = mix(c, vec3(1., .985, .90), smoothstep(sun.z, sun.z * .9, d) * min(1., sun.w * 1.6));
  }
  c += (texelFetch(grain, ivec2(mod(gl_FragCoord.xy, 256.)), 0).r - .5) / 110.;
  o = vec4(c, 1.);
}`;

export const CLOUD_FS = HEAD + `
in vec2 uv; in vec2 q; out vec4 o;
uniform sampler2D map, noise;
uniform vec3 lit, shade, deep, haze;
uniform float golden, time, seed, alpha, base, still, night;
void main(){
  vec2 w = (texture(noise, uv * .55 + vec2(time * .0021, seed)).rg - .5) * .020 + (texture(noise, uv * 2.1 - vec2(time * .0034, seed)).gb - .5) * .007;
  vec4 c = texture(map, uv + w * still * smoothstep(.0, .25, q.y));
  if (c.a < .004) discard;
  float v = mix(c.r, c.g, golden) + (texture(noise, uv * 3.7 + seed).r - .5) * .055;
  vec3 k = mix(deep, shade, smoothstep(.26, .46, v));
  k = mix(k, lit, smoothstep(.45, .70, v));
  k += lit * smoothstep(.72, .95, v) * .06;
  k = mix(k, haze, smoothstep(.62, .0, q.y) * base);
  float a = c.a * alpha;
  o = vec4(k * a, a);
}`;

// Town, terrace, train, laundry: paint (A) x light (L) + lamps (G)
export const GROUND_FS = HEAD + `
in vec2 uv; in vec2 q; out vec4 o;
uniform sampler2D A, L, G, grain;
uniform vec3 sun, shadow, fogC, lamp, party;
uniform float golden, night, fog, partyOn, time, sway, hasG, wet, lampAll;
void main(){
  vec2 t = uv;
  if (sway > 0.){
    float drop = clamp((.93 - q.y) / .9, 0., 1.);
    float gust = .6 + .4 * sin(time * .37);
    t.x += (sin(time * 1.55 + q.x * 11.) * .55 + sin(time * 2.7 + q.x * 23. + q.y * 4.) * .25 + .45) * drop * drop * sway * gust;
    t.y += sin(time * 1.9 + q.x * 14.) * drop * drop * sway * .30;
  }
  vec4 a = texture(A, t);
  if (a.a < .004) discard;
  vec3 l = texture(L, t).rgb;
  float d = smoothstep(.10, .34, mix(l.r, l.g, golden));
  vec3 c = a.rgb * mix(shadow * (.52 + .58 * l.b), sun * (.80 + .20 * l.b), d);
  c = mix(c, c * .78 + shadow * .10, wet);
  c = mix(c, fogC, fog * smoothstep(.0, 1., .35 + .65 * q.y));
  if (hasG > 0.){
    vec3 g = texture(G, t).rgb;
    float on = smoothstep(g.r - .02, g.r + .05, night * 1.02) * step(.05, g.r);
    if (lampAll > 0.) on = step(.05, g.r) * smoothstep(.15, .45, night);
    c = mix(c, lamp * 1.12, on * .94);
    c += lamp * g.g * smoothstep(.25, .9, night) * .62 * (1. - on);
    float bulb = texelFetch(grain, ivec2(uv * vec2(150., 40.)), 0).r;
    c += party * g.b * partyOn * mix(.86, .62 + .38 * sin(time * 2.6 + bulb * 40.), smoothstep(.55, .9, g.b));
  }
  o = vec4(c * a.a, a.a);
}`;

export const FAR_FS = HEAD + `
in vec2 uv; in vec2 q; out vec4 o;
uniform sampler2D A;
uniform vec3 lit, shade, haze, lamp;
uniform float golden, night, fog;
void main(){
  vec4 a = texture(A, uv);
  if (a.a < .004) discard;
  vec3 c = mix(shade, lit, mix(a.r, a.g, golden));
  c = mix(c, haze, clamp(smoothstep(.62, .12, q.y) * .55 + fog, 0., 1.));
  c = mix(c, lamp, smoothstep(a.b - .02, a.b + .06, night) * step(.08, a.b) * .80 * (1. - fog * .6));
  o = vec4(c * a.a, a.a);
}`;

// The student, the cat, the crows, the kite, the lanterns
export const SPRITE_FS = HEAD + `
in vec2 uv; in vec2 q; out vec4 o;
uniform sampler2D A, B;
uniform vec3 amb, rim;
uniform vec4 rimDir;   // dx, dy, strength, -
uniform float alpha, wipe, breeze, time, glow;
void main(){
  vec2 t = uv;
  if (breeze > 0.){
    float hair = smoothstep(.70, .84, q.y) * smoothstep(.30, .75, q.x);
    float hem = smoothstep(.60, .50, q.y) * smoothstep(.36, .44, q.y) * smoothstep(.25, .75, q.x);
    t.x += (sin(time * 2.3 + q.y * 9.) * .5 + sin(time * 3.9 + q.x * 7.) * .3) * (hair * .016 + hem * .012) * breeze;
    t.y += sin(time * 2.0 + q.x * 8.) * hair * .005 * breeze;
  }
  vec4 a = texture(A, t);
  float line = 0.;
  if (wipe < 1.){
    float edge = wipe * 1.25 - .12 + .02 * sin(q.x * 26. + time * 8.);
    a = mix(texture(B, t), a, step(q.y, edge));
    line = smoothstep(.055, .0, abs(q.y - edge));
  }
  if (a.a < .004) discard;
  vec3 c = a.rgb * mix(amb, vec3(1.), glow);
  float r = clamp(a.a - texture(A, t + rimDir.xy).a, 0., 1.);
  c = mix(c, rim, r * rimDir.z);
  c = mix(c, vec3(1., .97, .80), line * .9);
  o = vec4(c * a.a, a.a) * alpha;
}`;

export const TITLE_FS = HEAD + `
in vec2 uv; in vec2 q; out vec4 o;
uniform sampler2D A;
uniform vec3 face, foot, shadowC;
uniform float alpha;
void main(){
  float a = texture(A, uv).r;
  float s = textureLod(A, uv + vec2(-.003, -.006), 2.7).r * .45 + textureLod(A, uv + vec2(-.006, -.012), 4.2).r * .5 + textureLod(A, uv, 5.4).r * .35; // keeps the name readable over white cloud
  vec3 c = mix(foot, face, smoothstep(.05, .45, q.y));
  float k = a + (1. - a) * clamp(s, 0., 1.) * .74;
  o = vec4(c * a + shadowC * (k - a), k) * alpha;
}`;

export const RAIN_FS = HEAD + `
in vec2 q; out vec4 o;
uniform sampler2D noise;
uniform vec3 tint;
uniform float time, amount, aspect;
float layer(vec2 p, float cols, float speed, float len, float k){
  p.x += p.y * .16;
  float x = p.x * cols, i = floor(x);
  vec4 r = texelFetch(noise, ivec2(mod(vec2(i, k * 37.), 256.)), 0);
  float y = fract(p.y * (.55 + .25 * r.g) + time * speed * (.8 + .4 * r.b) + r.r);
  float w = abs(fract(x) - .2 - .6 * r.a);
  return smoothstep(.16, .0, w) * smoothstep(0., len * .15, y) * smoothstep(len, len * .4, y) * step(.35, r.g);
}
void main(){
  vec2 p = vec2((q.x - .5) * aspect, q.y);
  float a = layer(p, 58., 2.3, .16, 1.) * .52 + layer(p + 4.3, 104., 1.8, .10, 2.) * .34 + layer(p + 8.1, 172., 1.4, .07, 3.) * .20;
  a *= amount;
  o = vec4(tint * a, a);
}`;

export const MIST_FS = HEAD + `
in vec2 q; out vec4 o;
uniform sampler2D noise;
uniform vec3 tint;
uniform float time, amount, aspect, seed;
void main(){
  vec2 p = vec2((q.x - .5) * aspect, q.y);
  float n = texture(noise, vec2(p.x * .10 + time * .0036 + seed, q.y * .16)).r * .6 + texture(noise, vec2(p.x * .26 - time * .005, q.y * .45 + seed)).g * .4;
  float a = smoothstep(.0, .35, q.y) * smoothstep(1., .45, q.y) * smoothstep(.34, .72, n) * amount;
  o = vec4(tint * a, a);
}`;

export const GLARE_FS = HEAD + `
in vec2 q; out vec4 o;
uniform vec3 glare; uniform vec4 sun; uniform float aspect;
void main(){
  vec2 p = vec2((q.x - .5) * aspect, q.y);
  vec2 d = p - sun.xy; float r = length(d);
  float g = exp(-r * 3.1) * .55 + exp(-r * 1.15) * .16;
  // lens ghosts on the line through the middle of the frame
  vec2 c = vec2(0., .5) - sun.xy;
  g += smoothstep(.052, .046, length(p - sun.xy - c * 1.25)) * .07;
  g += smoothstep(.022, .018, length(p - sun.xy - c * 1.58)) * .10;
  g += smoothstep(.095, .088, length(p - sun.xy - c * 1.92)) * .045;
  o = vec4(glare * g * sun.w, 0.);
}`;

// Wires and the kite string: ribbons that keep a constant width in pixels
export const LINE_VS = `#version 300 es
in vec4 a;             // u, v, side, t
uniform vec4 cam;      // offset x, offset y, zoom, aspect
uniform vec2 px;       // width in units, time
in vec2 n;
out float side; out float along;
void main(){
  float s = sin(3.1416 * a.w);
  vec2 p = a.xy + vec2(0., s * sin(px.y * .9 + a.x * 3.) * .0035);
  p = (p * cam.z + cam.xy) + n * a.z * px.x;
  side = a.z; along = a.w;
  gl_Position = vec4(p.x / (cam.w * .5), p.y * 2. - 1., 0., 1.);
}`;
export const LINE_FS = HEAD + `
in float side; in float along; out vec4 o;
uniform vec4 ink;
void main(){ float a = smoothstep(1., .35, abs(side)) * ink.a; o = vec4(ink.rgb * a, a); }`;

export const SPARK_VS = `#version 300 es
in vec4 a; in vec4 c;  // x, y, size, softness / colour
out vec4 k; out float soft;
uniform vec2 view;     // aspect, height in px
void main(){ k = c; soft = a.w; gl_Position = vec4(a.x / (view.x * .5), a.y * 2. - 1., 0., 1.); gl_PointSize = max(1., a.z * view.y); }`;
export const SPARK_FS = HEAD + `
in vec4 k; in float soft; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = mix(smoothstep(1., .55, d), exp(-d * d * 4.) * smoothstep(1., .7, d), soft) * k.a; o = vec4(k.rgb * a, a * (1. - soft * .8)); }`;
