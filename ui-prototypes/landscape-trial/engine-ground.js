/* TRIAL ONLY (ROB-671, the landscape idea; ground=engine). The land the cards sit on, drawn by the 3D engine the Play
   board already loads (Babylon), on the stage's own canvas, under the same camera as the mats: a meadow, a stream
   between the other players' boards and yours, trees that stand up, lean in gusts and cast shadows that lean with them,
   cloud shadows that drift, motes in the air. Original, procedural art: no picture or model file is loaded.
   The table object is hidden, not built differently; the mats and cards stay page elements, drawn above the canvas. */
(() => {
  const T = globalThis.__T; if (!T || T.mode !== "engine") return;
  const U = 50;                                  /* plane pixels to one engine unit (crankmagic-stage.js, paint) */
  const GX = 1300, GYF = 1400, GYN = 620;        /* how far the land runs past the table's plane: sides, far, near */
  const q = new URLSearchParams(location.search), soft = () => !!globalThis.__trialRenderer?.software;
  const clock = globalThis.__trialClock = {paused: !!globalThis.__trialPaused, at: Number(q.get("at") || 2.2), t0: performance.now(), frames: 0};
  const timeNow = () => clock.paused ? clock.at : (performance.now() - clock.t0) / 1000;
  let land = null, later = 0;

  /* ------------------------------------------------------------------ shaders */
  const NOISE = `
    float trH(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    float trN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(trH(i),trH(i+vec2(1.,0.)),f.x), mix(trH(i+vec2(0.,1.)),trH(i+vec2(1.,1.)),f.x), f.y); }
    float trF(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*trN(p); p=p*2.03+17.1; a*=.5; } return s; }
    float trStream(float x){ float k=clamp(min(x+40., trialA.x+40.-x)/260., 0., 1.); return trialA.z+(7.+40.*(1.-k))*sin(x/240.+.6)+(1.-k)*26.*sin(x/95.); }
    vec2 trPlane(vec3 P){ return vec2(P.x*50.+trialA.x*.5, -P.z*50.+trialA.y); }
    float trCloud(vec2 p){ return 1.-.20*smoothstep(.44,.68, trF(p/760.+vec2(trialB.x*.024, trialB.x*.009))); }`;
  const LAND = `${NOISE}
    vec3 trLand(vec3 P){
      vec2 p=trPlane(P);
      float foot=length(fwidth(p)), near=1.-smoothstep(1.3,3.2,foot);
      float big=trF(p/430.), mid=trF(p/95.+7.3), fine=trN(p/2.3), blade=trN(vec2(p.x/1.2,p.y/4.5)+3.);
      vec3 g=mix(vec3(.15,.30,.11), vec3(.32,.49,.18), smoothstep(.28,.66,big));
      g=mix(g, vec3(.46,.59,.23), smoothstep(.50,.72,mid)*.5);
      g=mix(g, vec3(.22,.34,.12), smoothstep(.50,.72,trF(p/60.+41.))*.4);
      g=mix(g, vec3(.55,.56,.29), smoothstep(.64,.80,trF(p/210.+91.))*.32);
      g*=mix(1., .78+.24*fine+.22*blade, near);
      vec2 c=floor(p/8.), f=fract(p/8.);
      float h=trH(c+3.1), drift=smoothstep(.56,.68,trF(p/150.+31.));
      vec2 o=vec2(trH(c+11.7),trH(c+23.9))*.6+.2;
      float bloom=(1.-smoothstep(1.2,2.3,length(f-o)*8.))*step(.62,h)*drift*near;
      vec3 fc=h>.9?vec3(.93,.62,.75):(h>.78?vec3(.97,.85,.36):vec3(.97,.96,.90));
      g=mix(g, fc, bloom*.92);
      float sd=abs(p.y-trStream(p.x))-trialA.w*.5+(trN(p/13.)-.5)*7.;
      g=mix(g, g*vec3(.68,.80,.64), (1.-smoothstep(10.,46.,sd))*.75);
      vec3 sand=mix(vec3(.66,.60,.43), vec3(.52,.47,.34), trN(p/3.1));
      sand=mix(sand, vec3(.44,.44,.43), step(.84,trH(floor(p/3.5)))*.7*near);
      g=mix(g, sand, 1.-smoothstep(7.,15.,sd));
      g=mix(g, vec3(.33,.29,.21), 1.-smoothstep(-1.,5.,sd));
      g=mix(g, vec3(.20,.25,.22), 1.-smoothstep(-8.,-2.,sd));
      return g*1.14*trCloud(p);
    }`;
  const SWAY = `
    #ifdef INSTANCES
      vec3 trO=world3.xyz; mat3 trR=mat3(world0.xyz,world1.xyz,world2.xyz);
    #else
      vec3 trO=vec3(0.); mat3 trR=mat3(1.);
    #endif
    float trS2=max(dot(trR[0],trR[0]),1e-6), trS=sqrt(trS2), trHgt=max(positionUpdated.y,0.), trT=trialB.x;
    float trGust=pow(max(sin(trT*.9-trO.x*.085+sin(trO.z*.21)*.8),0.),3.);
    float trBreeze=sin(trT*1.9+trO.x*.7+trO.z*1.1)*.5+sin(trT*3.1+trO.z*1.7)*.3;
    float trK=(.10+.95*trGust+.16*trBreeze)*trialB.y*.085*trS;
    vec3 trW=vec3(1.,-.22,.28)*trK*trHgt*trHgt;
    float trFl=sin(trT*7.+positionUpdated.x*11.+positionUpdated.z*9.+trO.x*2.3)*.010*trHgt*(.4+trGust)*trialB.y;
    positionUpdated+=(trW*trR)/trS2+vec3(trFl,0.,trFl*.6);`;
  const WATER_V = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vP;
    void main(){ vec4 p=world*vec4(position,1.); vP=p.xyz; gl_Position=viewProjection*p; }`;
  const WATER_F = `precision highp float; varying vec3 vP;
    uniform vec4 trialA; uniform vec4 trialB; uniform vec3 eye; uniform vec3 sunDir; uniform vec3 stones[9];
    ${NOISE}
    float trWave(vec2 q, float t, float prof){
      return trF(vec2(q.x-t*52.*prof, q.y)/vec2(30.,10.))*.62 + trF(vec2(q.x-t*31.*prof+31., q.y+17.)/vec2(13.,6.))*.38;
    }
    void main(){
      vec2 p=trPlane(vP); float t=trialB.x, hw=trialA.w*.5;
      float across=(p.y-trStream(p.x)), a=abs(across)/hw;
      vec2 fl=vec2(p.x, across);
      float prof=1.-a*a*.55;
      float h0=trWave(fl,t,prof), e=1.6;
      float hx=trWave(fl+vec2(e,0.),t,prof)-h0, hy=trWave(fl+vec2(0.,e),t,prof)-h0;
      vec3 N=normalize(vec3(-hx*7., 1., hy*7.));
      vec3 V=normalize(eye-vP), L=normalize(-sunDir), H=normalize(L+V);
      float nh=max(dot(N,H),0.), spec=pow(nh,220.)*2.2+pow(nh,48.)*.22;
      float fres=pow(1.-max(dot(N,V),0.),4.);
      float depth=1.-a*a;
      vec3 col=mix(vec3(.26,.58,.60), vec3(.06,.26,.37), smoothstep(.05,.95,depth));
      float bed=trF(vec2(fl.x-t*9., fl.y)/vec2(8.,6.)+3.);
      col+=vec3(.10,.15,.11)*smoothstep(.52,.78,bed)*(1.-depth*.55);
      col=mix(col, vec3(.64,.82,.93), clamp(fres*.7+.16*(h0-.35),0.,1.));
      float streak=smoothstep(.60,.76, trF(vec2((fl.x-t*58.*prof)/70., fl.y/3.2)))*prof;
      col+=vec3(.70,.86,.95)*streak*.16;
      float foam=smoothstep(.80,.98, a+(h0-.47)*.5);
      for(int i=0;i<9;i++){
        vec3 s=stones[i]; if(s.z<=0.) continue;
        vec2 d=fl-s.xy; float r=length(d);
        float ring=(1.-smoothstep(s.z+1.,s.z+8.,r))*smoothstep(.30,.62,trN(vec2(atan(d.y,d.x)*3.+t*1.6, r*.4-t*2.)));
        float wake=0.; if(d.x>0.){ float wd=s.z*.9+d.x*.22; wake=(1.-smoothstep(wd*.55,wd,abs(d.y)))*(1.-smoothstep(s.z*2.,s.z*9.,d.x))*smoothstep(.42,.70,trN(vec2((d.x-t*46.)/9., d.y/3.))); }
        foam=max(foam, max(ring*.9, wake*.6));
      }
      col=mix(col, vec3(.93,.97,1.), clamp(foam,0.,1.)*.62);
      col+=spec*vec3(1.,.98,.90);
      col*=trCloud(p);
      gl_FragColor=vec4(col, (1.-smoothstep(.90,1.0,a))*.95);
    }`;

  /* ------------------------------------------------------------------ the engine's material plug-ins */
  function plugins(B, state) {
    const uniforms = () => ({ubo: [{name: "trialA", size: 4, type: "vec4"}, {name: "trialB", size: 4, type: "vec4"}],
      vertex: "uniform vec4 trialA; uniform vec4 trialB;", fragment: "uniform vec4 trialA; uniform vec4 trialB;"});
    class Ground extends B.MaterialPluginBase {
      constructor(material) {super(material, "TrialGround", 200, {TRIAL_GROUND: false}); this._enable(true);}
      getClassName() {return "TrialGroundPlugin";}
      prepareDefines(defines) {defines.TRIAL_GROUND = true;}
      getUniforms() {return uniforms();}
      bindForSubMesh(ubo) {ubo.updateFloat4("trialA", ...state.A); ubo.updateFloat4("trialB", state.t, 0, 0, 0);}
      getCustomCode(type) {return type === "fragment" ? {CUSTOM_FRAGMENT_DEFINITIONS: LAND, CUSTOM_FRAGMENT_UPDATE_DIFFUSE: "baseColor.rgb=trLand(vPositionW);"} : null;}
    }
    class Plant extends B.MaterialPluginBase {
      constructor(material, sway) {super(material, "TrialPlant", 200, {TRIAL_PLANT: false}); this.sway = sway; this._enable(true);}
      getClassName() {return "TrialPlantPlugin";}
      prepareDefines(defines) {defines.TRIAL_PLANT = true;}
      getUniforms() {return uniforms();}
      bindForSubMesh(ubo) {ubo.updateFloat4("trialA", ...state.A); ubo.updateFloat4("trialB", state.t, this.sway, 0, 0);}
      getCustomCode(type) {return type === "vertex" ? {CUSTOM_VERTEX_UPDATE_POSITION: SWAY} : {CUSTOM_FRAGMENT_DEFINITIONS: NOISE, CUSTOM_FRAGMENT_UPDATE_DIFFUSE: "baseColor.rgb*=trCloud(trPlane(vPositionW))*(.84+.30*trN(vPositionW.xz*34.+vPositionW.y*19.));"};}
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
    const broadleaf = merge("trial broadleaf", [trunk(.46, .085, .055),
      blob({r: .27, y: .66, sy: .92, seed: 1, low: L1, top: H1, fine: 3}), blob({r: .2, x: .17, y: .58, z: .06, seed: 2, low: L1, top: H1}), blob({r: .19, x: -.16, y: .6, z: -.08, seed: 3, low: L1, top: H1}),
      blob({r: .17, x: .02, y: .83, z: -.03, seed: 4, low: L1, top: H1}), blob({r: .16, x: -.04, y: .6, z: .18, seed: 5, low: L1, top: H1})]);
    const round = merge("trial round tree", [trunk(.4, .08, .05),
      blob({r: .33, y: .64, sy: .95, seed: 6, low: L2, top: H2, fine: 3}), blob({r: .2, x: .2, y: .52, z: -.1, seed: 7, low: L2, top: H2}), blob({r: .18, x: -.19, y: .56, z: .12, seed: 8, low: L2, top: H2})]);
    const pine = merge("trial pine", [trunk(.3, .06, .045), cone(.18, .42, .5, LP, HP), cone(.4, .36, .38, LP, HP), cone(.62, .38, .24, LP, HP)]);
    const bush = merge("trial bush", [blob({r: .32, y: .24, sy: .78, seed: 9, low: L1, top: H2, fine: 3}), blob({r: .24, x: .23, y: .19, z: .05, sy: .8, seed: 10, low: L1, top: H1}), blob({r: .22, x: -.2, y: .19, z: -.1, sy: .8, seed: 11, low: L1, top: H2})]);
    const stone = merge("trial stone", [blob({r: .5, y: .16, sy: .5, seed: 12, low: [.36, .36, .35], top: [.70, .70, .67]})]);
    /* a tuft of reed: seven tapered blades, leaning outward */
    const tuft = new B.Mesh("trial tuft", scene);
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

  /* ------------------------------------------------------------------ where everything stands, in the plane's pixels */
  function layout(G) {
    const {w, ph, margin, sw, streamY, rear, front} = G;
    let seed = 20261221; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, R = (a, b) => a + (b - a) * rnd();
    const inside = (x) => Math.max(0, Math.min(1, Math.min(x + 40, w + 40 - x) / 260));
    const streamAt = (x) => {const k = inside(x); return streamY + (7 + 40 * (1 - k)) * Math.sin(x / 240 + .6) + (1 - k) * 26 * Math.sin(x / 95);};
    const inRect = (x, y, r, pad = 0) => x > r[0] - pad && x < r[0] + r[2] + pad && y > r[1] - pad && y < r[1] + r[3] + pad;
    const onMat = (x, y, pad = 0) => inRect(x, y, front, pad) || rear.some((r) => inRect(x, y, r, pad));
    const nearStream = (x, y, pad) => Math.abs(y - streamAt(x)) < sw / 2 + pad;
    const plants = [], clear = (x, y, r, pack) => plants.every((p) => Math.hypot(p.x - x, p.y - y) > (p.r + r) * pack);
    const far = rear.length ? rear[0][1] - 46 : -30;
    /* [x0, x1, y0, y1, how many, how tightly packed, share that are bushes] */
    const strips = [[-300, margin - 64, -260, ph + 260, 84, .52, .18], [w - margin + 64, w + 300, -260, ph + 260, 84, .52, .18], [margin - 64, w - margin + 64, -300, far, 120, .5, .1],
      [-GX + 30, -300, -GYF + 40, ph + GYN - 40, 330, .6, .2], [w + 300, w + GX - 30, -GYF + 40, ph + GYN - 40, 330, .6, .2],
      [-300, w + 300, -GYF + 40, -300, 330, .55, .12], [margin, w - margin, ph + 90, ph + GYN - 30, 40, .8, 1]];
    for (const [x0, x1, y0, y1, count, pack, bushes] of strips) for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
      const x = R(x0, x1), y = R(y0, y1), bush = rnd() < bushes, r = bush ? R(12, 19) : R(20, 37), roll = rnd();
      if (onMat(x, y, r + 14) || nearStream(x, y, r + 30) || !clear(x, y, r, pack)) continue;
      plants.push({x, y, r, kind: bush ? "bush" : roll < .58 ? "broadleaf" : roll < .78 ? "round" : "pine", turn: R(0, Math.PI * 2), tint: [R(.82, 1.12), R(.88, 1.1), R(.78, 1.05)], blossom: !bush && rnd() < .03});
      i++;
    }
    const tufts = [];
    for (let x = -GX + 20; x < w + GX; x += R(16, 34)) for (const side of [-1, 1]) {
      if (rnd() < .3) continue;
      tufts.push({x: x + R(-5, 5), y: streamAt(x) + side * (sw / 2 + R(5, 13)), r: R(14, 24), turn: R(0, 6.28), tint: [R(.85, 1.1), R(.9, 1.1), R(.8, 1)]});
    }
    for (let i = 0; i < 520; i++) {const x = R(-700, w + 700), y = R(-700, ph + 300); if (!onMat(x, y, 10) && !nearStream(x, y, 20)) tufts.push({x, y, r: R(8, 14), turn: R(0, 6.28), tint: [R(.8, 1.05), R(.9, 1.1), R(.7, .95)]});}
    const stones = [];
    for (let i = 0; i < 9; i++) {const x = i < 6 ? R(60, w - 60) : R(-GX + 80, w + GX - 80), across = R(-.3, .3) * sw; stones.push({x, y: streamAt(x) + across, across, r: R(7, 12), turn: R(0, 6.28), water: true});}
    for (let i = 0; i < 46; i++) {const x = R(-GX + 40, w + GX - 40), side = rnd() < .5 ? -1 : 1, y = streamAt(x) + side * (sw / 2 + R(6, 20)); stones.push({x, y, r: R(4, 9), turn: R(0, 6.28), water: false});}
    return {plants, tufts, stones, streamAt};
  }

  /* ------------------------------------------------------------------ build */
  function build(B, s, g) {
    const scene = s.scene, G = g.trial, {w, ph, cy, sw, streamY} = G, owned = [];
    const keep = (x) => {owned.push(x); return x;};
    const X = (x) => (x - w / 2) / U, Z = (y) => -(y - cy) / U;
    const state = {A: [w, cy, streamY, sw], t: 0};
    const {Ground, Plant} = plugins(B, state), {plants, tufts, stones, streamAt} = layout(G), started = performance.now();

    /* light: a sky fill and a sun from the near left, so shadows fall away to the right */
    const fill = scene.getLightByName("sky"), sun = scene.getLightByName("key"), dir = new B.Vector3(.52, -1, .30).normalize();
    const was = {fill: fill.intensity, ground: fill.groundColor.clone(), sun: sun.intensity, dir: sun.direction.clone(), pos: sun.position.clone(), fog: scene.fogMode};
    fill.intensity = .56; fill.groundColor = new B.Color3(.30, .36, .26); sun.intensity = .58; sun.direction = dir;
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = new B.Color3(.66, .77, .74); scene.fogStart = g.distance / U * 1.09; scene.fogEnd = g.distance / U * 1.62;

    /* the ground */
    const ground = keep(B.MeshBuilder.CreateGround("trial land", {width: (w + 2 * GX) / U, height: (ph + GYF + GYN) / U, subdivisions: 1}, scene));
    ground.position.set(0, 0, Z((ph + GYN - GYF) / 2));
    const earth = keep(new B.StandardMaterial("trial land", scene)); earth.specularColor = new B.Color3(0, 0, 0); earth.diffuseColor = new B.Color3(1, 1, 1);
    earth.trialPlugin = new Ground(earth); ground.material = earth; ground.receiveShadows = true; ground.alwaysSelectAsActiveMesh = true;

    /* the stream: a ribbon along its course, a little wider than the water so its edge can fade into the bank */
    const stream = keep(new B.Mesh("trial stream", scene));
    {
      const pos = [], ind = [], nor = [], hw = sw / 2 * 1.06;
      for (let x = -GX, i = 0; x <= w + GX; x += 16, i++) {
        const y = streamAt(x); pos.push(X(x), .012, Z(y - hw), X(x), .012, Z(y + hw)); nor.push(0, 1, 0, 0, 1, 0);
        if (i) ind.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
      }
      const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.applyToMesh(stream);
    }
    B.Effect.ShadersStore.trialWaterVertexShader = WATER_V; B.Effect.ShadersStore.trialWaterFragmentShader = WATER_F;
    const water = keep(new B.ShaderMaterial("trial water", scene, {vertex: "trialWater", fragment: "trialWater"}, {attributes: ["position"], uniforms: ["world", "viewProjection", "trialA", "trialB", "eye", "sunDir", "stones"], needAlphaBlending: true}));
    water.backFaceCulling = false; water.setVector4("trialA", new B.Vector4(...state.A)); water.setVector3("sunDir", dir);
    const wet = stones.filter((r) => r.water), flat = []; for (let i = 0; i < 9; i++) {const r = wet[i]; flat.push(r ? r.x : 0, r ? r.across : 0, r ? r.r : 0);}
    water.setArray3("stones", flat); stream.material = water; stream.alwaysSelectAsActiveMesh = true;

    /* the shadows: one map over the part of the land the board can show */
    const span = {x0: -720, x1: w + 720, y0: -820, y1: ph + 420}, mapSize = Number(q.get("shadow")) || (soft() ? 1024 : 4096);
    const mid = new B.Vector3(X((span.x0 + span.x1) / 2), 0, Z((span.y0 + span.y1) / 2)); sun.position = mid.subtract(dir.scale(90));
    {
      const view = B.Matrix.LookAtLH(sun.position, sun.position.add(dir), B.Vector3.Up()), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const x of [span.x0, span.x1]) for (const y of [span.y0, span.y1]) for (const up of [0, 4]) {const p = B.Vector3.TransformCoordinates(new B.Vector3(X(x), up, Z(y)), view); [p.x, p.y, p.z].forEach((v, i) => {lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v);});}
      sun.autoUpdateExtends = false; sun.autoCalcShadowZBounds = false; sun.shadowOrthoScale = 0;
      sun.orthoLeft = lo[0]; sun.orthoRight = hi[0]; sun.orthoBottom = lo[1]; sun.orthoTop = hi[1]; sun.shadowMinZ = lo[2] - 2; sun.shadowMaxZ = hi[2] + 2;
    }
    const shadows = keep(new B.ShadowGenerator(mapSize, sun));
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_HIGH; shadows.bias = .0012; shadows.normalBias = .012; shadows.setDarkness(.14);

    /* the plants: one mesh a kind, every tree an instance of it */
    const M = models(B, scene), casts = q.get("shadows") !== "0";
    const material = (name, sway, twoSided = false) => {
      const m = keep(new B.StandardMaterial(name, scene)); m.specularColor = new B.Color3(0, 0, 0); m.diffuseColor = new B.Color3(1, 1, 1); m.backFaceCulling = !twoSided;
      if (sway !== null) {m.trialPlugin = new Plant(m, sway); m.shadowDepthWrapper = keep(new B.ShadowDepthWrapper(m, scene));}
      return m;
    };
    const mats = {broadleaf: material("trial leaves", 1), round: material("trial round leaves", 1.1), pine: material("trial pine", .6), bush: material("trial bush", .55), tuft: material("trial reeds", 2.2, true), stone: material("trial stone", null)};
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
      if (casts && kind !== "tuft") shadows.addShadowCaster(mesh);
      counts[kind] = n; tris[kind] = mesh.getTotalIndices() / 3 * n;
    };
    for (const kind of ["broadleaf", "round", "pine"]) stand(kind, plants.filter((p) => p.kind === kind), (p) => p.r / (kind === "pine" ? .25 : .30) / U * (kind === "pine" ? 1.15 : 1));
    stand("bush", plants.filter((p) => p.kind === "bush"), (p) => p.r / .34 / U);
    stand("tuft", tufts, (p) => p.r / U);
    stand("stone", stones, (p) => p.r / .5 / U, -.02);

    /* motes in the air, drifting with the wind */
    const speck = keep(new B.DynamicTexture("trial mote", 32, scene, false));
    {const c = speck.getContext(), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); speck.update(); speck.hasAlpha = true;}
    const motes = keep(new B.ParticleSystem("trial motes", 240, scene)); motes.particleTexture = speck;
    motes.emitter = new B.Vector3(X(w / 2), 0, Z(ph / 2)); motes.minEmitBox = new B.Vector3(-(w / 2 + 260) / U, .3, -(ph / 2 + 160) / U); motes.maxEmitBox = new B.Vector3((w / 2 + 160) / U, 2.6, (ph / 2 + 300) / U);
    motes.addColorGradient(0, new B.Color4(1, .97, .78, 0)); motes.addColorGradient(.25, new B.Color4(1, .97, .78, .5)); motes.addColorGradient(.75, new B.Color4(.92, 1, .85, .42)); motes.addColorGradient(1, new B.Color4(1, 1, 1, 0));
    motes.minSize = .045; motes.maxSize = .1; motes.minLifeTime = 5; motes.maxLifeTime = 10; motes.emitRate = 26; motes.gravity = new B.Vector3(0, 0, 0);
    motes.direction1 = new B.Vector3(.5, .02, .05); motes.direction2 = new B.Vector3(1, .14, .3); motes.minEmitPower = .25; motes.maxEmitPower = .7; motes.updateSpeed = .016;
    motes.blendMode = B.ParticleSystem.BLENDMODE_ADD; motes.preWarmCycles = 300; if (q.get("motes") !== "0") motes.start();

    let scope = null, gpu = null;
    try {scope = new B.SceneInstrumentation(scene); scope.captureFrameTime = true; gpu = new B.EngineInstrumentation(s.engine); gpu.captureGPUFrameTime = true;} catch {/* not in this build: no engine timings */}
    const time = (t) => {state.t = t; water.setVector4("trialB", new B.Vector4(t, 0, 0, 0)); water.setVector3("eye", s.camera.position);};
    time(timeNow());
    return {scene, time, frames: 0, built: Math.round(performance.now() - started),
      info: () => ({trees: (counts.broadleaf || 0) + (counts.round || 0) + (counts.pine || 0), bushes: counts.bush || 0, reeds: counts.tuft || 0, stones: counts.stone || 0,
        triangles: Math.round(Object.values(tris).reduce((a, b) => a + b, 0)), shadowMap: mapSize, drawCalls: scope?.drawCallsCounter?.current ?? null,
        engineFrameMs: scope ? Math.round(scope.frameTimeCounter.lastSecAverage * 100) / 100 : null, gpuFrameMs: gpu && gpu.gpuFrameTimeCounter.lastSecAverage > 0 ? Math.round(gpu.gpuFrameTimeCounter.lastSecAverage / 1e4) / 100 : null,
        meshes: scene.meshes.length, materials: scene.materials.length, buildMs: land?.built ?? null}),
      dispose: () => {
        scope?.dispose(); gpu?.dispose(); motes.stop();
        for (const x of owned.reverse()) try {x.dispose();} catch {/* already gone with its mesh */}
        fill.intensity = was.fill; fill.groundColor = was.ground; sun.intensity = was.sun; sun.direction = was.dir; sun.position = was.pos; scene.fogMode = was.fog;
      }};
  }

  /* ------------------------------------------------------------------ the hooks the patched stage calls */
  globalThis.__trialPaint = (B, s, g) => {
    if (s.table) s.table.root.setEnabled(false);
    const key = JSON.stringify(g.trial), make = () => {land?.dispose(); land = build(B, s, g); land.key = key;};
    if (!land || land.scene !== s.scene) make();
    else if (land.key !== key) {clearTimeout(later); later = setTimeout(() => {if (s.scene && !s.lostContext) {make(); s.scene.render();}}, 220);}   /* a stretch or a resize: built once it rests */
    land.time(timeNow());
    if (!s.trialLoop) {
      s.trialLoop = true;
      /* drawn every frame while the tab shows; a hidden tab is given no frames by the browser */
      s.engine.runRenderLoop(() => {if (clock.paused || !land || s.lostContext) return; land.time(timeNow()); s.scene.render(); clock.frames++;});
    }
  };
  /** Hold the motion at t seconds and draw that moment (for stills and frame-by-frame captures). */
  globalThis.__trialStep = (ms) => {clock.paused = true; clock.at = ms / 1000; if (land) {land.time(clock.at); land.scene.render();}};
  globalThis.__trialRun = () => {clock.t0 = performance.now() - clock.at * 1000; clock.paused = false;};
  globalThis.__trialInfo = () => land ? {...land.info(), frames: clock.frames} : null;
})();
