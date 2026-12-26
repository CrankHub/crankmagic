/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
 * THE LAND THE BOARDS LIE ON (ROB-681; Rob, 2026-12-21: "instead of a table on a canvas, there is no table, and the
 * canvas is a landscape that all the cards sit on, and the landscape, the entire landscape itself goes at this tilt";
 * "a stream that is running through the canvas 80% up to the canvas ... That stream has movement to it. Imagine little
 * trees along the edges and the sides on the canvas that blow slightly with the breeze periodically"; 2026-12-22: "an
 * enjoyable, open play surface screenwide").
 * A landscape is a background of the 3D view with no table and no room behind it: a meadow, a stream between the other
 * players' boards and yours, trees that stand up, lean in gusts and cast shadows that lean with them, cloud shadows that
 * drift, motes in the air. It is drawn by the engine the stage already loads, on the stage's own canvas, under the
 * stage's own camera, so it tilts, zooms and pans with the boards. Everything here is drawn from code: no picture or
 * model file is loaded. The boards and cards stay page elements, above the canvas (crankmagic-stage.js).
 * Measured before it was built (docs/play-overhaul/ROB-671-BOARD-UPDATE.md, section 6): 60 frames a second on a
 * laptop's built-in graphics chip with little to spare; 3 a second where the browser draws without a graphics card,
 * which is why crankmagic-stage.js offers a landscape only where there is one.
 */
(function (root) {
  "use strict";
  const U = 50;                                  /* plane pixels to one engine unit (crankmagic-stage.js, paint) */
  const GX = 1300, GYF = 1400, GYN = 620;        /* how far the land runs past the boards' plane: sides, far, near */

  /* ------------------------------------------------------------------ shaders */
  /* landA is the plane (its width, the y of its resting center, the stream's y and its width, in plane pixels);
     landB.x the time in seconds and landB.y how much a plant sways. */
  const NOISE = `
    float ldH(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    float ldN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ldH(i),ldH(i+vec2(1.,0.)),f.x), mix(ldH(i+vec2(0.,1.)),ldH(i+vec2(1.,1.)),f.x), f.y); }
    float ldF(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*ldN(p); p=p*2.03+17.1; a*=.5; } return s; }
    float ldStream(float x){ float k=clamp(min(x+40., landA.x+40.-x)/260., 0., 1.); return landA.z+(7.+40.*(1.-k))*sin(x/240.+.6)+(1.-k)*26.*sin(x/95.); }
    vec2 ldPlane(vec3 P){ return vec2(P.x*50.+landA.x*.5, -P.z*50.+landA.y); }
    float ldCloud(vec2 p){ return 1.-.20*smoothstep(.44,.68, ldF(p/760.+vec2(landB.x*.024, landB.x*.009))); }`;
  const LAND = `${NOISE}
    vec3 ldLand(vec3 P){
      vec2 p=ldPlane(P);
      float foot=length(fwidth(p)), near=1.-smoothstep(1.3,3.2,foot);
      float big=ldF(p/430.), mid=ldF(p/95.+7.3), fine=ldN(p/2.3), blade=ldN(vec2(p.x/1.2,p.y/4.5)+3.);
      vec3 g=mix(vec3(.15,.30,.11), vec3(.32,.49,.18), smoothstep(.28,.66,big));
      g=mix(g, vec3(.46,.59,.23), smoothstep(.50,.72,mid)*.5);
      g=mix(g, vec3(.22,.34,.12), smoothstep(.50,.72,ldF(p/60.+41.))*.4);
      g=mix(g, vec3(.55,.56,.29), smoothstep(.64,.80,ldF(p/210.+91.))*.32);
      g*=mix(1., .78+.24*fine+.22*blade, near);
      vec2 c=floor(p/8.), f=fract(p/8.);
      float h=ldH(c+3.1), drift=smoothstep(.56,.68,ldF(p/150.+31.));
      vec2 o=vec2(ldH(c+11.7),ldH(c+23.9))*.6+.2;
      float bloom=(1.-smoothstep(1.2,2.3,length(f-o)*8.))*step(.62,h)*drift*near;
      vec3 fc=h>.9?vec3(.93,.62,.75):(h>.78?vec3(.97,.85,.36):vec3(.97,.96,.90));
      g=mix(g, fc, bloom*.92);
      float sd=abs(p.y-ldStream(p.x))-landA.w*.5+(ldN(p/13.)-.5)*7.;
      g=mix(g, g*vec3(.68,.80,.64), (1.-smoothstep(10.,46.,sd))*.75);
      vec3 sand=mix(vec3(.66,.60,.43), vec3(.52,.47,.34), ldN(p/3.1));
      sand=mix(sand, vec3(.44,.44,.43), step(.84,ldH(floor(p/3.5)))*.7*near);
      g=mix(g, sand, 1.-smoothstep(7.,15.,sd));
      g=mix(g, vec3(.33,.29,.21), 1.-smoothstep(-1.,5.,sd));
      g=mix(g, vec3(.20,.25,.22), 1.-smoothstep(-8.,-2.,sd));
      return g*1.14*ldCloud(p);
    }`;
  /* The wind, in a plant's own space: a gust that crosses the land every few seconds, a breeze between gusts, and a
     flutter at the leaves. The lean grows with the square of the height, so a trunk's foot stays where it stands. */
  const SWAY = `
    #ifdef INSTANCES
      vec3 ldO=world3.xyz; mat3 ldR=mat3(world0.xyz,world1.xyz,world2.xyz);
    #else
      vec3 ldO=vec3(0.); mat3 ldR=mat3(1.);
    #endif
    float ldS2=max(dot(ldR[0],ldR[0]),1e-6), ldS=sqrt(ldS2), ldHgt=max(positionUpdated.y,0.), ldT=landB.x;
    float ldGust=pow(max(sin(ldT*.9-ldO.x*.085+sin(ldO.z*.21)*.8),0.),3.);
    float ldBreeze=sin(ldT*1.9+ldO.x*.7+ldO.z*1.1)*.5+sin(ldT*3.1+ldO.z*1.7)*.3;
    float ldK=(.10+.95*ldGust+.16*ldBreeze)*landB.y*.085*ldS;
    vec3 ldW=vec3(1.,-.22,.28)*ldK*ldHgt*ldHgt;
    float ldFl=sin(ldT*7.+positionUpdated.x*11.+positionUpdated.z*9.+ldO.x*2.3)*.010*ldHgt*(.4+ldGust)*landB.y;
    positionUpdated+=(ldW*ldR)/ldS2+vec3(ldFl,0.,ldFl*.6);`;
  const WATER_V = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vP;
    void main(){ vec4 p=world*vec4(position,1.); vP=p.xyz; gl_Position=viewProjection*p; }`;
  const WATER_F = `precision highp float; varying vec3 vP;
    uniform vec4 landA; uniform vec4 landB; uniform vec3 eye; uniform vec3 sunDir; uniform vec3 stones[9];
    ${NOISE}
    float ldWave(vec2 q, float t, float prof){
      return ldF(vec2(q.x-t*52.*prof, q.y)/vec2(30.,10.))*.62 + ldF(vec2(q.x-t*31.*prof+31., q.y+17.)/vec2(13.,6.))*.38;
    }
    void main(){
      vec2 p=ldPlane(vP); float t=landB.x, hw=landA.w*.5;
      float across=(p.y-ldStream(p.x)), a=abs(across)/hw;
      vec2 fl=vec2(p.x, across);
      float prof=1.-a*a*.55;
      float h0=ldWave(fl,t,prof), e=1.6;
      float hx=ldWave(fl+vec2(e,0.),t,prof)-h0, hy=ldWave(fl+vec2(0.,e),t,prof)-h0;
      vec3 N=normalize(vec3(-hx*7., 1., hy*7.));
      vec3 V=normalize(eye-vP), L=normalize(-sunDir), H=normalize(L+V);
      float nh=max(dot(N,H),0.), spec=pow(nh,220.)*2.2+pow(nh,48.)*.22;
      float fres=pow(1.-max(dot(N,V),0.),4.);
      float depth=1.-a*a;
      vec3 col=mix(vec3(.26,.58,.60), vec3(.06,.26,.37), smoothstep(.05,.95,depth));
      float bed=ldF(vec2(fl.x-t*9., fl.y)/vec2(8.,6.)+3.);
      col+=vec3(.10,.15,.11)*smoothstep(.52,.78,bed)*(1.-depth*.55);
      col=mix(col, vec3(.64,.82,.93), clamp(fres*.7+.16*(h0-.35),0.,1.));
      float streak=smoothstep(.60,.76, ldF(vec2((fl.x-t*58.*prof)/70., fl.y/3.2)))*prof;
      col+=vec3(.70,.86,.95)*streak*.16;
      float foam=smoothstep(.80,.98, a+(h0-.47)*.5);
      for(int i=0;i<9;i++){
        vec3 s=stones[i]; if(s.z<=0.) continue;
        vec2 d=fl-s.xy; float r=length(d);
        float ring=(1.-smoothstep(s.z+1.,s.z+8.,r))*smoothstep(.30,.62,ldN(vec2(atan(d.y,d.x)*3.+t*1.6, r*.4-t*2.)));
        float wake=0.; if(d.x>0.){ float wd=s.z*.9+d.x*.22; wake=(1.-smoothstep(wd*.55,wd,abs(d.y)))*(1.-smoothstep(s.z*2.,s.z*9.,d.x))*smoothstep(.42,.70,ldN(vec2((d.x-t*46.)/9., d.y/3.))); }
        foam=max(foam, max(ring*.9, wake*.6));
      }
      col=mix(col, vec3(.93,.97,1.), clamp(foam,0.,1.)*.62);
      col+=spec*vec3(1.,.98,.90);
      col*=ldCloud(p);
      gl_FragColor=vec4(col, (1.-smoothstep(.90,1.0,a))*.95);
    }`;

  /* ------------------------------------------------------------------ the engine's material plug-ins */
  function plugins(B, state) {
    const uniforms = () => ({ubo: [{name: "landA", size: 4, type: "vec4"}, {name: "landB", size: 4, type: "vec4"}],
      vertex: "uniform vec4 landA; uniform vec4 landB;", fragment: "uniform vec4 landA; uniform vec4 landB;"});
    class Ground extends B.MaterialPluginBase {
      constructor(material) {super(material, "CrankLandGround", 200, {CRANK_LAND_GROUND: false}); this._enable(true);}
      getClassName() {return "CrankLandGroundPlugin";}
      prepareDefines(defines) {defines.CRANK_LAND_GROUND = true;}
      getUniforms() {return uniforms();}
      bindForSubMesh(ubo) {ubo.updateFloat4("landA", ...state.A); ubo.updateFloat4("landB", state.t, 0, 0, 0);}
      getCustomCode(type) {return type === "fragment" ? {CUSTOM_FRAGMENT_DEFINITIONS: LAND, CUSTOM_FRAGMENT_UPDATE_DIFFUSE: "baseColor.rgb=ldLand(vPositionW);"} : null;}
    }
    class Plant extends B.MaterialPluginBase {
      constructor(material, sway) {super(material, "CrankLandPlant", 200, {CRANK_LAND_PLANT: false}); this.sway = sway; this._enable(true);}
      getClassName() {return "CrankLandPlantPlugin";}
      prepareDefines(defines) {defines.CRANK_LAND_PLANT = true;}
      getUniforms() {return uniforms();}
      bindForSubMesh(ubo) {ubo.updateFloat4("landA", ...state.A); ubo.updateFloat4("landB", state.t, this.sway, 0, 0);}
      getCustomCode(type) {return type === "vertex" ? {CUSTOM_VERTEX_UPDATE_POSITION: SWAY} : {CUSTOM_FRAGMENT_DEFINITIONS: NOISE, CUSTOM_FRAGMENT_UPDATE_DIFFUSE: "baseColor.rgb*=ldCloud(ldPlane(vPositionW))*(.84+.30*ldN(vPositionW.xz*34.+vPositionW.y*19.));"};}
    }
    return {Ground, Plant};
  }

  /* ------------------------------------------------------------------ the models, each about 1 tall, its foot at the origin */
  function models(B, scene) {
    const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const paint = (mesh, colorAt) => {
      const pos = mesh.getVerticesData(B.VertexBuffer.PositionKind), col = new Float32Array(pos.length / 3 * 4);
      for (let i = 0, j = 0; i < pos.length; i += 3, j += 4) {const c = colorAt(pos[i], pos[i + 1], pos[i + 2]); col[j] = c[0]; col[j + 1] = c[1]; col[j + 2] = c[2]; col[j + 3] = 1;}
      mesh.setVerticesData(B.VertexBuffer.ColorKind, col, false, 4); return mesh;
    };
    /* A lumpy ball of leaves: an icosphere pushed in and out, lit from above in its own colors, its normals kept smooth. */
    const blob = ({r, x = 0, y, z = 0, sy = 1, seed = 0, low, top, fine = 2}) => {
      const m = B.MeshBuilder.CreateIcoSphere("blob", {radius: r, subdivisions: fine, flat: false}, scene), pos = m.getVerticesData(B.VertexBuffer.PositionKind), col = new Float32Array(pos.length / 3 * 4), nor = new Float32Array(pos.length);
      for (let i = 0, j = 0; i < pos.length; i += 3, j += 4) {
        const a = pos[i] / r, b = pos[i + 1] / r, c = pos[i + 2] / r;
        const k = 1 + .17 * Math.sin(a * 3.1 + seed) * Math.sin(b * 2.7 + seed * 1.7) + .11 * Math.sin(c * 4.3 + seed * .6) + .06 * Math.sin((a + c) * 7.1 + seed * 2.3);
        const shade = Math.max(0, Math.min(1, b * .5 + .5 + .18 * Math.sin(a * 5 + c * 4 + seed))), tone = lerp(low, top, shade), nl = Math.hypot(a, b / sy, c) || 1;
        nor[i] = a / nl; nor[i + 1] = b / sy / nl; nor[i + 2] = c / nl;
        pos[i] = a * r * k + x; pos[i + 1] = b * r * k * sy + y; pos[i + 2] = c * r * k + z;
        col[j] = tone[0]; col[j + 1] = tone[1]; col[j + 2] = tone[2]; col[j + 3] = 1;
      }
      m.setVerticesData(B.VertexBuffer.PositionKind, pos); m.setVerticesData(B.VertexBuffer.NormalKind, nor); m.setVerticesData(B.VertexBuffer.ColorKind, col, false, 4); return m;
    };
    const trunk = (h, d0, d1) => {
      const m = B.MeshBuilder.CreateCylinder("trunk", {height: h, diameterBottom: d0, diameterTop: d1, tessellation: 7}, scene);
      m.position.y = h / 2; m.bakeCurrentTransformIntoVertices();
      return paint(m, (x, y) => lerp([.20, .14, .09], [.36, .26, .16], y / h));
    };
    const cone = (y, h, d, low, top) => {
      const m = B.MeshBuilder.CreateCylinder("cone", {height: h, diameterBottom: d, diameterTop: 0, tessellation: 9}, scene);
      m.position.y = y + h / 2; m.bakeCurrentTransformIntoVertices();
      return paint(m, (x, yy, z) => lerp(low, top, Math.max(0, Math.min(1, (yy - y) / h)) * .8 + .2 * (Math.hypot(x, z) / (d / 2))));
    };
    const merge = (name, parts) => {const m = B.Mesh.MergeMeshes(parts, true, true, undefined, false, false); m.name = name; return m;};
    const L1 = [.11, .28, .10], H1 = [.44, .66, .23], L2 = [.17, .35, .11], H2 = [.58, .74, .29], LP = [.07, .23, .14], HP = [.28, .50, .30];
    const broadleaf = merge("land broadleaf", [trunk(.46, .085, .055),
      blob({r: .27, y: .66, sy: .92, seed: 1, low: L1, top: H1, fine: 3}), blob({r: .2, x: .17, y: .58, z: .06, seed: 2, low: L1, top: H1}), blob({r: .19, x: -.16, y: .6, z: -.08, seed: 3, low: L1, top: H1}),
      blob({r: .17, x: .02, y: .83, z: -.03, seed: 4, low: L1, top: H1}), blob({r: .16, x: -.04, y: .6, z: .18, seed: 5, low: L1, top: H1})]);
    const round = merge("land round tree", [trunk(.4, .08, .05),
      blob({r: .33, y: .64, sy: .95, seed: 6, low: L2, top: H2, fine: 3}), blob({r: .2, x: .2, y: .52, z: -.1, seed: 7, low: L2, top: H2}), blob({r: .18, x: -.19, y: .56, z: .12, seed: 8, low: L2, top: H2})]);
    const pine = merge("land pine", [trunk(.3, .06, .045), cone(.18, .42, .5, LP, HP), cone(.4, .36, .38, LP, HP), cone(.62, .38, .24, LP, HP)]);
    const bush = merge("land bush", [blob({r: .32, y: .24, sy: .78, seed: 9, low: L1, top: H2, fine: 3}), blob({r: .24, x: .23, y: .19, z: .05, sy: .8, seed: 10, low: L1, top: H1}), blob({r: .22, x: -.2, y: .19, z: -.1, sy: .8, seed: 11, low: L1, top: H2})]);
    const stone = merge("land stone", [blob({r: .5, y: .16, sy: .5, seed: 12, low: [.36, .36, .35], top: [.70, .70, .67]})]);
    /* a tuft of reed: seven tapered blades, leaning outward */
    const tuft = new B.Mesh("land tuft", scene);
    {
      const pos = [], ind = [], nor = [], col = [];
      for (let b = 0; b < 7; b++) {
        const ang = b * 2.4 + .3, lean = .10 + .05 * (b % 3), hgt = .62 + .38 * ((b * 37) % 10) / 10, wd = .028, bx = Math.cos(ang) * .05, bz = Math.sin(ang) * .05, dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx, at = pos.length / 3;
        for (const [k, w] of [[0, 1], [.5, .7], [1, 0]]) {
          const cx = bx + dx * lean * k * k * hgt, cz = bz + dz * lean * k * k * hgt, cy = hgt * k, tone = lerp([.16, .30, .10], [.52, .66, .26], k);
          for (const side of w ? [-1, 1] : [0]) {pos.push(cx + px * wd * w * side, cy, cz + pz * wd * w * side); nor.push(dx * .25, 1, dz * .25); col.push(...tone, 1);}
        }
        ind.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4);
      }
      const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.colors = col; vd.applyToMesh(tuft);
    }
    return {broadleaf, round, pine, bush, stone, tuft};
  }

  /** The stream's course: its center's y at a plane x. Nearly straight between the boards, wandering past their sides. */
  const streamAt = (x, w, streamY) => {const k = Math.max(0, Math.min(1, Math.min(x + 40, w + 40 - x) / 260)); return streamY + (7 + 40 * (1 - k)) * Math.sin(x / 240 + .6) + (1 - k) * 26 * Math.sin(x / 95);};

  /* ------------------------------------------------------------------ where everything stands, in the plane's pixels */
  /* AN OPEN SURFACE (Rob, 2026-12-22: "an enjoyable, open play surface screenwide"): nothing stands on the boards' plane
     on the near side of the stream. The wood is across the far side, in the far corners and down the strips outside the
     plane's two sides, where the perspective leaves the screen room for it; reeds and stones keep to the banks. The
     same seed every time: the same land for everyone, at every visit. */
  function layout({w, ph, sw, streamY, rear, front}) {
    let seed = 20261221; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, R = (a, b) => a + (b - a) * rnd();
    const at = (x) => streamAt(x, w, streamY);
    const inRect = (x, y, r, pad = 0) => x > r[0] - pad && x < r[0] + r[2] + pad && y > r[1] - pad && y < r[1] + r[3] + pad;
    const onBoard = (x, y, pad = 0) => inRect(x, y, front, pad) || rear.some((r) => inRect(x, y, r, pad));
    const nearStream = (x, y, pad) => Math.abs(y - at(x)) < sw / 2 + pad;
    const plants = [], clear = (x, y, r, pack) => plants.every((p) => Math.hypot(p.x - x, p.y - y) > (p.r + r) * pack);
    const far = rear.length ? rear[0][1] - 46 : -30;
    /* The trees stand around the boards, not around the plane (ROB-700): `l` and `rt` are the plane's sides where the
       boards are as wide as it is, and inside them where a smaller playable area has drawn the boards in. */
    const l = front ? Math.min(w / 2, front[0] - 22) : 0, rt = front ? Math.max(w / 2, front[0] + front[2] + 22) : w;
    /* [x0, x1, y0, y1, how many, how tightly packed, share that are bushes] */
    const strips = [[l - 300, l - 42, -260, ph + 260, 84, .52, .18], [rt + 42, rt + 300, -260, ph + 260, 84, .52, .18], [l - 42, rt + 42, -300, far, 120, .5, .1],
      [-GX + 30, l - 300, -GYF + 40, ph + GYN - 40, 330, .6, .2], [rt + 300, w + GX - 30, -GYF + 40, ph + GYN - 40, 330, .6, .2],
      [l - 300, rt + 300, -GYF + 40, -300, 330, .55, .12], [l + 22, rt - 22, ph + 90, ph + GYN - 30, 40, .8, 1]];
    for (const [x0, x1, y0, y1, count, pack, bushes] of strips) for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
      const x = R(x0, x1), y = R(y0, y1), bush = rnd() < bushes, r = bush ? R(12, 19) : R(20, 37), roll = rnd();
      if (onBoard(x, y, r + 14) || nearStream(x, y, r + 30) || !clear(x, y, r, pack)) continue;
      plants.push({x, y, r, kind: bush ? "bush" : roll < .58 ? "broadleaf" : roll < .78 ? "round" : "pine", turn: R(0, Math.PI * 2), tint: [R(.82, 1.12), R(.88, 1.1), R(.78, 1.05)], blossom: !bush && rnd() < .03});
      i++;
    }
    const tufts = [];
    for (let x = -GX + 20; x < w + GX; x += R(16, 34)) for (const side of [-1, 1]) {
      if (rnd() < .3) continue;
      tufts.push({x: x + R(-5, 5), y: at(x) + side * (sw / 2 + R(5, 13)), r: R(14, 24), turn: R(0, 6.28), tint: [R(.85, 1.1), R(.9, 1.1), R(.8, 1)]});
    }
    for (let i = 0; i < 520; i++) {const x = R(-700, w + 700), y = R(-700, ph + 300); if (!onBoard(x, y, 10) && !nearStream(x, y, 20)) tufts.push({x, y, r: R(8, 14), turn: R(0, 6.28), tint: [R(.8, 1.05), R(.9, 1.1), R(.7, .95)]});}
    const stones = [];
    for (let i = 0; i < 9; i++) {const x = i < 6 ? R(60, w - 60) : R(-GX + 80, w + GX - 80), across = R(-.3, .3) * sw; stones.push({x, y: at(x) + across, across, r: R(7, 12), turn: R(0, 6.28), water: true});}
    for (let i = 0; i < 46; i++) {const x = R(-GX + 40, w + GX - 40), side = rnd() < .5 ? -1 : 1, y = at(x) + side * (sw / 2 + R(6, 20)); stones.push({x, y, r: R(4, 9), turn: R(0, 6.28), water: false});}
    return {plants, tufts, stones};
  }

  /* The color the land fades to at its far edge: the fog's, and the color of the page behind the canvas
     (crankmagic-stage.css, [data-land]), so the land's edge is never a line. */
  const HAZE = [.66, .77, .74];

  /* ------------------------------------------------------------------ build */
  /** Build a landscape in the stage's scene, for the plane `geometry()` laid out (all in plane pixels): its width and
      length, the y of its resting center, the stream's y and width, the boards' rectangles, and the camera's resting
      distance. `most` is the longest the plane can be made (the ground is laid for it, so a stretch under way has land
      under it before the land is built again). `quality` 1 is the stage's for a machine drawing in software: a smaller
      shadow map. Returns `time(seconds)`, `motion(on)`, `measure()` (the engine's own frame timers, for
      tools/board-shots.mjs), `info()`, `streamAt(x)`, `spec` (the layout it was built for) and `dispose()`, which puts
      the scene's two lights and its fog back as they were for a table. */
  function build(B, scene, id, {engine, camera, width, length, most = length, cy, streamY, streamWidth, rear = [], front, distance, fog = [distance * 1.09, distance * 1.62], quality = 2} = {}) {
    const w = width, ph = length, sw = streamWidth, owned = [], started = performance.now(), longest = Math.max(ph, most);
    const keep = (x) => {owned.push(x); return x;};
    const X = (x) => (x - w / 2) / U, Z = (y) => -(y - cy) / U;
    const state = {A: [w, cy, streamY, sw], t: 0};
    const {Ground, Plant} = plugins(B, state), {plants, tufts, stones} = layout({w, ph, sw, streamY, rear, front});

    /* light: a sky fill and a sun from the near left, so shadows fall away to the right */
    const fill = scene.getLightByName("sky"), sun = scene.getLightByName("key"), dir = new B.Vector3(.52, -1, .30).normalize();
    const was = {fill: fill.intensity, ground: fill.groundColor.clone(), sun: sun.intensity, dir: sun.direction.clone(), pos: sun.position.clone(), fog: scene.fogMode};
    fill.intensity = .56; fill.groundColor = new B.Color3(.30, .36, .26); sun.intensity = .58; sun.direction = dir;
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = new B.Color3(...HAZE); scene.fogStart = fog[0] / U; scene.fogEnd = fog[1] / U;   /* the haze's two distances from the eye: the stage's geometry gives them, and they stay on the same ground wherever the camera stands */

    /* the ground: opaque, so the canvas (made with alpha) shows no page through the land. Toward the viewer it runs
       on under the camera and past it: a low camera sees the land all the way to the foot of the screen. */
    const nearBy = Math.max(GYN, distance * 1.4);
    const ground = keep(B.MeshBuilder.CreateGround("land ground", {width: (w + 2 * GX) / U, height: (longest + GYF + nearBy) / U, subdivisions: 1}, scene));
    ground.position.set(0, 0, Z((longest + nearBy - GYF) / 2));
    const earth = keep(new B.StandardMaterial("land ground", scene)); earth.specularColor = new B.Color3(0, 0, 0); earth.diffuseColor = new B.Color3(1, 1, 1);
    earth.landPlugin = new Ground(earth); ground.material = earth; ground.receiveShadows = true; ground.alwaysSelectAsActiveMesh = true; ground.isPickable = false;

    /* the stream: a ribbon along its course, a little wider than the water so its edge can fade into the bank */
    const stream = keep(new B.Mesh("land stream", scene));
    {
      const pos = [], ind = [], nor = [], hw = sw / 2 * 1.06;
      for (let x = -GX, i = 0; x <= w + GX; x += 16, i++) {
        const y = streamAt(x, w, streamY); pos.push(X(x), .012, Z(y - hw), X(x), .012, Z(y + hw)); nor.push(0, 1, 0, 0, 1, 0);
        if (i) ind.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
      }
      const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.applyToMesh(stream);
    }
    B.Effect.ShadersStore.crankLandWaterVertexShader = WATER_V; B.Effect.ShadersStore.crankLandWaterFragmentShader = WATER_F;
    const water = keep(new B.ShaderMaterial("land water", scene, {vertex: "crankLandWater", fragment: "crankLandWater"}, {attributes: ["position"], uniforms: ["world", "viewProjection", "landA", "landB", "eye", "sunDir", "stones"], needAlphaBlending: true}));
    water.backFaceCulling = false; water.setVector4("landA", new B.Vector4(...state.A)); water.setVector3("sunDir", dir);
    const wet = stones.filter((r) => r.water), flat = []; for (let i = 0; i < 9; i++) {const r = wet[i]; flat.push(r ? r.x : 0, r ? r.across : 0, r ? r.r : 0);}
    water.setArray3("stones", flat); stream.material = water; stream.alwaysSelectAsActiveMesh = true; stream.isPickable = false;

    /* the shadows: one map over the part of the land the boards can show */
    const span = {x0: -720, x1: w + 720, y0: -820, y1: ph + 420}, mapSize = quality <= 1 ? 1024 : 4096;
    const mid = new B.Vector3(X((span.x0 + span.x1) / 2), 0, Z((span.y0 + span.y1) / 2)); sun.position = mid.subtract(dir.scale(90));
    const sunWas = {auto: sun.autoUpdateExtends, z: sun.autoCalcShadowZBounds, scale: sun.shadowOrthoScale};
    {
      const view = B.Matrix.LookAtLH(sun.position, sun.position.add(dir), B.Vector3.Up()), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const x of [span.x0, span.x1]) for (const y of [span.y0, span.y1]) for (const up of [0, 4]) {const p = B.Vector3.TransformCoordinates(new B.Vector3(X(x), up, Z(y)), view); [p.x, p.y, p.z].forEach((v, i) => {lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v);});}
      sun.autoUpdateExtends = false; sun.autoCalcShadowZBounds = false; sun.shadowOrthoScale = 0;
      sun.orthoLeft = lo[0]; sun.orthoRight = hi[0]; sun.orthoBottom = lo[1]; sun.orthoTop = hi[1]; sun.shadowMinZ = lo[2] - 2; sun.shadowMaxZ = hi[2] + 2;
    }
    const shadows = keep(new B.ShadowGenerator(mapSize, sun));
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_HIGH; shadows.bias = .0012; shadows.normalBias = .012; shadows.setDarkness(.14);

    /* the plants: one mesh a kind, every tree an instance of it; a plant's shadow is drawn with its own wind */
    const M = models(B, scene);
    const material = (name, sway, twoSided = false) => {
      const m = keep(new B.StandardMaterial(name, scene)); m.specularColor = new B.Color3(0, 0, 0); m.diffuseColor = new B.Color3(1, 1, 1); m.backFaceCulling = !twoSided;
      if (sway !== null) {m.landPlugin = new Plant(m, sway); m.shadowDepthWrapper = keep(new B.ShadowDepthWrapper(m, scene));}
      return m;
    };
    const mats = {broadleaf: material("land leaves", 1), round: material("land round leaves", 1.1), pine: material("land pine", .6), bush: material("land bush", .55), tuft: material("land reeds", 2.2, true), stone: material("land stone", null)};
    const counts = {}, tris = {};
    const stand = (kind, list, scaleOf, lift = 0) => {
      const mesh = keep(M[kind]), n = list.length, mat = new Float32Array(16 * n), col = new Float32Array(4 * n), up = B.Vector3.Up();
      list.forEach((p, i) => {
        const k = scaleOf(p);
        B.Matrix.Compose(new B.Vector3(k, k, k), B.Quaternion.RotationAxis(up, p.turn), new B.Vector3(X(p.x), lift, Z(p.y))).copyToArray(mat, 16 * i);
        const t = p.blossom ? [1.5, .95, 1.25] : p.tint || [1, 1, 1]; col.set([t[0], t[1], t[2], 1], 4 * i);
      });
      mesh.material = mats[kind]; mesh.thinInstanceSetBuffer("matrix", mat, 16, true); mesh.thinInstanceSetBuffer("color", col, 4, true);
      mesh.alwaysSelectAsActiveMesh = true; mesh.receiveShadows = true; mesh.isPickable = false;
      if (kind !== "tuft") shadows.addShadowCaster(mesh);
      counts[kind] = n; tris[kind] = mesh.getTotalIndices() / 3 * n;
    };
    for (const kind of ["broadleaf", "round", "pine"]) stand(kind, plants.filter((p) => p.kind === kind), (p) => p.r / (kind === "pine" ? .25 : .30) / U * (kind === "pine" ? 1.15 : 1));
    stand("bush", plants.filter((p) => p.kind === "bush"), (p) => p.r / .34 / U);
    stand("tuft", tufts, (p) => p.r / U);
    stand("stone", stones, (p) => p.r / .5 / U, -.02);

    /* motes in the air, drifting with the wind: started only while the land moves (reduced motion holds everything) */
    const speck = keep(new B.DynamicTexture("land mote", 32, scene, false));
    {const c = speck.getContext(), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); speck.update(); speck.hasAlpha = true;}
    const motes = keep(new B.ParticleSystem("land motes", 240, scene)); motes.particleTexture = speck;
    motes.emitter = new B.Vector3(X(w / 2), 0, Z(ph / 2)); motes.minEmitBox = new B.Vector3(-(w / 2 + 260) / U, .3, -(ph / 2 + 160) / U); motes.maxEmitBox = new B.Vector3((w / 2 + 160) / U, 2.6, (ph / 2 + 300) / U);
    motes.addColorGradient(0, new B.Color4(1, .97, .78, 0)); motes.addColorGradient(.25, new B.Color4(1, .97, .78, .5)); motes.addColorGradient(.75, new B.Color4(.92, 1, .85, .42)); motes.addColorGradient(1, new B.Color4(1, 1, 1, 0));
    motes.minSize = .045; motes.maxSize = .1; motes.minLifeTime = 5; motes.maxLifeTime = 10; motes.emitRate = 26; motes.gravity = new B.Vector3(0, 0, 0);
    motes.direction1 = new B.Vector3(.5, .02, .05); motes.direction2 = new B.Vector3(1, .14, .3); motes.minEmitPower = .25; motes.maxEmitPower = .7; motes.updateSpeed = .016;
    motes.blendMode = B.ParticleSystem.BLENDMODE_ADD; motes.preWarmCycles = 300;
    let moving = false;

    let scope = null, gpu = null;
    try {scope = new B.SceneInstrumentation(scene);} catch {/* not in this build: no counters */}
    const time = (t) => {state.t = t; water.setVector4("landB", new B.Vector4(t, 0, 0, 0)); water.setVector3("eye", camera.position);};
    time(0);
    const built = Math.round(performance.now() - started);
    return {id, time, spec: Object.freeze({width: w, length: ph, cy, streamY, streamWidth: sw}),
      measure() {if (gpu || !scope) return; try {scope.captureFrameTime = true; gpu = new B.EngineInstrumentation(engine); gpu.captureGPUFrameTime = true;} catch {/* no timers in this build */}},
      /** Start or stop what moves by itself (the motes); the wind and the water follow `time`. */
      motion(on) {if (!!on === moving) return; moving = !!on; if (moving) motes.start(); else {motes.stop(); motes.reset();}},
      streamAt: (x) => streamAt(x, w, streamY),
      info: () => ({id, trees: (counts.broadleaf || 0) + (counts.round || 0) + (counts.pine || 0), bushes: counts.bush || 0, reeds: counts.tuft || 0, stones: counts.stone || 0,
        triangles: Math.round(Object.values(tris).reduce((a, b) => a + b, 0)), shadowMap: mapSize, drawCalls: scope?.drawCallsCounter?.current ?? null, buildMs: built, moving,
        engineFrameMs: gpu ? Math.round(scope.frameTimeCounter.lastSecAverage * 100) / 100 : null, gpuFrameMs: gpu && gpu.gpuFrameTimeCounter.lastSecAverage > 0 ? Math.round(gpu.gpuFrameTimeCounter.lastSecAverage / 1e4) / 100 : null}),
      dispose() {
        scope?.dispose(); gpu?.dispose(); motes.stop();
        for (const x of owned.reverse()) try {x.dispose();} catch {/* already gone with its mesh */}
        fill.intensity = was.fill; fill.groundColor = was.ground; sun.intensity = was.sun; sun.direction = was.dir; sun.position = was.pos; scene.fogMode = was.fog;
        sun.autoUpdateExtends = sunWas.auto; sun.autoCalcShadowZBounds = sunWas.z; sun.shadowOrthoScale = sunWas.scale;
      }};
  }
  root.CrankLand = Object.freeze({build, streamAt, HAZE});
})(globalThis);
