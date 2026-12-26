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
  /* THE OTHER LANDS' GROUNDS (ROB-701; Rob, 2026-12-26: "Use our existing backgrounds as inspiration ... if I were to
     focus anywhere, it would be goblin stronghold and island"). Each is its own ldLand, on the same plane and the same
     course of the stream; `ldGlow` is light the ground gives off itself, added after the sun and before the haze. */
  const CELLS = `
    float ldCell(vec2 c){ vec2 ci=floor(c), cf=fract(c); float d1=9., d2=9.;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=vec2(float(i),float(j)), r=o+vec2(ldH(ci+o),ldH(ci+o+19.7))-cf; float d=dot(r,r); if(d<d1){d2=d1;d1=d;}else if(d<d2){d2=d;} }
      return sqrt(d2)-sqrt(d1); }`;
  /* Goblin Stronghold: dark cracked rock and ash, a channel of lava for the stream; the cracks glow near it. */
  const LAND_GOBLIN = `${NOISE}${CELLS}
    float ldSd(vec2 p){ return abs(p.y-ldStream(p.x))-landA.w*.5+(ldN(p/15.)-.5)*8.; }
    vec3 ldLand(vec3 P){
      vec2 p=ldPlane(P);
      float foot=length(fwidth(p)), near=1.-smoothstep(1.3,3.2,foot);
      float big=ldF(p/380.), mid=ldF(p/90.+5.1), fine=ldN(p/2.6);
      vec3 g=mix(vec3(.085,.075,.075), vec3(.21,.18,.16), smoothstep(.25,.70,big));
      g=mix(g, vec3(.30,.26,.22), smoothstep(.55,.78,mid)*.45);
      g=mix(g, vec3(.06,.05,.055), smoothstep(.52,.74,ldF(p/55.+19.))*.5);
      g*=mix(1., .80+.30*fine, near);
      float crack=1.-smoothstep(.015,.065,ldCell(p/46.)), fine2=1.-smoothstep(.01,.05,ldCell(p/17.+3.7));
      g=mix(g, g*.55, crack*.75); g=mix(g, g*.75, fine2*.35*near);
      float sd=ldSd(p);
      g=mix(g, vec3(.05,.04,.045), 1.-smoothstep(5.,18.,sd));
      return g*ldCloud(p);
    }
    vec3 ldGlow(vec3 P){
      vec2 p=ldPlane(P); float t=landB.x, sd=ldSd(p), heat=exp(-max(sd,0.)/80.);
      float pulse=.72+.28*sin(t*1.3+p.x*.013);
      float crack=1.-smoothstep(.02,.08,ldCell(p/46.));
      /* embers: small round coals, by the lava and out past the plane, never strewn over your side */
      float away=max(step(p.x,-30.), max(step(landA.x+30.,p.x), step(p.y,-60.)));
      vec2 ec=floor(p/9.), ef=fract(p/9.)-.5; float eh=ldH(ec+5.3);
      float ember=step(.992,eh)*(1.-smoothstep(.10,.24,length(ef)))*(.45+.55*sin(t*2.6+eh*40.))*max(heat,away);
      vec3 g=vec3(1.,.34,.07)*crack*heat*pulse*.85 + vec3(.50,.14,.03)*heat*heat*.30 + vec3(1.,.48,.12)*ember*.55;
      return g + vec3(.95,.30,.04)*(1.-smoothstep(-2.,5.,sd))*.8;
    }`;
  /* Island: pale sand with ripples and shells, a lagoon of surf for the stream, and the open sea beyond the far palms. */
  const SHORE = `float ldShore(vec2 p){ return -760.+40.*sin(p.x/310.)+26.*ldN(p/90.); }`;
  const LAND_ISLAND = `${NOISE}
    ${SHORE}
    vec3 ldLand(vec3 P){
      vec2 p=ldPlane(P); float t=landB.x;
      float foot=length(fwidth(p)), near=1.-smoothstep(1.3,3.2,foot);
      float big=ldF(p/400.), mid=ldF(p/80.+3.), fine=ldN(p/2.2);
      vec3 g=mix(vec3(.80,.69,.50), vec3(.94,.86,.67), smoothstep(.30,.70,big));
      g=mix(g, vec3(.72,.62,.45), smoothstep(.55,.78,mid)*.30);
      float rip=sin(p.y*.55+ldN(p/30.)*6.+p.x*.05)*.5+.5;
      g*=mix(1., .93+.10*rip, near*.8);
      g*=mix(1., .90+.16*fine, near);
      vec2 c=floor(p/9.), cf=fract(p/9.)-.5; float h=ldH(c+7.7), shell=step(.990,h)*(1.-smoothstep(.10,.20,length(cf)));
      g=mix(g, h>.995?vec3(.96,.80,.80):vec3(.98,.97,.93), shell*near*.9);
      float sd=abs(p.y-ldStream(p.x))-landA.w*.5+(ldN(p/17.)-.5)*9.;
      g=mix(g, g*vec3(.74,.70,.64), 1.-smoothstep(3.,34.,sd));
      g=mix(g, vec3(.96,.97,.95), (1.-smoothstep(0.,5.,abs(sd-4.-3.*sin(t*.9+p.x/70.))))*.55);
      float shore=ldShore(p), lap=6.*sin(t*.8+p.x/90.);
      float sea=smoothstep(shore+lap+8., shore+lap-20., p.y);
      g=mix(g, g*vec3(.74,.70,.64), smoothstep(shore+80., shore, p.y)*(1.-sea));
      vec3 water=mix(vec3(.30,.79,.78), vec3(.05,.34,.57), smoothstep(0.,520.,shore-p.y));
      water+=vec3(.9,.97,1.)*smoothstep(.70,.84,ldF(vec2(p.x/60.-t*.30, p.y/14.)))*.20;
      g=mix(g, water, sea);
      g=mix(g, vec3(.97,.98,.96), (1.-smoothstep(0.,12.,abs(p.y-shore-lap-6.)))*.8);
      return g*1.04*ldCloud(p);
    }`;
  /* Golden Fields: ripe wheat in rows, light running across it in the wind, a farm lane of packed earth for the stream. */
  const LAND_FIELDS = `${NOISE}
    vec3 ldLand(vec3 P){
      vec2 p=ldPlane(P); float t=landB.x;
      float foot=length(fwidth(p)), near=1.-smoothstep(1.3,3.2,foot);
      float big=ldF(p/420.), mid=ldF(p/70.+9.);
      vec3 g=mix(vec3(.60,.44,.17), vec3(.86,.70,.34), smoothstep(.28,.70,big));
      g=mix(g, vec3(.70,.55,.23), smoothstep(.55,.78,mid)*.35);
      float row=sin(p.y*.16+ldN(p/90.)*3.)*.5+.5;
      g*=.94+.10*row;
      float st=ldN(vec2(p.x/1.3, p.y/5.)); g*=mix(1., .82+.30*st, near);
      float wave=sin((p.x*.8+p.y*.35)/90.-t*1.6+ldF(p/300.)*4.);
      g*=1.+.11*smoothstep(.2,1.,wave);
      vec2 c=floor(p/8.), f=fract(p/8.); float h=ldH(c+3.1);
      vec2 o=vec2(ldH(c+11.7),ldH(c+23.9))*.6+.2;
      float bloom=(1.-smoothstep(1.2,2.3,length(f-o)*8.))*step(.93,h)*smoothstep(.60,.70,ldF(p/170.+51.))*near;
      g=mix(g, h>.975?vec3(.30,.42,.82):vec3(.82,.16,.10), bloom*.9);
      float sd=abs(p.y-ldStream(p.x))-landA.w*.5+(ldN(p/13.)-.5)*6.;
      g=mix(g, vec3(.36,.46,.17)*(.85+.3*ldN(p/3.)), (1.-smoothstep(2.,13.,sd))*.85);
      return g*1.04*ldCloud(p);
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
  /* The other lands' streams (ROB-701), on the same ribbon and the same uniforms. */
  const RIBBON = `precision highp float; varying vec3 vP;
    uniform vec4 landA; uniform vec4 landB; uniform vec3 eye; uniform vec3 sunDir; uniform vec3 stones[9];
    ${NOISE}`;
  /* Lava: a slow flow of molten rock, darker crust plates riding on it that thicken toward the banks, a glow at the lip. */
  const LAVA_F = `${RIBBON}${CELLS}
    void main(){
      vec2 p=ldPlane(vP); float t=landB.x, hw=landA.w*.5;
      float across=p.y-ldStream(p.x), a=abs(across)/hw, prof=1.-a*a*.6;
      vec2 fl=vec2(p.x-t*16.*prof, across);
      float n=ldF(fl/vec2(36.,12.)), m=ldF(fl/vec2(11.,6.)+7.);
      float hot=smoothstep(.30,.78,n*.6+m*.4);
      vec3 col=mix(vec3(.80,.16,.02), vec3(1.,.80,.30), hot);
      float plate=smoothstep(.05,.16,ldCell(fl/vec2(20.,13.)+vec2(0.,3.1)));
      float crust=clamp(a*a*1.25+(.5-n)*.9, 0., 1.);
      col=mix(col, vec3(.10,.05,.04)+vec3(.20,.05,.01)*m, plate*crust);
      for(int i=0;i<9;i++){
        vec3 s=stones[i]; if(s.z<=0.) continue;
        col=mix(col, vec3(.14,.06,.04), (1.-smoothstep(s.z+2.,s.z+12.,length(vec2(p.x,across)-s.xy)))*.7);
      }
      col*=.85+.25*sin(t*1.1+p.x*.02);
      col=mix(col, vec3(1.,.55,.12), smoothstep(.80,.96,a)*.5);
      gl_FragColor=vec4(col*1.1, 1.-smoothstep(.92,1.0,a));
    }`;
  /* Surf: a shallow lagoon over sand, turquoise to the middle, light netting on its bed, foam at its edges, glints. */
  const SURF_F = `${RIBBON}
    float ldWave(vec2 q, float t){ return ldF(vec2(q.x-t*18., q.y-t*6.)/vec2(26.,12.))*.6 + ldF(vec2(q.x+t*11.+31., q.y+17.)/vec2(13.,7.))*.4; }
    void main(){
      vec2 p=ldPlane(vP); float t=landB.x, hw=landA.w*.5;
      float across=p.y-ldStream(p.x), a=abs(across)/hw;
      vec2 fl=vec2(p.x, across);
      float h0=ldWave(fl,t), e=1.6, hx=ldWave(fl+vec2(e,0.),t)-h0, hy=ldWave(fl+vec2(0.,e),t)-h0;
      vec3 N=normalize(vec3(-hx*6., 1., hy*6.)), V=normalize(eye-vP), L=normalize(-sunDir), H=normalize(L+V);
      float nh=max(dot(N,H),0.), spec=pow(nh,260.)*2.6+pow(nh,40.)*.16, fres=pow(1.-max(dot(N,V),0.),4.);
      float depth=1.-a*a;
      vec3 col=mix(vec3(.55,.88,.80), vec3(.07,.58,.68), smoothstep(.10,.95,depth));
      float net=abs(sin(ldF(fl/22.+vec2(t*.25,t*.12))*14.)); col+=vec3(.55,.75,.70)*pow(1.-net,6.)*.25*(1.-depth*.4);
      col=mix(col, vec3(.70,.90,.95), clamp(fres*.6+.14*(h0-.35),0.,1.));
      float foam=smoothstep(.78,.97, a+(h0-.47)*.5+.04*sin(t*1.7+p.x/40.));
      col=mix(col, vec3(.96,.98,1.), clamp(foam,0.,1.)*.75);
      float glint=step(.9965,ldH(floor(fl/3.)+floor(t*3.)))*(1.-a);
      col+=spec*vec3(1.,.98,.92)+glint*vec3(1.)*.9;
      col*=ldCloud(p);
      gl_FragColor=vec4(col, (1.-smoothstep(.90,1.0,a))*.96);
    }`;
  /* A farm lane: packed earth with two wheel ruts and a strip of grass up the middle; nothing in it moves. */
  const LANE_F = `${RIBBON}
    void main(){
      vec2 p=ldPlane(vP); float hw=landA.w*.5;
      float across=p.y-ldStream(p.x), a=abs(across)/hw;
      vec3 col=mix(vec3(.50,.38,.25), vec3(.66,.53,.37), ldF(p/18.));
      col*=.86+.24*ldN(p/2.2);
      float rut=1.-smoothstep(.06,.16,abs(a-.48)); col=mix(col, col*vec3(.70,.64,.58), rut*.8);
      col=mix(col, vec3(.38,.46,.18)*(.8+.4*ldN(p/2.5)), (1.-smoothstep(.10,.22,a))*.8);
      col=mix(col, vec3(.60,.58,.54), step(.985,ldH(floor(p/2.6)))*.8);
      col*=ldCloud(p);
      gl_FragColor=vec4(col, 1.-smoothstep(.86,1.0,a));
    }`;

  /* ------------------------------------------------------------------ the engine's material plug-ins */
  function plugins(B, state, theme = THEMES.meadow) {
    const uniforms = () => ({ubo: [{name: "landA", size: 4, type: "vec4"}, {name: "landB", size: 4, type: "vec4"}],
      vertex: "uniform vec4 landA; uniform vec4 landB;", fragment: "uniform vec4 landA; uniform vec4 landB;"});
    /* Each land's ground is its own shader: a define of its own keeps the engine from reusing another land's. */
    const mark = `CRANK_LAND_${theme.key}`;
    class Ground extends B.MaterialPluginBase {
      constructor(material) {super(material, "CrankLandGround", 200, {CRANK_LAND_GROUND: false, [mark]: false}); this._enable(true);}
      getClassName() {return "CrankLandGroundPlugin";}
      prepareDefines(defines) {defines.CRANK_LAND_GROUND = true; defines[mark] = true;}
      getUniforms() {return uniforms();}
      bindForSubMesh(ubo) {ubo.updateFloat4("landA", ...state.A); ubo.updateFloat4("landB", state.t, 0, 0, 0);}
      getCustomCode(type) {
        if (type !== "fragment") return null;
        const code = {CUSTOM_FRAGMENT_DEFINITIONS: theme.ground, CUSTOM_FRAGMENT_UPDATE_DIFFUSE: "baseColor.rgb=ldLand(vPositionW);"};
        if (theme.glow) code.CUSTOM_FRAGMENT_BEFORE_FOG = "color.rgb+=ldGlow(vPositionW);";
        return code;
      }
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
  function models(B, scene, theme = THEMES.meadow) {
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
    const trunk = (h, d0, d1, low = [.20, .14, .09], top = [.36, .26, .16]) => {
      const m = B.MeshBuilder.CreateCylinder("trunk", {height: h, diameterBottom: d0, diameterTop: d1, tessellation: 7}, scene);
      m.position.y = h / 2; m.bakeCurrentTransformIntoVertices();
      return paint(m, (x, y) => lerp(low, top, y / h));
    };
    const cone = (y, h, d, low, top) => {
      const m = B.MeshBuilder.CreateCylinder("cone", {height: h, diameterBottom: d, diameterTop: 0, tessellation: 9}, scene);
      m.position.y = y + h / 2; m.bakeCurrentTransformIntoVertices();
      return paint(m, (x, yy, z) => lerp(low, top, Math.max(0, Math.min(1, (yy - y) / h)) * .8 + .2 * (Math.hypot(x, z) / (d / 2))));
    };
    const merge = (name, parts) => {const m = B.Mesh.MergeMeshes(parts, true, true, undefined, false, false); m.name = name; return m;};
    /* A tuft of blades, leaning outward from its foot, colored from foot to tip (the meadow's reeds; the other lands' grass and grain). */
    const blades = (name, {n = 7, low, top, lean = .10, wd = .028, head = null}) => {
      const mesh = new B.Mesh(name, scene), pos = [], ind = [], nor = [], col = [];
      for (let b = 0; b < n; b++) {
        const ang = b * 2.4 + .3, ln = lean + .05 * (b % 3), hgt = .62 + .38 * ((b * 37) % 10) / 10, bx = Math.cos(ang) * .05, bz = Math.sin(ang) * .05, dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx, at = pos.length / 3;
        for (const [k, w] of [[0, 1], [.5, .7], [1, 0]]) {
          const cx = bx + dx * ln * k * k * hgt, cz = bz + dz * ln * k * k * hgt, cy = hgt * k, tone = lerp(low, top, k), ww = head && k >= .5 ? wd * (k === 1 ? 0 : 2.2) : wd * w;
          for (const side of w ? [-1, 1] : [0]) {pos.push(cx + px * ww * side, cy, cz + pz * ww * side); nor.push(dx * .25, 1, dz * .25); col.push(...(head && k >= .5 ? head : tone), 1);}
        }
        ind.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4);
      }
      const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.colors = col; vd.applyToMesh(mesh); return mesh;
    };
    if (theme.models) return theme.models({B, scene, lerp, paint, blob, trunk, cone, merge, blades});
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
  function layout({w, ph, sw, streamY, rear, front}, theme = THEMES.meadow) {
    let seed = 20261221; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, R = (a, b) => a + (b - a) * rnd();
    const at = (x) => streamAt(x, w, streamY);
    const inRect = (x, y, r, pad = 0) => x > r[0] - pad && x < r[0] + r[2] + pad && y > r[1] - pad && y < r[1] + r[3] + pad;
    const onBoard = (x, y, pad = 0) => inRect(x, y, front, pad) || rear.some((r) => inRect(x, y, r, pad));
    const nearStream = (x, y, pad) => Math.abs(y - at(x)) < sw / 2 + pad;
    const plants = [], clear = (x, y, r, pack) => plants.every((p) => Math.hypot(p.x - x, p.y - y) > (p.r + r) * pack);
    const far = rear.length ? rear[0][1] - 46 : -30;
    /* [x0, x1, y0, y1, how many, how tightly packed, share that are bushes] */
    const strips = [[-300, -42, -260, ph + 260, 84, .52, .18], [w + 42, w + 300, -260, ph + 260, 84, .52, .18], [-42, w + 42, -300, far, 120, .5, .1],
      [-GX + 30, -300, -GYF + 40, ph + GYN - 40, 330, .6, .2], [w + 300, w + GX - 30, -GYF + 40, ph + GYN - 40, 330, .6, .2],
      [-300, w + 300, -GYF + 40, -300, 330, .55, .12], [22, w - 22, ph + 90, ph + GYN - 30, 40, .8, 1]];
    /* what a land sets down before its wood: Goblin Stronghold's palisade and braziers */
    theme.before?.({plants, w, ph, sw, far, at, R, rnd});
    for (const [x0, x1, y0, y1, count, pack, bushes] of strips) for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
      const x = R(x0, x1), y = R(y0, y1), bush = rnd() < bushes, r = bush ? R(12, 19) : R(20, 37), roll = rnd();
      if (onBoard(x, y, r + 14) || nearStream(x, y, r + 30) || !clear(x, y, r, pack) || (theme.allow && !theme.allow(x, y))) continue;
      const turn = R(0, Math.PI * 2);
      plants.push({x, y, r, turn, ...theme.look({bush, roll, R, rnd})});
      i++;
    }
    const tufts = [];
    for (let x = -GX + 20; x < w + GX; x += R(16, 34)) for (const side of [-1, 1]) {
      if (rnd() < .3) continue;
      tufts.push({x: x + R(-5, 5), y: at(x) + side * (sw / 2 + R(5, 13)), r: R(14, 24), turn: R(0, 6.28), tint: [R(.85, 1.1), R(.9, 1.1), R(.8, 1)]});
    }
    for (let i = 0; i < 520; i++) {const x = R(-700, w + 700), y = R(-700, ph + 300); if (!onBoard(x, y, 10) && !nearStream(x, y, 20) && (!theme.allow || theme.allow(x, y))) tufts.push({x, y, r: R(8, 14), turn: R(0, 6.28), tint: [R(.8, 1.05), R(.9, 1.1), R(.7, .95)]});}
    const stones = [];
    for (let i = 0; i < 9; i++) {const x = i < 6 ? R(60, w - 60) : R(-GX + 80, w + GX - 80), across = R(-.3, .3) * sw; stones.push({x, y: at(x) + across, across, r: R(7, 12), turn: R(0, 6.28), water: true});}
    for (let i = 0; i < 46; i++) {const x = R(-GX + 40, w + GX - 40), side = rnd() < .5 ? -1 : 1, y = at(x) + side * (sw / 2 + R(6, 20)); stones.push({x, y, r: R(4, 9), turn: R(0, 6.28), water: false});}
    return {plants, tufts, stones};
  }

  /* The color the land fades to at its far edge: the fog's, and the color of the page behind the canvas
     (crankmagic-stage.css, [data-land]), so the land's edge is never a line. */
  const HAZE = [.66, .77, .74];

  /* ------------------------------------------------------------------ the lands */
  /* EACH LAND (ROB-701): what `build` draws for a landscape's id. A land not named here is drawn as the meadow.
     - ground, glow: the ground's shader (ldLand, and ldGlow for light it gives off); water: the stream's fragment shader;
     - light: the sky's fill and the sun (intensities, the fill's ground color, the sun's color); haze: the far land's
       color, the fog's (and crankmagic-stage.css's --land-haze for that land, the page behind the canvas);
     - models(kit): its meshes, each about 1 tall with its foot at the origin; kinds: one instanced mesh each, by the
       plants of that kind (or `from` the land's tufts or stones), with its wind (`sway`, null for none) and its scale;
     - look: a plant's kind and tint as the layout sets it down; before: what stands first; allow: where nothing stands;
     - motes: what drifts in the air; count: the kinds `info()` reports as trees, bushes, reeds and stones.
     The layout draws from one seeded sequence, so a land is the same for everyone, at every visit. */
  const tint = (R, a = [.82, 1.12], b = [.88, 1.1], c = [.78, 1.05]) => [R(...a), R(...b), R(...c)];
  const THEMES = {
    meadow: {key: "MEADOW", ground: LAND, water: WATER_F, waterName: "land water", haze: HAZE,
      light: {fill: .56, ground: [.30, .36, .26], sun: .58},
      look: ({bush, roll, R, rnd}) => ({kind: bush ? "bush" : roll < .58 ? "broadleaf" : roll < .78 ? "round" : "pine", tint: tint(R), blossom: !bush && rnd() < .03}),
      kinds: {
        broadleaf: {name: "land leaves", sway: 1, scale: (p) => p.r / .30 / U},
        round: {name: "land round leaves", sway: 1.1, scale: (p) => p.r / .30 / U},
        pine: {name: "land pine", sway: .6, scale: (p) => p.r / .25 / U * 1.15},
        bush: {name: "land bush", sway: .55, scale: (p) => p.r / .34 / U},
        tuft: {name: "land reeds", sway: 2.2, twoSided: true, from: "tufts", shadow: false, scale: (p) => p.r / U},
        stone: {name: "land stone", sway: null, from: "stones", lift: -.02, scale: (p) => p.r / .5 / U}},
      motes: {colors: [[0, 1, .97, .78, 0], [.25, 1, .97, .78, .5], [.75, .92, 1, .85, .42], [1, 1, 1, 1, 0]], size: [.045, .1], life: [5, 10], rate: 26, gravity: [0, 0, 0], dir: [[.5, .02, .05], [1, .14, .3]]},
      count: {trees: ["broadleaf", "round", "pine"], bushes: ["bush"], reeds: ["tuft"], stones: ["stone"]}},

    /* Inspired by the Goblin Stronghold room: a volcanic waste at night, a river of lava, a spiked palisade with braziers. */
    "goblin-stronghold": {key: "GOBLIN", ground: LAND_GOBLIN, glow: true, water: LAVA_F, waterName: "land lava", haze: [.16, .12, .11],
      light: {fill: .36, ground: [.18, .10, .07], sun: .52, sunColor: [1, .74, .56]},
      look: ({bush, roll, R}) => ({kind: bush ? "boulder" : roll < .55 ? "crag" : "snag", tint: tint(R, [.85, 1.1], [.85, 1.05], [.85, 1])}),
      /* the palisade: stakes across the far side behind the other players' boards, gapped at a gate with a brazier at
         each post; and a brazier at each bank of the lava past the plane's two sides */
      before: ({plants, w, sw, far, at, R}) => {
        const y0 = Math.min(far - 70, -120);
        for (let x = -260; x <= w + 260; x += R(17, 22)) {
          if (Math.abs(x - w / 2) < 46) continue;
          plants.push({x, y: y0 + Math.sin(x / 170) * 14 + R(-3, 3), r: 10, k: R(1.25, 1.6), kind: "stake", turn: R(0, 6.28), tint: tint(R, [.85, 1.1], [.85, 1.05], [.85, 1])});
        }
        for (const [x, y] of [[w / 2 - 74, y0 + 30], [w / 2 + 74, y0 + 30], [-90, at(-90) - sw / 2 - 64], [w + 90, at(w + 90) - sw / 2 - 64], [-90, at(-90) + sw / 2 + 64], [w + 90, at(w + 90) + sw / 2 + 64]])
          plants.push({x, y, r: 22, k: 1.5, kind: "brazier", turn: R(0, 6.28), tint: [1, 1, 1]});
      },
      models: ({B, scene, paint, blob, trunk, cone, merge, blades}) => {
        const R0 = [.07, .06, .06], R1 = [.32, .27, .24], W0 = [.14, .09, .05], W1 = [.34, .22, .12], I0 = [.10, .09, .08], I1 = [.30, .25, .21];
        const bough = (h, d, base, tilt, yaw) => {
          const m = B.MeshBuilder.CreateCylinder("bough", {height: h, diameterBottom: d, diameterTop: d * .3, tessellation: 5}, scene);
          m.position.y = h / 2; m.bakeCurrentTransformIntoVertices(); m.rotation.set(0, yaw, tilt); m.position.set(0, base, 0); m.bakeCurrentTransformIntoVertices();
          return paint(m, () => [.11, .09, .08]);
        };
        const bowl = () => {const m = B.MeshBuilder.CreateCylinder("bowl", {height: .16, diameterBottom: .16, diameterTop: .44, tessellation: 9}, scene); m.position.y = .5; m.bakeCurrentTransformIntoVertices(); return paint(m, (x, y) => (y > .55 ? I1 : I0));};
        const flame = (x, z, y, h, d) => {const m = cone(y, h, d, [1, .42, .05], [1, .88, .42]); m.position.set(x, 0, z); m.bakeCurrentTransformIntoVertices(); return m;};
        return {
          crag: merge("land crag", [blob({r: .34, y: .48, sy: 1.6, seed: 21, low: R0, top: R1}), blob({r: .22, x: .22, y: .3, z: .08, sy: 1.4, seed: 22, low: R0, top: R1}), blob({r: .18, x: -.2, y: .22, z: -.1, sy: 1.2, seed: 23, low: R0, top: R1})]),
          snag: merge("land snag", [trunk(.72, .10, .035, [.07, .06, .05], [.20, .16, .13]), bough(.34, .045, .36, .9, 0), bough(.30, .04, .46, -.8, 1.2), bough(.26, .035, .55, .7, 2.6), bough(.22, .03, .62, -.6, 4.1)]),
          boulder: merge("land boulder", [blob({r: .5, y: .2, sy: .62, seed: 24, low: R0, top: R1, fine: 3})]),
          stake: merge("land stake", [trunk(.75, .11, .10, W0, W1), cone(.75, .25, .11, W1, [.08, .06, .05])]),
          brazier: merge("land brazier", [trunk(.42, .07, .06, I0, I1), bowl(), blob({r: .17, y: .55, sy: .45, seed: 25, low: [.30, .06, .02], top: [.70, .18, .04]})]),
          fire: merge("land fire", [flame(0, 0, .5, .46, .30), flame(.08, .05, .5, .32, .18), flame(-.07, -.04, .5, .36, .2)]),
          tuft: blades("land ash grass", {low: [.10, .08, .06], top: [.42, .31, .18]}),
          stone: merge("land basalt", [blob({r: .5, y: .16, sy: .5, seed: 12, low: [.08, .07, .07], top: [.32, .28, .26]})])};
      },
      kinds: {
        crag: {name: "land crag", sway: null, scale: (p) => p.r / .34 / U * 1.2},
        snag: {name: "land snag", sway: .35, scale: (p) => p.r / .30 / U * 1.1},
        boulder: {name: "land boulder", sway: null, scale: (p) => p.r / .34 / U},
        stake: {name: "land stake", sway: null, scale: (p) => p.k},
        brazier: {name: "land brazier", sway: null, scale: (p) => p.k},
        fire: {name: "land fire", sway: 1.6, glow: true, from: "brazier", shadow: false, scale: (p) => p.k},
        tuft: {name: "land ash grass", sway: 1.6, twoSided: true, from: "tufts", shadow: false, scale: (p) => p.r / U * .9},
        stone: {name: "land basalt", sway: null, from: "stones", lift: -.02, scale: (p) => p.r / .5 / U}},
      motes: {colors: [[0, 1, .55, .15, 0], [.2, 1, .62, .2, .9], [.7, 1, .35, .08, .6], [1, .6, .1, .05, 0]], size: [.035, .085], life: [3, 7], rate: 34, gravity: [0, .06, 0], dir: [[.15, .5, .05], [.45, 1.1, .25]]},
      count: {trees: ["crag", "snag"], bushes: ["boulder", "stake", "brazier"], reeds: ["tuft"], stones: ["stone"]}},

    /* Inspired by the Island room: a beach of pale sand, a turquoise lagoon for the stream, palms, and the sea past them. */
    island: {key: "ISLAND", ground: LAND_ISLAND, water: SURF_F, waterName: "land surf", haze: [.74, .86, .90],
      light: {fill: .62, ground: [.50, .46, .36], sun: .74, sunColor: [1, .97, .90]},
      look: ({bush, roll, R}) => ({kind: bush ? "shrub" : roll < .8 ? "palm" : "rock", tint: tint(R, [.86, 1.1], [.9, 1.08], [.84, 1.04])}),
      allow: (x, y) => y > -690,
      models: ({B, scene, lerp, paint, blob, merge, blades}) => {
        /* a palm: a trunk that leans and bows, nine fronds that arch out and droop, a cluster of nuts under them */
        const path = Array.from({length: 9}, (_, i) => {const t = i / 8; return new B.Vector3(.2 * t * t, .95 * t, 0);});
        const stem = paint(B.MeshBuilder.CreateTube("palm trunk", {path, radiusFunction: (i) => .055 - .022 * i / 8, tessellation: 6, cap: B.Mesh.CAP_START}, scene), (x, y) => lerp([.36, .27, .17], [.58, .47, .32], y) .map((v) => v * (.9 + .12 * Math.sin(y * 60))));
        const fronds = new B.Mesh("palm fronds", scene);
        {
          const pos = [], ind = [], nor = [], col = [], cx = .2, cy = .95;
          for (let f = 0; f < 9; f++) {
            const a = f * Math.PI * 2 / 9 + .3 * Math.sin(f * 1.7), dx = Math.cos(a), dz = Math.sin(a), at = pos.length / 3, len = .42 + .06 * Math.sin(f * 2.3);
            for (let s = 0; s <= 5; s++) {
              const u = s / 5, d = len * u, y = cy + .14 * u - .36 * u * u, wd = .08 * Math.sin(Math.PI * Math.min(1, u * 1.1)) + .008, tone = lerp([.14, .34, .11], [.46, .67, .22], u);
              for (const side of [-1, 1]) {pos.push(cx + dx * d - dz * wd * side, y, dz * d + dx * wd * side); nor.push(0, 1, 0); col.push(...tone, 1);}
              if (s) {const k = at + 2 * s; ind.push(k - 2, k - 1, k, k - 1, k + 1, k);}
            }
          }
          const vd = new B.VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.colors = col; vd.uvs = new Array(pos.length / 3 * 2).fill(0); vd.applyToMesh(fronds);
        }
        const nut = (x, z) => blob({r: .045, x: .2 + x, y: .9, z, seed: 31 + x * 9, low: [.22, .16, .08], top: [.42, .32, .16], fine: 1});
        return {
          palm: merge("land palm", [stem, fronds, nut(.03, .02), nut(-.03, .03), nut(0, -.035)]),
          shrub: merge("land shrub", [blob({r: .32, y: .24, sy: .78, seed: 32, low: [.10, .30, .10], top: [.44, .64, .22], fine: 3}), blob({r: .22, x: .22, y: .18, z: .05, sy: .8, seed: 33, low: [.10, .30, .10], top: [.50, .66, .24]})]),
          rock: merge("land rock", [blob({r: .5, y: .18, sy: .6, seed: 34, low: [.30, .27, .24], top: [.64, .60, .54], fine: 3})]),
          tuft: blades("land beach grass", {low: [.40, .42, .20], top: [.82, .80, .50]}),
          stone: merge("land pebble", [blob({r: .5, y: .16, sy: .5, seed: 12, low: [.55, .52, .48], top: [.88, .85, .78]})])};
      },
      kinds: {
        palm: {name: "land palm", sway: 1.3, twoSided: true, scale: (p) => p.r / .30 / U * 1.1},
        shrub: {name: "land shrub", sway: .55, scale: (p) => p.r / .34 / U},
        rock: {name: "land rock", sway: null, scale: (p) => p.r / .5 / U * 1.2},
        tuft: {name: "land beach grass", sway: 2.0, twoSided: true, from: "tufts", shadow: false, scale: (p) => p.r / U},
        stone: {name: "land pebble", sway: null, from: "stones", lift: -.02, scale: (p) => p.r / .5 / U}},
      motes: {colors: [[0, 1, 1, 1, 0], [.3, 1, 1, .95, .55], [.7, .9, 1, 1, .4], [1, 1, 1, 1, 0]], size: [.03, .07], life: [4, 8], rate: 14, gravity: [0, 0, 0], dir: [[.6, .02, .05], [1.1, .1, .3]]},
      count: {trees: ["palm"], bushes: ["shrub", "rock"], reeds: ["tuft"], stones: ["stone"]}},

    /* Inspired by the Golden Fields room: ripe wheat to every side, a farm lane for the stream, haystacks and a few oaks. */
    "golden-fields": {key: "FIELDS", ground: LAND_FIELDS, water: LANE_F, waterName: "land lane", haze: [.84, .80, .66],
      light: {fill: .60, ground: [.42, .34, .18], sun: .70, sunColor: [1, .94, .80]},
      look: ({bush, roll, R}) => ({kind: bush ? "haystack" : roll < .86 ? "wheat" : "oak", tint: tint(R, [.88, 1.1], [.88, 1.08], [.8, 1.05])}),
      models: ({blob, trunk, merge, blades}) => ({
        wheat: blades("land wheat", {n: 11, low: [.50, .36, .12], top: [.92, .76, .38], lean: .08, wd: .032, head: [.88, .70, .30]}),
        haystack: merge("land haystack", [blob({r: .45, y: .3, sy: .75, seed: 41, low: [.55, .40, .14], top: [.92, .76, .38], fine: 3})]),
        oak: merge("land oak", [trunk(.4, .08, .05), blob({r: .33, y: .64, sy: .95, seed: 42, low: [.16, .30, .09], top: [.52, .62, .24], fine: 3}), blob({r: .2, x: .2, y: .52, z: -.1, seed: 43, low: [.16, .30, .09], top: [.52, .62, .24]}), blob({r: .18, x: -.19, y: .56, z: .12, seed: 44, low: [.16, .30, .09], top: [.52, .62, .24]})]),
        tuft: blades("land verge grass", {low: [.22, .30, .10], top: [.62, .66, .30]}),
        stone: merge("land field stone", [blob({r: .5, y: .16, sy: .5, seed: 12, low: [.40, .36, .30], top: [.72, .68, .60]})])}),
      kinds: {
        wheat: {name: "land wheat", sway: 2.0, twoSided: true, shadow: false, scale: (p) => p.r / U * 2.6},
        haystack: {name: "land haystack", sway: null, scale: (p) => p.r / .45 / U},
        oak: {name: "land oak", sway: 1, scale: (p) => p.r / .30 / U},
        tuft: {name: "land verge grass", sway: 2.2, twoSided: true, from: "tufts", shadow: false, scale: (p) => p.r / U},
        stone: {name: "land field stone", sway: null, from: "stones", lift: -.02, scale: (p) => p.r / .5 / U}},
      motes: {colors: [[0, 1, .92, .62, 0], [.25, 1, .9, .6, .55], [.75, .96, .86, .55, .4], [1, 1, 1, 1, 0]], size: [.035, .08], life: [5, 10], rate: 30, gravity: [0, 0, 0], dir: [[.6, .02, .05], [1.1, .16, .3]]},
      count: {trees: ["oak"], bushes: ["haystack"], reeds: ["wheat", "tuft"], stones: ["stone"]}}};
  for (const [id, t] of Object.entries(THEMES)) t.id = id;

  /* ------------------------------------------------------------------ build */
  /** Build a landscape in the stage's scene, for the plane `geometry()` laid out (all in plane pixels): its width and
      length, the y of its resting center, the stream's y and width, the boards' rectangles, and the camera's resting
      distance. `most` is the longest the plane can be made (the ground is laid for it, so a stretch under way has land
      under it before the land is built again). `quality` 1 is the stage's for a machine drawing in software: a smaller
      shadow map. Returns `time(seconds)`, `motion(on)`, `measure()` (the engine's own frame timers, for
      tools/board-shots.mjs), `info()`, `streamAt(x)`, `spec` (the layout it was built for) and `dispose()`, which puts
      the scene's two lights and its fog back as they were for a table. */
  function build(B, scene, id, {engine, camera, width, length, most = length, cy, streamY, streamWidth, rear = [], front, distance, quality = 2} = {}) {
    const w = width, ph = length, sw = streamWidth, owned = [], started = performance.now(), longest = Math.max(ph, most);
    const keep = (x) => {owned.push(x); return x;};
    const X = (x) => (x - w / 2) / U, Z = (y) => -(y - cy) / U;
    const state = {A: [w, cy, streamY, sw], t: 0}, theme = THEMES[id] || THEMES.meadow;
    const {Ground, Plant} = plugins(B, state, theme), {plants, tufts, stones} = layout({w, ph, sw, streamY, rear, front}, theme);

    /* light: a sky fill and a sun from the near left, so shadows fall away to the right */
    const fill = scene.getLightByName("sky"), sun = scene.getLightByName("key"), dir = new B.Vector3(.52, -1, .30).normalize();
    const was = {fill: fill.intensity, ground: fill.groundColor.clone(), sun: sun.intensity, dir: sun.direction.clone(), pos: sun.position.clone(), fog: scene.fogMode, sunColor: sun.diffuse.clone()};
    const lit = theme.light;
    fill.intensity = lit.fill; fill.groundColor = new B.Color3(...lit.ground); sun.intensity = lit.sun; sun.direction = dir; if (lit.sunColor) sun.diffuse = new B.Color3(...lit.sunColor);
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = new B.Color3(...theme.haze); scene.fogStart = distance / U * 1.09; scene.fogEnd = distance / U * 1.62;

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
    const waterName = theme.key === "MEADOW" ? "crankLandWater" : `crankLand${theme.key}`;
    B.Effect.ShadersStore.crankLandWaterVertexShader = WATER_V; B.Effect.ShadersStore[`${waterName}FragmentShader`] = theme.water;
    const water = keep(new B.ShaderMaterial(theme.waterName, scene, {vertex: "crankLandWater", fragment: waterName}, {attributes: ["position"], uniforms: ["world", "viewProjection", "landA", "landB", "eye", "sunDir", "stones"], needAlphaBlending: true}));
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
    const M = models(B, scene, theme);
    const material = (name, sway, twoSided = false, glow = false) => {
      const m = keep(new B.StandardMaterial(name, scene)); m.specularColor = new B.Color3(0, 0, 0); m.diffuseColor = new B.Color3(1, 1, 1); m.backFaceCulling = !twoSided;
      if (glow) m.disableLighting = true;   /* a fire lights itself: its own colors at full strength, the sun's shading none */
      if (sway !== null) {m.landPlugin = new Plant(m, sway); m.shadowDepthWrapper = keep(new B.ShadowDepthWrapper(m, scene));}
      return m;
    };
    const mats = Object.fromEntries(Object.entries(theme.kinds).map(([kind, k]) => [kind, material(k.name, k.sway, !!k.twoSided, !!k.glow)]));
    const counts = {}, tris = {};
    const stand = (kind, list, scaleOf, lift = 0, casts = true) => {
      const mesh = keep(M[kind]), n = list.length, mat = new Float32Array(16 * n), col = new Float32Array(4 * n), up = B.Vector3.Up();
      list.forEach((p, i) => {
        const k = scaleOf(p);
        B.Matrix.Compose(new B.Vector3(k, k, k), B.Quaternion.RotationAxis(up, p.turn), new B.Vector3(X(p.x), lift, Z(p.y))).copyToArray(mat, 16 * i);
        const t = p.blossom ? [1.5, .95, 1.25] : p.tint || [1, 1, 1]; col.set([t[0], t[1], t[2], 1], 4 * i);
      });
      mesh.material = mats[kind]; mesh.thinInstanceSetBuffer("matrix", mat, 16, true); mesh.thinInstanceSetBuffer("color", col, 4, true);
      mesh.alwaysSelectAsActiveMesh = true; mesh.receiveShadows = true; mesh.isPickable = false;
      if (casts) shadows.addShadowCaster(mesh);
      counts[kind] = n; tris[kind] = mesh.getTotalIndices() / 3 * n;
    };
    /* every kind of the land's, an instance where the layout set one: its plants by kind, or the land's tufts or stones */
    const lists = {tufts, stones};
    for (const [kind, k] of Object.entries(theme.kinds)) stand(kind, lists[k.from] || plants.filter((p) => p.kind === (k.from || kind)), k.scale, k.lift || 0, k.shadow !== false);

    /* motes in the air, drifting with the wind: started only while the land moves (reduced motion holds everything) */
    const speck = keep(new B.DynamicTexture("land mote", 32, scene, false));
    {const c = speck.getContext(), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); speck.update(); speck.hasAlpha = true;}
    const motes = keep(new B.ParticleSystem("land motes", 240, scene)); motes.particleTexture = speck;
    motes.emitter = new B.Vector3(X(w / 2), 0, Z(ph / 2)); motes.minEmitBox = new B.Vector3(-(w / 2 + 260) / U, .3, -(ph / 2 + 160) / U); motes.maxEmitBox = new B.Vector3((w / 2 + 160) / U, 2.6, (ph / 2 + 300) / U);
    const air = theme.motes;
    air.colors.forEach(([at, ...c]) => motes.addColorGradient(at, new B.Color4(...c)));
    motes.minSize = air.size[0]; motes.maxSize = air.size[1]; motes.minLifeTime = air.life[0]; motes.maxLifeTime = air.life[1]; motes.emitRate = air.rate; motes.gravity = new B.Vector3(...air.gravity);
    motes.direction1 = new B.Vector3(...air.dir[0]); motes.direction2 = new B.Vector3(...air.dir[1]); motes.minEmitPower = .25; motes.maxEmitPower = .7; motes.updateSpeed = .016;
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
      info: () => ({id, land: theme.id, ...Object.fromEntries(Object.entries(theme.count).map(([what, kinds]) => [what, kinds.reduce((n, k) => n + (counts[k] || 0), 0)])),
        triangles: Math.round(Object.values(tris).reduce((a, b) => a + b, 0)), shadowMap: mapSize, drawCalls: scope?.drawCallsCounter?.current ?? null, buildMs: built, moving,
        engineFrameMs: gpu ? Math.round(scope.frameTimeCounter.lastSecAverage * 100) / 100 : null, gpuFrameMs: gpu && gpu.gpuFrameTimeCounter.lastSecAverage > 0 ? Math.round(gpu.gpuFrameTimeCounter.lastSecAverage / 1e4) / 100 : null}),
      dispose() {
        scope?.dispose(); gpu?.dispose(); motes.stop();
        for (const x of owned.reverse()) try {x.dispose();} catch {/* already gone with its mesh */}
        fill.intensity = was.fill; fill.groundColor = was.ground; sun.intensity = was.sun; sun.direction = was.dir; sun.position = was.pos; scene.fogMode = was.fog; sun.diffuse = was.sunColor;
        sun.autoUpdateExtends = sunWas.auto; sun.autoCalcShadowZBounds = sunWas.z; sun.shadowOrthoScale = sunWas.scale;
      }};
  }
  root.CrankLand = Object.freeze({build, streamAt, HAZE, lands: Object.freeze(Object.keys(THEMES))});
})(globalThis);
