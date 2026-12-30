/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
 * The live Babylon table. Cards, seat controls, hand and decisions remain accessible DOM.
 * One geometry model positions both the canvas mats and the DOM content.
 * A background is a landscape: the boards lie on land the engine draws (crankmagic-stage-land.js), or on its still where
 * the browser draws without a graphics card. Until ROB-705 a background could also be a filmed room with a table in it.
 */
(function (root) {
  "use strict";
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number(n) || 0));
  /* THE CAMERA (Rob, 2026-10-25: the wheel zooms, a mat drags the view across the table, a held right button "looks" at
     a place). One pinhole camera in table pixels -- x to the right, y up, z away from the viewer, the table's center at
     the origin -- gives the Babylon camera and every DOM surface's matrix3d, so the cards stay on the table whatever the
     camera does. At rest it is the camera this file always had: `tilt` from straight down, `zoom` its focal length, the
     plane's center at `screenY` of the height (ON A LANDSCAPE, below). `pan` moves the point it looks at across the table ({x, y} in plane pixels, y
     toward the viewer); `look` is the head-look's offset from there: the eye moved by {x, y, z} and turned by `yaw`
     (toward +x) and `pitch` (down).
     THE PERSON'S SIDE, LENGTHENED (Rob, 2026-10-25: "expand the table (and their mat size automatically in proportion)
     ... to increase / decrease the length of the table on their side ... all the way down, underneath the hand's cards,
     to the padding at the screen edge"). `reach` is how much longer the table runs on the near side, as a share of its
     resting length `base`. The far side, the opponents' mats and the camera stay where they are -- the table's resting
     center (cx, cy) is still the world's origin -- and the front mat grows by the same length, its cards with it
     (place's --stage-card). The longest is the one whose near edge, seen by the resting camera at this tilt and 100%,
     lies REACH_PAD px above the bottom of the screen (`reachMost`): zooming or moving the view never shortens the table.
     The shortest is the length it always had, where the front mat's captions are already at 10px. */
  const REACH_PAD=8;
  /* ON A LANDSCAPE (ROB-681; Rob, 2026-12-21: "a stream that is running through the canvas 80% up to the canvas, and on
     the top side, the 20% side of the canvas, are the other 3 players' boards, and the active view is the bottom 80%";
     2026-12-22: "an enjoyable, open play surface screenwide"). Every background is a landscape since ROB-705, and the
     plane is laid out for one; a filmed room's table, laid out as below was not, went with the rooms:
       - the picture sits higher: the plane's resting center at `screenY` of the height, not the 43% a room's table had,
         so the other players' boards are at the top. Their far edge is never above `top` px down the stage. That was
         96 while the action pop-up lay over the top of the stage (12 down; 60 tall, 80 where it has a second line, as
         "Yield this turn" has): a board behind it had cards nobody could see or press (ROB-682). ROB-700 laid the
         pop-up over the stream (Rob, 2026-12-26: "Move the button over the river"); since ROB-752 it is under the
         ribbon again (Rob, 2026-12-28: "15% down from the top") and the host says how far down it reaches
         (`landTop`), where those boards begin. `top`, 24 px, is what a board keeps from the stage's edge with none. Worked out for the resting
         camera at this tilt alone, as `reachMost` is: a zoom or a pan never moves it;
       - the other players' boards take `rear` of the resting length, not 24%;
       - a stream runs between their boards and yours: `stream` px more between them (90 while the action pop-up lay over
         it; 64 since December 28, 2026, when it went back under the ribbon and your board gave up the room), the water `streamWidth` wide down
         the middle of that gap (`land.streamY`, plane pixels);
       - the longest your side runs is also the length at which its near corners are `side` px inside the stage's sides:
         a low camera widens the near edge, and the bottom of the screen alone would let it past them. */
  const LAND=Object.freeze({screenY:.355,rear:.266,back:.076,stream:64,streamLeast:34,streamWidth:54,streamThin:34,rearLeast:.15,rearDrawn:.72,cardsDrawn:.85,top:24,side:12,edge:22,foot:18});
  /* THE OTHER PLAYERS' BOARDS, TALLER, AND THE PLAYABLE AREA (ROB-700; Rob, 2026-12-25: "The opponent's boards should be
     about 40% increased height, pushing the trees at the top back. And we should add a slider in camera. For playable
     area. And when that is at max, the trees are 1/3 the width on each side and height above and below the playable
     area as it currently is").
       - `rear` was .19 of the resting length and is 1.4 times that. The boards grow away from you, not toward you: the
         plane runs `back` of the resting length farther at its far end, its center with it, so the stream and your
         board are drawn where they were and the trees past the far edge stand that much farther back. (Where the
         far edge is already at `top` -- a camera lower than some 45 degrees -- there is no farther back on the
         screen, and the picture comes down by the difference.)
       - `area` is the playable area, a percent of today's: AREA is the least, today's and the most.
         BELOW 100 the boards are that much narrower across, yours and the row of the others, in the middle of the
         plane; the land's trees stand in to their sides (crankmagic-stage-land.js lays them from the boards). Nothing
         else moves: the camera, the stream and the lengths are today's.
         ABOVE 100 the land around the boards gives way on all four sides at once. At 100 the resting camera leaves
         four margins: above the other players' far edge (T), under your board's near edge at its longest (B), and
         beside the boards at those two edges (far and near). Each is multiplied by one number, 1 at 100 and AREA_TREES
         at the most, and the camera that draws the boards with exactly those margins is worked out: it stands farther
         off with a longer lens (the far end of a tilted board is narrower on the screen, and the only way to widen it
         without the near end leaving the screen is to flatten the view), and the plane is longer at both ends. One
         such camera exists for each way of setting the plane's center between the two edges; the one kept has the
         center where it was, as a share of the way, so the boards are seen from the angle they were.
         Two margins have floors: the far edge never rises above `top`, and your near
         edge stops REACH_PAD + `foot` above the bottom of the stage, as it does today at its longest under a high camera.
         The plane is not turned on a landscape (`rotation` is 0 there); were it, the area would be today's.
         ABOVE 130 (Rob, 2026-12-28, after going to 130: "I would like to increase that maximum to 200%, which means the
         trees would disappear further to create even more playable space"). To 130 nothing is changed, so an area kept
         before is drawn as it was. From there to 200 (AREA_WIDE, 0 to 1 on the way): the land's margins go on from a
         third of what they were to an eighth; the other players' boards go from `rear` to `rearLeast` of the resting
         length and are drawn at `rearDrawn` of their size (a surface's `drawn`: every row, count and name plate of theirs
         still stands in it, `rearMin`, only smaller), and the stream goes from `stream` and `streamWidth` to `streamLeast`
         and `streamThin`: all of that is your board's. Your own cards go to `cardsDrawn` of their size, so the board holds
         more of them (Camera's Cards slider draws them larger again); and the trees stand back past the edge of the screen (`land.open`: how much
         farther behind the boards they begin, plane pixels). */
  const AREA=Object.freeze([70,100,200]), AREA_TREES=1/3, AREA_WIDE=130, AREA_TREES_LEAST=1/8;
  /* THE OTHER PLAYERS' ROWS CLEAR THEIR NAME PLATE (ROB-700). A board of theirs is its rows and, under them, its name
     plate. Its cards were sized from the board's height as if the plate were 28 px; it is 49, so the last row and the
     piles' counts ran under the plate (at every window size before the boards were made taller, and in a window 720
     high after). On a landscape the host says what the plate and the gap over it take (`rearLabel`), and a card is no
     wider than lets every row stand over the plate: the rows are REAR_ROWS[0] px and REAR_ROWS[1] card widths high
     (two rows of permanents, the line between, the lands with a turned stack, the piles with their counts; measured
     at 27, 35 and 44 px cards: 137, 161 and 187). Where the smallest card a board may draw still does not fit, the
     host asks for a taller board (`rearMin`), as it always has for one row. */
  const REAR_ROWS=Object.freeze([58,2.95]);
  /* THE OPPONENTS' BOARDS AND CARDS, LARGER (ROB-777; Rob, 2026-12-29: "Need an option in Camera to 'Increase Opponent Boards' and Increase Opponent Cards
     sizes"). Two percents of today's, `boards` and `foes`, and 100 of each lays the game out as it was. The boards take their room from your side alone, whose
     cards are sized from what is left: your side keeps `keep` of the length it has at 100 in 3D, and in Focus of the height of its room. That is how large the
     boards may be (`others.most`). `boards` is a board's height (and in Focus its width, 16:9 until the row is full); a taller board stands more rows of the
     same cards. `foes` is the size of the cards on it: where the rows would no longer stand in the board, the board is made as tall as they need, up to the
     same most. A card is no wider than leaves `across` of them side by side beside the piles. */
  const OTHERS=Object.freeze({least:100,most:500,keep:.7,across:4});
  /* A Focus thumbnail reads its land stack's count aloud and does not show it; a card made at least this wide (px, times the text size chosen) has the room, and does. */
  const COUNT_CARD=40;
  /* REAR_ROWS was measured on cards of 27 to 44 px. At 60 its rows stood 2 px past the board's foot, where a seat's marker outline is (3 px, inside the board):
     a larger card has this many card widths more, and the piles' counts stand clear of the line. */
  const LARGER_PER=.17;
  /* YOUR ROWS STAND ON YOUR BOARD (ROB-782). The strip of a fight takes the stage's height: at 1366x640 your board was 138 px of the 169 its rows and piles need at
     their smallest card, and 96 beside the largest opponents, so your library and graveyard hung 10 and 32 px under the window. The host says what your rows need
     (`frontMin`). Where they have less, the room between the boards gives first: the stream goes toward the width it has at a 200% area, and the bank beside it
     from BANK[0] to BANK[1]. And the opponents' boards are made larger only from what your rows do not need. Where that is not enough (as the move into the fight
     begins, and at a 200% area) your board is laid out as tall as its rows need and drawn that much smaller, as the others' boards are, down to FRONT_LEAST: so the
     rows end on the board, and the board in the window, however wide a computer's fonts draw the numbers the cards must hold. */
  const BANK=Object.freeze([22,10]), FRONT_LEAST=.6;
  const larger=o=>o.height>o.rest||o.card>o.cardRest;
  const percent=v=>clamp(Number(v)||OTHERS.least,OTHERS.least,OTHERS.most)/100;
  /* From the height at 100, the most, and the rows' two numbers (`pad` px and `per` card widths high): the boards' height and the cards' width, and their mosts. */
  function othersAt({rest,most,card,pad,per,wide,boards,foes}) {
    const cardMost=Math.max(card,Math.min((most-pad)/per,wide)), want=Math.min(card*percent(foes),cardMost);
    const need=want>card?Math.min(most,pad+want*per):rest, height=Math.max(rest,Math.min(most,Math.max(rest*percent(boards),need)));
    return {rest,most,height,least:Math.max(rest,need),card:want,cardRest:card,cardMost};
  }
  /* How far behind the others' boards the wood begins (crankmagic-stage-land.js, layout's `far`), and the room its crowns need to be off the screen. */
  const WOOD=Object.freeze([46,70]);
  /* Where the land's haze begins and is whole, in resting camera distances (crankmagic-stage-land.js sets the engine's fog by the same two). */
  const LAND_HAZE=Object.freeze([1.09,1.62]);
  function geometry(width, height, {tilt = 40, zoom = 100, seats = 3, rotation = 0, pan = null, look = null, reach = 0, rearMin = 0, land = null, area = 100, landTop = 0, boards = 100, foes = 100, rearLabel = 0, rearCard = 0, frontMin = 0} = {}) {
    const w=Math.max(1,width), h=Math.max(1,height), angle=clamp(tilt,0,TILT_LIMIT)*Math.PI/180;
    const yaw=clamp(rotation,-180,180)*Math.PI/180, c=Math.cos(yaw), q=Math.sin(yaw);
    const sin=Math.sin(angle), cos=Math.cos(angle);
    /* `span` is the height the shares are of; `base` the plane's resting length: `back` more, at its far end. */
    const span=h*.88, base=span*(1+LAND.back), cx=w/2, d0=Math.max(w,h)*2.5, cy0=span/2+base-span;
    const play=Math.abs(q)<1e-9?clamp(Number(area)||100,AREA[0],AREA[2]):100;
    /* The resting camera: the scale at the plane's center, how far off it stands, the center's place on the plane and on the screen. */
    let rs=.902, distance=d0, cy=cy0;
    /* The far boards' far edge (plane y 18) under the resting camera is at screenY less `farUp`. */
    const farZ=c*(cy-18), farUp=rs*distance*farZ*cos/(distance+farZ*sin);
    /* What lies over the top of the stage, the action pop-up (ROB-752), pushes the far edge down: the host says how far (`landTop`). */
    const top=Math.max(LAND.top,Number(landTop)||0), wide=clamp((play-AREA_WIDE)/(AREA[2]-AREA_WIDE),0,1);
    let screenY=Math.max(h*LAND.screenY,top+farUp);
    /* The resting camera's ray through the bottom of the screen less the pad, down the middle of the view, meets the
       table's plane at world depth Z: the farthest the near edge may come toward the viewer. */
    const rest=Math.PI/2-angle, b0=(h-REACH_PAD-screenY)/(rs*distance), ry=-Math.sin(rest)-b0*Math.cos(rest), rz=Math.cos(rest)-b0*Math.sin(rest);
    const edgeZ=ry<0?-distance*sin+(distance*cos/-ry)*rz:-Infinity;
    /* The depth at which the resting camera draws your board's near corners `side` px inside the stage. */
    const sideZ=sin>1e-6?(rs*distance*(cx-LAND.edge)/Math.max(1,cx-LAND.side)-distance)/sin:-Infinity;
    const reachSide=c*-sideZ+cy-base+LAND.foot;
    let reachMost=Math.max(0,Math.min(span,c*-edgeZ+cy-base,reachSide));
    if(play>100){
      /* The four margins at 100, measured down the middle of the view and at the boards' own edges (`edge` in from the plane's). */
      const mu=play<=AREA_WIDE?1-(1-AREA_TREES)*(play-100)/(AREA_WIDE-100):AREA_TREES+(AREA_TREES_LEAST-AREA_TREES)*wide, Zt=cy-18, Zb=cy-(base+reachMost-LAND.foot);
      const yAt=Z=>screenY-rs*d0*Z*cos/(d0+Z*sin), half=Z=>rs*d0*(cx-LAND.edge)/(d0+Z*sin);
      const T0=yAt(Zt), B0=h-yAt(Zb), Sf=cx-half(Zt), Sn=cx-half(Zb), H0=h-B0-T0;
      if(H0>1&&Zt-Zb>1&&Sn>0&&Sf>=Sn&&cos>1e-6){
        const T=Math.max(Math.min(T0,top),mu*T0), B=Math.max(Math.min(B0,REACH_PAD+LAND.foot),mu*B0), H=h-B-T;
        const near=cx-mu*Sn, rho=(cx-mu*Sf)/near, kappa=near/(cx-LAND.edge), phi=-Zb/(Zt-Zb);
        distance=d0*(H/H0)/mu;
        rs=kappa/(1+phi*(1/rho-1));
        const rows=rs*H/(kappa*kappa*rho*cos), zt=(1-phi)*rows;
        cy=18+zt; screenY=T+rs*distance*zt*cos/(distance+zt*sin);
        reachMost=Math.max(0,18+rows+LAND.foot-base);
      }
    }
    const sx=rs*clamp(zoom,60,200)/100, sy=sx*cos, focal=sx*distance;
    /* What a reach of 1 adds: the plane's resting length, or the most it may add where that is more (a play area over 100). It is the unit the host
       turns lengths into reach by (`reachUnit`: the drag's and the Table length slider's), so the table grows by as much as the pointer crosses. */
    const reachUnit=Math.max(base,reachMost);
    const reachPx=Math.min(reachMost,clamp(reach,0,1)*reachUnit);
    const planeHeight=base+reachPx;
    const at={x:clamp(pan?.x,-cx,cx),y:clamp(pan?.y,-cy,base-cy+reachPx)}, L=look||{};
    const eye=[at.x+(L.x||0),distance*Math.cos(angle)+(L.y||0),-at.y-distance*Math.sin(angle)+(L.z||0)];
    const turn=L.yaw||0, pitch=Math.PI/2-angle+(L.pitch||0), ct=Math.cos(turn), st=Math.sin(turn), cp=Math.cos(pitch), sp=Math.sin(pitch);
    const right=[ct,0,-st], up=[st*sp,cp,ct*sp], ahead=[st*cp,-sp,ct*cp];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    // A point of the table (plane pixels, the table turned by `rotation`) in the world, and a world point on the screen,
    // homogeneous, over the resting distance (so the center's w is 1 at rest).
    const world=(x,y)=>{const X=x-cx,Y=y-cy;return [c*X-q*Y,0,-(q*X+c*Y)];};
    const toScreen=p=>{const d=[p[0]-eye[0],p[1]-eye[1],p[2]-eye[2]],xc=dot(right,d),yc=dot(up,d),zc=dot(ahead,d);
      return [(cx*zc+focal*xc)/distance,(screenY*zc-focal*yc)/distance,zc/distance];};
    const project=(x,y)=>{const [X,Y,W]=toScreen(world(x,y));return [X/W,Y/W];};
    function surface(r) {
      const o=toScreen(world(r.x,r.y)), u=toScreen(world(r.x+1,r.y)), v=toScreen(world(r.x,r.y+1));
      return {...r,matrix:[u[0]-o[0],u[1]-o[1],0,u[2]-o[2],v[0]-o[0],v[1]-o[1],0,v[2]-o[2],0,0,1,0,o[0],o[1],0,o[2]],
        quad:[...project(r.x,r.y),...project(r.x+r.width,r.y),...project(r.x+r.width,r.y+r.height),...project(r.x,r.y+r.height)]};
    }
    /* A surface laid out 1/k as large and drawn at k of its size, over the same rectangle of the plane (`plane`): what is on it is smaller, all of it. */
    const shrunk=(s,k)=>({...s,drawn:k,plane:{x:s.x,y:s.y,width:s.width,height:s.height},width:s.width/k,height:s.height/k,matrix:s.matrix.map((v,i)=>i<8?v*k:v)});
    /* The table point under a screen point (relative to the stage), or null where the ray misses the table's plane. */
    function unproject(px,py) {
      const a=(px-cx)/focal,b=(py-screenY)/focal,ray=[0,1,2].map(i=>ahead[i]+a*right[i]-b*up[i]);
      if(ray[1]>=-1e-9)return null;
      const k=-eye[1]/ray[1],X=eye[0]+k*ray[0],Z=eye[2]+k*ray[2],Y=-Z;
      return {x:c*X+q*Y+cx,y:-q*X+c*Y+cy,world:[X,0,Z]};
    }
    /* STANDING UP FROM THE TABLE (ROB-369, the hologram standees, crankmagic-holo.js): a page element `width` by `height`
       plane pixels, standing on the table with the middle of its foot at plane point (x, y), `lift` above it, and turned to
       face the camera across (a billboard about the upright). `lean` tips it back toward the camera, from upright (0) to
       square to the view (1): seen from above, an upright plane is foreshortened to a sliver. The same pinhole as the mats,
       so it stays on its card whatever the camera does. */
    function stand(x,y,width,height,lift=0,lean=0) {
      const k=Math.max(0,Math.min(1,lean)),n0=up[0]*k,n1=1-k+up[1]*k,n2=up[2]*k,nl=Math.hypot(n0,n1,n2)||1,tall=[n0/nl,n1/nl,n2/nl];
      const b=world(x,y),tl=[b[0]-right[0]*width/2+tall[0]*height,lift+tall[1]*height,b[2]-right[2]*width/2+tall[2]*height];
      const o=toScreen(tl),u=toScreen([tl[0]+right[0],tl[1],tl[2]+right[2]]),v=toScreen([tl[0]-tall[0],tl[1]-tall[1],tl[2]-tall[2]]);
      return {matrix:[u[0]-o[0],u[1]-o[1],0,u[2]-o[2],v[0]-o[0],v[1]-o[1],0,v[2]-o[2],0,0,1,0,o[0],o[1],0,o[2]],depth:o[2]};
    }
    const quad=[...project(0,0),...project(w,0),...project(w,planeHeight),...project(0,planeHeight)], [ox,oy]=quad;
    const share=LAND.rear+(LAND.rearLeast-LAND.rear)*wide,streamFull=LAND.stream+(LAND.streamLeast-LAND.stream)*wide,streamBroad=LAND.streamWidth+(LAND.streamThin-LAND.streamWidth)*wide,drawn=1+(LAND.rearDrawn-1)*wide;
    /* Under 100 the boards are narrower by `inset` a side, in the middle of the plane. */
    const margin=22,gap=20,count = clamp(seats,1,3),rearY=18,inset=play<100?(1-play/100)*(cx-margin):0;
    const rearRest=Math.min(Math.max(span*share,(Number(rearMin)||0)*drawn),Math.max(span*share,planeHeight-90-streamFull));
    const slack=streamFull-LAND.streamLeast+BANK[0]-BANK[1],give=clamp(((Number(frontMin)||0)-(planeHeight-(rearY+rearRest+BANK[0]+streamFull)-18))/slack,0,1);
    const stream=streamFull-(streamFull-LAND.streamLeast)*give,streamWidth=streamBroad-(streamBroad-LAND.streamThin)*give,bank=BANK[0]-(BANK[0]-BANK[1])*give;
    /* WHAT LIES OVER THE TOP CORNERS IS OVER NO BOARD (ROB-700). The turn box and the Actions drawer's tab lie at the
       top left of the stage (carried in over it by the drawer when it is open), the Stack drawer's tab at the top
       right, and the other players' boards now rise to the top. `land.clear` is how far in from the stage's left they
       reach and their bottom, `land.clearRight` the same from its right: the row of the boards begins and ends far
       enough in that the resting camera draws its outer edges inside those lower corners. That corner is the one
       that counts: a board's edge leans outward toward the viewer. A box that ends above the boards' far edge moves
       nothing; at most 35% of the plane's width is given up at either side. */
    const K=land&&land.clear,KR=land&&land.clearRight;
    const rowEnds=rearH=>{
      let rearX=margin+inset,rearEnd=w-margin-inset;
      if(!(K||KR)||Math.abs(q)>=1e-9||cos<=1e-6)return [rearX,rearEnd];
      const depth=y=>{const u=screenY-y,den=rs*distance*cos-u*sin;return den>1e-6?distance*u/den:Infinity;};
      const zFar=cy-rearY,zNear=cy-rearY-rearH;
      /* the plane's x that the resting camera draws at stage x, at the depth of a box's bottom (no nearer than the row's near edge) */
      const planeX=(x,y)=>{const z=depth(Number(y)||0);return z<zFar?cx+(x-cx)*(distance+Math.max(zNear,z)*sin)/(rs*distance):null;};
      const left=K?planeX(Number(K.x)||0,K.y):null,right=KR?planeX(w-(Number(KR.x)||0),KR.y):null;
      if(left!==null)rearX=clamp(left,rearX,w*.35);
      if(right!==null)rearEnd=clamp(right,w*.65,rearEnd);
      return [rearX,rearEnd];
    };
    const boardW=([x,end])=>(end-x-gap*(count-1))/count;
    /* How tall the boards are, and how large the cards on them, of what they may be (OTHERS). A board's own layout is 1/drawn of the plane's. A taller row stands
       farther in from the corners: a card is held to the width of the tallest, so neither size moves the other's most. */
    const frontRest=planeHeight-(rearY+rearRest+bank+stream)-18,rearMost=rearRest+Math.max(0,Math.min(frontRest*(1-OTHERS.keep),frontRest-(Number(frontMin)||0))),plate=Number(rearLabel)||0,restH=rearRest/drawn;
    const widest=(boardW(rowEnds(rearMost))/drawn-64)/(OTHERS.across+1.56);
    const others=othersAt({rest:restH,most:rearMost/drawn,card:Math.max(18,Number(rearCard)||0,Math.min((restH-28)/4.8,plate?(restH-plate-REAR_ROWS[0])/REAR_ROWS[1]:Infinity)),
      pad:plate+REAR_ROWS[0],per:REAR_ROWS[1]+LARGER_PER,wide:widest,boards,foes});
    const rearH=others.height>restH?others.height*drawn:rearRest,[rearX,rearEnd]=rowEnds(rearH),rearW=boardW([rearX,rearEnd]);
    const rear=Array.from({length:seats},(_,i)=>shrunk(surface({x:rearX+i*(rearW+gap),y:rearY,width:rearW,height:rearH}),drawn));
    const frontY=rearY+rearH+bank+stream,frontH=planeHeight-frontY-18,frontAt=surface({x:margin+inset,y:frontY,width:w-margin*2-inset*2,height:frontH});
    const short=frontH>0&&Number(frontMin)>frontH?Math.max(FRONT_LEAST,frontH/frontMin):1,front=short<1?shrunk(frontAt,short):frontAt;
    const streamY=rearY+rearH+(bank+stream)/2;
    /* A STILL OF THE LAND (ROB-682), where `land.still` gives a picture's rectangle (crankmagic-stage.js, LAND_STILLS):
       the picture is set by the plane's width and the stream's place, at one scale both ways, so the water runs down
       the gap between the boards in every window and at every length of your side, and a tree is as round as it was
       drawn. `haze` is where the far land is lost on the screen, down the middle of the view: the y at which the haze is
       whole and the y at which it begins, as the engine's fog is over the distance from the eye (1.62 and 1.09 times
       the resting distance). A camera high over the land has both above the top of the screen. */
    /* A still is as wide as the boards are: under 100 it is that much smaller, about the middle, and its trees stand in. */
    /* Over 130 the wood stands back: at 200 its near edge (WOOD past the others' boards) is behind the top of the screen,
       down the middle of the view. A still cannot move its trees, so it is drawn larger about the stream by as much. */
    const topEdge=wide>0&&cos>1e-6?(()=>{const u=screenY,den=rs*distance*cos-u*sin;return den>1e-6?cy-distance*u/den:-1200;})():0;
    const open=wide>0?Math.round(wide*clamp(rearY-topEdge+WOOD[1]-WOOD[0],0,900)):0;
    const P=land&&land.still||null,k=P?(w-inset*2)/P.across*(1+open/(streamY-rearY+WOOD[0])):0;
    /* THE HAZE STAYS ON THE LAND. It begins and is whole at two distances from the eye, LAND_HAZE times the resting
       distance at 100. A camera that stands farther off would take both with it, off past the land's far end, and the
       end would show as a line: so the two places on the ground, down the middle, are kept, and the distances are the
       eye's to them. At 100 and under these are the two they always were. */
    const fogAt=m=>{const Z=d0*(Math.sqrt(sin*sin+m*m-1)-sin)+cy-cy0;return Math.sqrt(distance*distance+Z*Z+2*distance*Z*sin);};
    const fog=[fogAt(LAND_HAZE[0]),fogAt(LAND_HAZE[1])];
    /* Where the resting camera draws the middle of the stream, down the middle of the view: a zoom or a pan never moves it. */
    const streamZ=cy-streamY, streamScreen=screenY-rs*distance*streamZ*cos/(distance+streamZ*sin);
    const hazeAt=D=>{const H=eye[1];if(!(H>0)||D<=H)return -1e6;const far=Math.sqrt(D*D-H*H),p=toScreen([eye[0]+st*far,0,eye[2]+ct*far]);return p[2]>1e-6?p[1]/p[2]:-1e6;};
    return {width:w,height:h,planeHeight,base,cy,reach:reachPx,reachMost,reachUnit,others,sx,sy,ox,oy,angle,yaw,distance,dolly:distance/d0,focal,screenY,pan:at,
      camera:{eye,yaw:turn,pitch,right,up,ahead},project,unproject,stand,lay:surface,quad,rear,front,
      land:{streamY,streamWidth,cards:1+(LAND.cardsDrawn-1)*wide,streamScreen,area:play,open,fog,
        ...(P?{still:surface({x:cx+(P.x-P.across/2)*k,y:streamY+(P.y-P.streamY)*k,width:P.width*k,height:P.height*k}),haze:[hazeAt(fog[1]),hazeAt(fog[0])]}:null)}};
  }
  /* THE FLAT TABLE (Rob, 2026-10-28: Focus is the 3D view's HUD and functions without the canvas; the Table view, a grid of every seat's board, went with
     ROB-673). It lays its boards on a plane at no tilt and sets them as the 3D view's are -- one matrix each -- so the same zoom (the wheel, Camera's slider) and
     pan (a drag across the table) move them and the cards stay sharp. FOCUS: the others' boards in a row across the back, and the seat looked at the largest 16:9
     that fits between them and the hand. `reserve` is the foot of the stage the hand's tray covers. */
  /* THE GAME FITS THE WINDOW (Rob, 2026-10-28, a standing rule: "No scrolling down to see more of the game. The game always fits the visible window"): every board is the
     largest that fits, however small the window; nothing here makes the stage taller than it. */
  /* FOCUS IN TWO MODES, STANDARD AND MAX (ROB-697; Rob, 2026-12-25: "redo it clean, where there are two modes, standard and max ... When in standard view ... the
     player's map should not be responsive to the screen size. Instead, the user can adjust their map size by dragging the left and right, top and bottom of their
     map. We do not maintain the aspect ratio ... Currently, we cannot resize beyond a certain height or a certain width. I want to double whatever that currently
     is"). This replaces ROB-675's rectangle kept as fractions of a room between the drawers' gutters, the others' column at the side, and its one-mat maximized state.
     THE OTHERS are a row across the top, small, always ("You don't switch back and forth between the top and the side ... default to the top"): each a 16:9 board
     with its name above it (labelH), the row in the middle of the stage, or to the right of the turn box where the two would meet (`padL` wide, down to `capB`).
     THE ROOM is under that row: the stage's width less GRID_MARGIN each side, down to the hand (`reserve`). Nothing here knows a drawer: a drawer lies over the stage.
     STANDARD: the mat is `rect`, in layout pixels -- {x, y, w, h}, x from the stage's middle to the mat's left edge and y from the room's top to its top edge -- so
     a window made larger or smaller moves the middle the mat hangs from and never sizes it. With no rect it is the largest 16:9 in the room (`fitted`), which the
     board takes once and holds (crankmagic-board.js, matRect). Its size is the person's: `least` is MAT_MIN (300 tall is the lowest mat whose two pairs of piles
     still stand a 60px card, Focus's smallest, --bc-cap; 420 wide leaves the battlefield four of them to a line beside the piles and a History wide enough to read),
     `most` is MAT_MOST times the room each way, so a mat can be far larger than what is seen: the zoom (down to FLAT_ZOOM's 10%) and the view's place bring it into
     sight, and the view can be moved until the mat's farthest edge is at the middle.
     MAX: the mat is the room, whole, and follows it. The board asks the browser for the full screen with it. */
  const GRID_MARGIN=10, GRID_GAP=12, MAT_MIN=Object.freeze([420,300]), MAT_MOST=2, FLAT_ZOOM=Object.freeze([10,200]);
  function flatGeometry(width, height, {zoom = 100, pan = null, seats = 4, reserve = 0, top = 0, padL = 0, capB = 0, labelH = 0, rect = null, max = false, boards = 100, foes = 100, cardRow = 1.55, clearL = 0, clearR = 0} = {}) {
    const w=Math.max(1,width), h=Math.max(1,height), n=clamp(seats,1,4), z=clamp(zoom,FLAT_ZOOM[0],FLAT_ZOOM[1])/100;
    const others=Math.max(0,n-1), between=others?GRID_GAP:0, roomH=Math.max(60,h-top-reserve-GRID_MARGIN*2);
    const rhRest=others?Math.round(clamp(roomH*.15,64,120)):0, stripY=top+GRID_MARGIN;
    /* the others: in the middle of the stage, or beside the turn box where the row starts above the box's foot */
    const left=Math.max(GRID_MARGIN,stripY<capB?padL:0), span=Math.max(60,w-GRID_MARGIN-left), widest=others?Math.floor((span-GRID_GAP*(others-1))/others):0;
    /* THE OTHERS, LARGER (OTHERS): what they take comes out of the room, and your mat keeps its share of it. `scale` is the room's height over what it is at 100:
       a mat's `rect` is kept as it is at 100, and its top and height are drawn at `scale`, so a mat inside the room stays inside it and is itself again at 100. */
    const restH=Math.max(60,roomH-(others?labelH+rhRest:0)-between), per=Math.max(2*cardRow+.176,3.2);
    /* A wide row reaches over your own mat's name, which stands above the mat: the gap grows with the row until the name has its line (`named` px more). */
    const named=Math.max(0,labelH+2-between);
    /* Made larger, the row keeps clear of the turn box and of an open drawer, where they are now (`clearL`, `clearR`: how far in from the stage's sides they reach). */
    const leftL=Math.max(left,clearL), rightL=Math.max(GRID_MARGIN,clearR), restW=Math.min(widest,Math.floor(rhRest*16/9)), widestL=others?Math.max(restW,Math.floor((w-rightL-leftL-GRID_GAP*(others-1))/others)):0;
    const rowW=h=>Math.min(widestL,Math.floor(h*16/9)), row=others?othersAt({rest:rhRest,most:Math.floor(rhRest+Math.max(0,restH*(1-OTHERS.keep)-named)),
      card:Math.max(12,(Math.round(restW*9/16)-16)/per),pad:16,per,wide:(widestL-52)/(OTHERS.across+2),boards,foes}):null;
    const grown=!!row&&larger(row), rhStrip=grown?Math.round(row.height):rhRest, stripH=others?labelH+rhStrip+Math.min(named,rhStrip-rhRest):0;
    const room={x:GRID_MARGIN,y:stripY+stripH+between,width:Math.max(60,w-GRID_MARGIN*2),height:Math.max(60,roomH-stripH-between)}, scale=room.height/restH;
    const fw=Math.max(60,Math.floor(Math.min(room.width,restH*16/9))), fh=Math.round(fw*9/16*scale);
    const fitted={x:Math.round(room.x+(room.width-fw)/2),y:Math.round(room.y+Math.max(0,(room.height-fh)/2)),width:fw,height:fh};
    const least=[Math.min(MAT_MIN[0],room.width),Math.min(MAT_MIN[1],room.height)], most=[Math.round(room.width*MAT_MOST),Math.round(room.height*MAT_MOST)];
    const num=(v,d)=>(Number.isFinite(Number(v))?Number(v):d);
    if(rect&&scale!==1)rect={...rect,y:num(rect.y,0)*scale,h:num(rect.h,0)>0?rect.h*scale:NaN};
    const big=max?{x:room.x,y:room.y,width:Math.floor(room.width),height:Math.floor(room.height)}
      :rect?{x:Math.round(w/2+num(rect.x,-fw/2)),y:Math.round(room.y+Math.max(0,num(rect.y,0))),width:Math.max(1,Math.round(num(rect.w,fw))),height:Math.max(1,Math.round(num(rect.h,fh)))}
      :fitted;
    const cx=w/2, cy=top+(h-top-reserve)/2;
    const limX=Math.max(w,cx-big.x,big.x+big.width-cx), limY=Math.max(h,cy-big.y,big.y+big.height-cy), at={x:clamp(pan?.x,-limX,limX),y:clamp(pan?.y,-limY,limY)};
    const view=(x,y)=>[cx+(x-cx-at.x)*z,cy+(y-cy-at.y)*z];
    function surface(r) {
      const [ox,oy]=view(r.x,r.y);
      return {...r,matrix:[z,0,0,0,0,z,0,0,0,0,1,0,ox,oy,0,1],
        quad:[ox,oy,ox+r.width*z,oy,ox+r.width*z,oy+r.height*z,ox,oy+r.height*z]};
    }
    const unproject=(px,py)=>{const x=(px-cx)/z+cx+at.x,y=(py-cy)/z+cy+at.y;return {x,y,world:[x-w/2,0,-(y-h/2)]};};
    /* 16:9 while the row has the width for it; a larger board goes on growing down where it has not, and is as wide as its larger cards need. */
    const rw=!others?0:grown?Math.min(widestL,Math.max(rowW(rhStrip),row.card>row.cardRest?Math.ceil(row.card*(OTHERS.across+2)+52):0)):restW, rh=grown?rhStrip:Math.round(rw*9/16), usedW=rw*others+GRID_GAP*Math.max(0,others-1);
    const x0=Math.round(Math.max(grown?leftL:left,Math.min((w-usedW)/2,w-(grown?rightL:GRID_MARGIN)-usedW)));
    const rear=Array.from({length:others},(_,i)=>surface({x:x0+i*(rw+GRID_GAP),y:stripY+labelH,width:rw,height:rh}));
    return {flat:true,focus:true,width:w,height:h,planeHeight:h,base:h,cy:h/2,reach:0,reachMost:0,sx:z,sy:z,angle:0,yaw:0,distance:1,focal:1,screenY:cy,pan:at,panMost:[Math.max(w/2,cx-big.x,big.x+big.width-cx),Math.max(h*.44,cy-big.y,big.y+big.height-cy)],center:[cx,cy],
      camera:{eye:[0,1,0],yaw:0,pitch:Math.PI/2,right:[1,0,0],up:[0,0,1],ahead:[0,-1,0]},project:view,unproject,quad:[...view(0,0),...view(w,0),...view(w,h),...view(0,h)],
      labelH,rear,others:row,scale,front:surface(big),room,fitted,least,most,max:!!max,shaped:!!(max||rect),fit:Math.round(Math.min(big.width,big.height*16/9,!max&&rect&&num(rect.c,0)>0?num(rect.c,0):Infinity)),board:{width:big.width,height:big.height,strip:stripH}};
  }
  /* THE FLOOR (Rob, 2026-10-27: "I want true 0 degree angle to the slope of the floor that it sits on"). Tilt 0 lies the
     boards at LAND_FLOOR degrees above the line of sight; the camera tilt that does so is 90 less this. It was a room's
     filmed floor until the rooms went (ROB-705); every landscape keeps the number Meadow had, so the Tilt slider means
     the same camera on each. */
  const LAND_FLOOR = 14;
  const TILT_LIMIT = 80;
  const floorTilt = () => 90 - LAND_FLOOR;
  /* THE BACKGROUNDS (ROB-681, ROB-701): landscapes, no video and no table. `land` names what crankmagic-stage-land.js
     draws. The six filmed rooms and the table designs that stood in them were removed (ROB-705; Rob, 2026-12-25: "only
     keep these 3 that are Meadow, the updated Goblin Stronghold, and the updated Island"). */
  const LANDS=[{id:"meadow",name:"Meadow",land:"meadow"},{id:"goblin-stronghold-land",name:"Goblin Badlands",land:"goblin-stronghold"},{id:"island-land",name:"Island Beach",land:"island"}];
  /* THE STILLS (ROB-682): each landscape's picture from straight overhead, for a machine that draws without a
     graphics card. `plane` is the rectangle the picture shows, in the pixels of a plane `across` wide, with the stream
     at `streamY`; `grass` the flat green its edges fade into. Written by tools/land-still.mjs. */
  /* land-stills:begin */
  const LAND_STILLS={meadow:{src:"assets/land/meadow-still.webp?v=1",size:[1960,1550],plane:{x:-1000,y:-1100,width:3920,height:3100,across:1920,streamY:241.2},grass:[81,124,46]},island:{src:"assets/land/island-still.webp?v=1",size:[1960,1550],plane:{x:-1000,y:-1100,width:3920,height:3100,across:1920,streamY:241.2},grass:[211,190,145]},"goblin-stronghold":{src:"assets/land/goblin-stronghold-still.webp?v=1",size:[1960,1550],plane:{x:-1000,y:-1100,width:3920,height:3100,across:1920,streamY:241.2},grass:[30,22,17]}};
  /* land-stills:end */
  const appearances = Object.freeze({backgrounds: [...LANDS]});
  function carousel(count, start = 0, limit = 7) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    return Array.from({length:Math.min(n,limit)},(_,i)=>((start+i)%n+n)%n);
  }
  let library=null, current=null;
  /* THE GRAPHICS RESOLUTION (Rob, 2026-10-25: "I also want to increase the game's resolution dramatically. I'd like this
     to be an option in settings"). The table is drawn at `resolution` percent of the screen's own pixels: 150% by default
     (each CSS pixel drawn 1.5 times over on each axis on an ordinary screen, then smoothed down), from 50% for a weak
     graphics card to 200%, never past 4 drawn pixels per CSS pixel. A fact about this device, kept in localStorage like a
     size; set in Settings › Video, in the app and at the table, where it previews as it is dragged and Cancel puts it
     back. At 175% and over the land's shadows are drawn at their finest (quality). Until
     2026-10-25 every frame was sized to the stage's CSS pixels, whatever the scaling said: a 1x drawing on every screen. */
  const RES_KEY='cm-stage-resolution', RES_DEFAULT=150, RES_MIN=50, RES_MAX=200;
  const resStep=n=>clamp(Math.round(Number(n)/10)*10,RES_MIN,RES_MAX);
  /* Where the browser draws WebGL in software (no graphics card in use: SwiftShader, llvmpipe), 150% would cost the table
     its frames, so the default there is 100%; a value chosen in Settings is always kept. Asked once a page. */
  let soft=null,noGL=false;
  function softwareGL(){
    if(soft!==null)return soft;soft=false;
    try{const c=document.createElement('canvas'),gl=c.getContext('webgl2')||c.getContext('webgl'),x=gl&&gl.getExtension('WEBGL_debug_renderer_info');
      noGL=!gl;soft=!!gl&&/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:gl.RENDERER)));gl?.getExtension('WEBGL_lose_context')?.loseContext();}catch{/* unknown: a graphics card */}
    return soft;
  }
  const resDefault=()=>softwareGL()?100:RES_DEFAULT;
  /* HOW A LANDSCAPE IS DRAWN (ROB-681, ROB-682). By the engine it is drawn again at every frame, and measured: 60
     frames a second on a laptop's built-in graphics chip, 3 where the browser draws in software. So the engine draws it
     only where a graphics card is in use; elsewhere it is its still, a picture of the same land from straight overhead
     laid on the boards' plane as a page element (LAND_STILLS, place). One kept key says which, whatever the machine,
     `cm-stage-land-draw`: `engine` (the suites' way in, since their browsers draw in software) or `still` (a still on
     a graphics card). A landscape whose script failed to load is its still for the rest of the page's life. */
  const LAND_DRAW_KEY='cm-stage-land-draw';
  let landBroken=false;
  /** How this device draws a landscape: 'engine', 'still', or null where it can do neither. */
  function landDraw(land){
    /* A browser with no WebGL at all draws no landscape, not even its still: the stage cannot start there (fail), and
       that device keeps the flat ground and the message. */
    softwareGL();if(noGL)return null;
    const still=!!LAND_STILLS[land?.land];let kept=null;
    try{kept=localStorage.getItem(LAND_DRAW_KEY);}catch{/* no storage: by the graphics card */}
    if(kept==='still'&&still)return 'still';
    if(!landBroken&&(kept==='engine'||!softwareGL()))return 'engine';
    return still?'still':null;
  }
  /** Whether this device can draw a landscape at all, as the engine's picture or as a still. */
  function landAvailable(){return LANDS.some(x=>landDraw(x));}
  /* THE DEFAULT BACKGROUND (ROB-682): a device that has kept none, or kept one no longer offered (a room, before ROB-705),
     opens 3D on Meadow. */
  const DEFAULT_BACKGROUND="meadow";
  /** The background drawn for a kept or offered id: that one; or, for none, an unknown one (a room kept before ROB-705), or a landscape this device cannot draw, the default. */
  function backgroundOf(id){
    const list=appearances.backgrounds,found=list.find(x=>x.id===id);
    return found&&landDraw(found)?found:list.find(x=>x.id===DEFAULT_BACKGROUND);
  }
  /** The landscape these options draw, or null: Focus, which is flat, or a browser that can draw no landscape at all (no WebGL), whose stage cannot start. */
  const landOf=opts=>{if(!opts||opts.flat)return null;const b=backgroundOf(opts.background);return landDraw(b)?b:null;};
  /** That landscape's still where this device draws it as one, or null: the engine draws it, or Focus. */
  const stillOf=opts=>{const b=landOf(opts);return b&&landDraw(b)==='still'?LAND_STILLS[b.land]:null;};
  /** The stage's geometry as it is drawn: its options, and its landscape's layout where it has one. */
  const geo=(s,more)=>{const pic=stillOf(s.opts);return geometry(s.box.width,s.box.height,{...s.opts,...more,land:pic?{still:pic.plane,clear:s.opts.landClear,clearRight:s.opts.landClearRight}:landOf(s.opts)?{clear:s.opts.landClear,clearRight:s.opts.landClearRight}:false});};
  function resolution(){let v=null;try{v=localStorage.getItem(RES_KEY);}catch{/* no storage: the default */}return v===null||!Number.isFinite(Number(v))?resDefault():resStep(v);}
  let previewRes=null;
  const resNow=()=>previewRes??resolution();
  const pixelRatio=()=>Math.min(4,(root.devicePixelRatio||1)*resNow()/100);
  /* The land's quality (its shadow map) follows the kept setting, not a preview: a drag across 175% builds nothing.
     Where the browser draws in software, the machine's processor does everything: by default the smallest. A
     resolution chosen in Settings gets the quality it calls for, on any machine. */
  const chosen=()=>{try{return localStorage.getItem(RES_KEY)!==null;}catch{return false;}};
  const quality=()=>!chosen()&&softwareGL()?1:resolution()>=175?3:2;
  function applyResolution(){const s=current;if(s?.engine&&!s.lostContext){s.engine.setHardwareScalingLevel(1/pixelRatio());if(s.box)paint(s);}return resNow();}
  /** Preview a resolution without keeping it (a slider being dragged); null goes back to the one kept. */
  function previewResolution(pct){previewRes=pct===null||pct===undefined?null:resStep(pct);return applyResolution();}
  /** Keep a resolution on this device and draw at it. */
  function setResolution(pct){const n=resStep(pct);previewRes=null;try{localStorage.setItem(RES_KEY,String(n));}catch{/* drawn, not remembered */}applyResolution();return n;}
  function script(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');el.src=src;
      el.onload=()=>ready()?resolve():reject(new Error('The graphics did not initialize.'));
      el.onerror=()=>{el.remove();reject(new Error('The graphics could not load.'));};document.head.append(el);
    });
  }
  function load() {
    if (!library) library=script('vendor/babylon.js?v=9.30.0',()=>root.BABYLON).catch(error=>{library=null;throw error;});
    return library;
  }
  let landLibrary=null;
  /* A landscape's builder is fetched when one is first drawn by the engine: a still needs none. */
  function loadLand() {
    if (!landLibrary) landLibrary=script('crankmagic-stage-land.js?v=6',()=>root.CrankLand).catch(error=>{landLibrary=null;throw error;});
    return landLibrary;
  }
  function environment(s) {
    /* The host says which landscape it lies on, for the stylesheet: no table edge, the boards a light shade on the land. */
    const land=landOf(s.opts);if(land)s.host.dataset.land=land.land;else delete s.host.dataset.land;
    picture(s);
  }
  /* THE STILL ON THE PAGE (ROB-682). One element under the boards, first in the stage: the ground, a box the size of
     the stage that holds the picture, laid on the plane by place() with one matrix as a board is, and over it the haze,
     a band down from the top of the stage that the far land is lost in. The page behind them is the picture's own flat
     green (--land-grass), so the land goes on where a low or zoomed-out camera sees past the picture. Nothing in
     either moves by itself: they follow the camera.
     The ground clips the picture to the stage. The picture is far larger than the stage; laid straight in it, it made
     the stage a thing that could be scrolled (by 530 px at 1440x900), and a control taking the focus near the foot
     of the stage scrolled the whole table up under the person's hand. */
  function picture(s) {
    const pic=stillOf(s.opts);
    if(!pic){s.ground?.remove();delete s.host.dataset.landStill;s.host.style.removeProperty('--land-grass');return;}
    if(!s.still){
      s.ground=document.createElement('div');s.ground.className='cm-stage-ground';s.ground.setAttribute('aria-hidden','true');
      s.still=document.createElement('img');s.still.className='cm-stage-still';s.still.alt='';s.still.setAttribute('aria-hidden','true');s.still.draggable=false;s.still.decoding='async';
      s.haze=document.createElement('div');s.haze.className='cm-stage-haze';s.haze.setAttribute('aria-hidden','true');
      s.ground.append(s.still,s.haze);
    }
    if(s.still.getAttribute('src')!==pic.src){s.still.src=pic.src;s.still.width=pic.size[0];s.still.height=pic.size[1];}
    s.host.dataset.landStill='';s.host.style.setProperty('--land-grass',`rgb(${pic.grass.join(' ')})`);
  }
  /* What the stage itself keeps in its host, first and in this order: the still's ground, then the canvas. The
     board draws the host's other children again at will; these are put back only when they are not where they belong,
     so a camera motion does not move them in the document at every frame. */
  function seat(s) {
    const mine=[...(s.ground&&s.host.dataset.landStill!==undefined?[s.ground]:[]),...(s.canvas&&s.engine&&!s.lostContext?[s.canvas]:[])];
    let node=s.host.firstChild;
    for(const el of mine){if(node!==el){s.host.prepend(...mine);return;}node=node.nextSibling;}
  }
  function fail(s, message) {
    if (current!==s) return;
    s.host.dataset.renderer='fallback';s.canvas?.remove();
    s.opts.onError?.(`${message} Your cards and decisions are still available.`);
  }
  /* YOUR SIDE IN THE WINDOW (ROB-766): how far inside the stage your board's four corners would be drawn under these options, in px: its least margin
     at the left, the right and the foot (under 0 is off the stage). Nothing is laid out or drawn. `keep` is the margin the resting camera leaves. */
  const SIDE_KEEP=Object.freeze([LAND.side,LAND.side,REACH_PAD]);
  function sideMargins(box,opts={}) {
    const g=geo({box,opts},{seats:Math.max(0,(opts.mats||[]).length-1)}), q=g.front.quad, xs=[q[0],q[2],q[4],q[6]], ys=[q[1],q[3],q[5],q[7]];
    return [Math.min(...xs),g.width-Math.max(...xs),g.height-Math.max(...ys)];
  }
  function mount(host, opts={}) {
    /* A stage that was a canvas and is now flat (or the other way) is a new stage. */
    if (current && !!current.opts.flat !== !!opts.flat) unmount();
    if (current) {current.host=host;current.opts=opts;environment(current);seat(current);return current.ready;}
    const s=current={host,opts};
    /* FLAT (Focus): the geometry and the DOM surfaces of the 3D view, no canvas -- the board's own flat ground shows. */
    if (opts.flat) {s.ready=Promise.resolve();s.host.dataset.renderer='flat';s.host.dataset.engine='flat';return s.ready;}
    environment(s);
    s.unhear=root.CrankMotion?.onChange(()=>{s.opts.reduced=root.CrankMotion.reduced();environment(s);still(s);});
    /* A landscape is drawn at every frame only while the page shows (pace). */
    s.landVisibility=()=>pace(s);document.addEventListener('visibilitychange',s.landVisibility);
    s.ready=load().then(()=>{
      if(current!==s)return;
      const B=root.BABYLON,canvas=s.canvas=document.createElement('canvas');
      canvas.className='cm-stage-canvas';canvas.setAttribute('aria-hidden','true');
      s.engine=new B.Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true,alpha:true},true);
      s.engine.canvasTabIndex=-1;
      canvas.tabIndex=-1; // Babylon defaults to a tab stop; keyboard controls live in the DOM Camera menu.
      s.engine.setHardwareScalingLevel(1/pixelRatio());
      s.scene=new B.Scene(s.engine);s.scene.detachControl();s.scene.clearColor=new B.Color4(0,0,0,0);
      /* Full color, no banding: the painted skins are 32-bit, and a dither of one step hides the bands a smooth gradient of
         light leaves in an 8-bit-per-channel frame. */
      s.scene.imageProcessingConfiguration.ditheringEnabled=true;s.scene.imageProcessingConfiguration.ditheringIntensity=1/255;
      s.camera=new B.FreeCamera('table camera',new B.Vector3(0,40,-30),s.scene);
      s.camera.minZ=.1;s.camera.maxZ=200;s.scene.activeCamera=s.camera;
      const fill=new B.HemisphericLight('sky',new B.Vector3(0,1,0),s.scene);fill.intensity=.95;fill.groundColor=new B.Color3(.12,.09,.07);
      const sun=new B.DirectionalLight('key',new B.Vector3(.3,-1,.5),s.scene);sun.position=new B.Vector3(-8,16,-12);sun.intensity=2;
      s.lost=event=>{event.preventDefault();s.lostContext=true;pace(s);fail(s,'Graphics interrupted.');};
      /* A landscape is built afresh on the new context: its shadow map and its shaders went with the old one. */
      s.restored=()=>{if(current===s)s.scene.executeWhenReady(()=>{if(current!==s)return;s.lostContext=false;dropLand(s);s.blank=null;seat(s);paint(s);});};
      canvas.addEventListener('webglcontextlost',s.lost);
      s.engine.onContextRestoredObservable.add(s.restored);
      seat(s);if(s.box)paint(s);
      s.scene.executeWhenReady(()=>{if(current===s&&!s.lostContext)paint(s);});
    }).catch(error=>{s.scene?.dispose();s.engine?.dispose();s.engine=null;fail(s,error.message);});
    return s.ready;
  }
  /* SHARP CARDS ON THE MATS (Rob, 2026-10-25: "Note how blurry the cards on the mat are as compared to cards in the hand.
     When I zoom in, the resolution should be sharp and high enough that the text can become easily readable on the
     board."). A mat is DOM, laid out flat and set on the table by a perspective matrix, and the browser paints such a
     layer at its own CSS size and then magnifies that picture: a card near the camera, or with the camera zoomed in, was a
     blown-up thumbnail (tests/board-card-sharpness.mjs measured 15% of its picture's fine detail, the hand 53%). Each mat
     is now laid out `k` times larger -- its content zoomed by k (crankmagic-stage.css, --mat-zoom) -- and its matrix
     shrinks it back by k, so it is painted with k times the pixels a side. k is the most the camera magnifies the mat
     (the longest edge of its drawn quad over its own length) times the Graphics resolution (150% by default), rounded
     up, from 2 to 4; the browser already paints for the screen's own pixel density. A mat the perspective has shrunk well
     below its own size (the opponents' at rest) stays at 1: painting it larger only to shrink it would lose detail. */
  /* How much a mat is magnified on screen: above 1 it is nearer than its layout size, below 1 the perspective has shrunk it. */
  function magnification(r){
    const q=r.quad,edge=(a,b)=>Math.hypot(q[b]-q[a],q[b+1]-q[a+1]);
    return Math.max(edge(0,2)/r.width,edge(6,4)/r.width,edge(0,6)/r.height,edge(2,4)/r.height);
  }
  /* How much of its size text on a mat keeps: the smaller of how far the width and the height have been drawn down (the tilt squashes the
     height, the perspective the width), never above 1. */
  function legibility(r){
    const q=r.quad,edge=(a,b)=>Math.hypot(q[b]-q[a],q[b+1]-q[a+1]);
    return Math.min((edge(0,2)+edge(6,4))/2/r.width,(edge(0,6)+edge(2,4))/2/r.height);
  }
  function sharpness(r){
    const mag=magnification(r);
    /* In 3D a mat drawn near its own size is still set down by the perspective matrix, and a 1x picture warped that way is soft:
       your own mat at rest (about 97% of its layout) kept 61% of its cards' fine detail on a graphics card and under the 60%
       floor where the browser draws in software (ROB-379). There, from 90% of its size up, it is painted at 2 or more (96%
       measured). Focus lays its boards flat, at their own size, and keeps the old rule: nothing is warped there. */
    return mag<=(current?.opts.flat?1.05:.9)?1:clamp(Math.ceil(mag*resNow()/100-.05),2,4);
  }
  /* k changes only once the camera has settled: laying a mat out again mid-motion would cost the motion its frames. */
  function position(el,r) {
    if(!el||!r)return;
    const want=sharpness(r),k=Number(el.dataset.sharp)||want,m=r.matrix.map((v,i)=>i<8?v/k:v);
    clearTimeout(el.sharpLater);
    if(want!==k)el.sharpLater=setTimeout(()=>{if(!el.isConnected||!current?.box)return;el.dataset.sharp=String(want);place(current);},250);
    Object.assign(el.style,{left:'0px',top:'0px',width:`${r.width*k}px`,height:`${r.height*k}px`,transformOrigin:'0 0',transform:`matrix3d(${m.join(',')})`});
    el.style.setProperty('--mat-zoom',String(k));el.style.setProperty('--mat-mag',String(Math.max(.4,Math.min(1,legibility(r)))));el.dataset.sharp=String(k);
  }
  function layout(box,opts={}) {
    if(!current)return;
    const s=current;s.box={width:box.width,height:box.height};s.opts={...s.opts,...opts};environment(s);
    return place(s);
  }
  /* The DOM surfaces and the Babylon camera, from one geometry: at every layout, and at every frame of a camera motion. */
  function place(s) {
    if(s.opts.flat)return placeFlat(s);
    for(const el of s.host.querySelectorAll('.cm-stage-slot,.cm-stage-rear')){el.removeAttribute('data-tiny');el.removeAttribute('data-counts');el.removeAttribute('data-tight');}   /* the flat views' marks do not follow a board into 3D */
    const g=geo(s,{look:s.pose,seats:Math.max(0,(s.opts.mats||[]).length-1)});
    s.view=g;
    for(const [i,el] of [...s.host.querySelectorAll('.cm-stage-rear')].entries()) {position(el,g.rear[i]);if(g.rear[i]){el.style.setProperty('--rear-card',`${g.others.card}px`);el.toggleAttribute('data-larger',larger(g.others));}}
    position(s.host.querySelector('.cm-stage-front'),g.front);
    s.host.style.setProperty('--stage-card',`${Math.floor(clamp((g.front.height-64)/5.5,24,112)*1.3*(g.land?.cards??1)*(1+.8*(clamp(s.opts.cards??100,70,200)-100)/100))}px`);
    seat(s);
    if(g.land?.still&&s.still){
      /* The picture at its own pixels, drawn out to its rectangle by the matrix: nothing is laid out again as the camera moves. */
      const r=g.land.still,kx=r.width/s.still.width,ky=r.height/s.still.height,m=r.matrix.map((v,i)=>i<4?v*kx:i<8?v*ky:v),[full,ends]=g.land.haze;
      /* Under 3% at the very top of the stage nobody can see it, and it is not drawn: the camera a person opens on has none. */
      const none=ends>0&&ends/(ends-full)<.03?0:ends;
      s.still.style.transform=`matrix3d(${m.join(',')})`;
      s.haze.hidden=!(none>0);s.haze.style.setProperty('--haze-full',`${Math.round(Math.max(-4000,Math.min(g.height,full)))}px`);s.haze.style.setProperty('--haze-none',`${Math.round(Math.max(-4000,Math.min(g.height*2,none)))}px`);
    }
    if(s.engine&&!s.lostContext)paint(s,g);
    root.CrankHolo?.place(s.host,g);   /* the hologram standees ride the same camera (ROB-369) */
    return g;
  }
  /* The flat stage (Focus): the boards laid out by flatGeometry, set by one matrix each. A board's own layout is computed at the size it is drawn (--row-w, --mat-w). */
  function placeFlat(s) {
    root.CrankHolo?.clear();   /* standees are the 3D view's alone (ROB-369) */
    const o=s.opts, cards=1+.8*(clamp(o.cards??100,70,200)-100)/100, seatsN=(o.mats||[]).length;
    /* A battlefield card is cut under its type line (ROB-674, --card-keep in crankmagic-stage.css): a row of them turned 30 degrees stands this many card widths tall, 1.27 cut and 1.72 whole. */
    const cardRow=.5+.866*1.4*(parseFloat(getComputedStyle(s.host).getPropertyValue('--card-keep'))||1);
    const g=flatGeometry(s.box.width,s.box.height,{zoom:o.zoom,pan:o.pan,seats:seatsN,reserve:o.reserve||0,top:o.top||0,padL:o.padL||0,capB:o.capB||0,labelH:o.labelH||0,rect:o.rect||null,max:!!o.max,clearL:o.clearL||0,clearR:o.clearR||0,boards:o.boards,foes:o.foes,cardRow});
    s.view=g;
    const hudScale=parseFloat(getComputedStyle(s.host).getPropertyValue('--hud-scale'))||1;   /* the text size the person chose: a badge needs room for it */
    const size=(el,r)=>{
      el.style.setProperty('--row-w',`${r.width}px`);el.style.setProperty('--mat-w',`${r.width}px`);el.style.setProperty('--mat-h',`${r.height}px`);el.style.setProperty('--board-scale',String(cards));
      if(g.others)el.style.setProperty('--rear-card',`${g.others.card}px`);   /* a rear board is a whole mat in its own 16:9: two card rows and the divider stand in it, none cut off; nor its two pairs of piles, whole cards (3.2) */
      /* A board's cards are no larger than its two pairs of piles can stand in its height: a pile is a card (5:7) and its caption, and Focus keeps a band of History between the pairs. */
      const head=el.querySelector('.cm-mat-head')?.offsetHeight||0, band=el.querySelector('.cm-board-band')?64:0;
      /* ...nor larger than the field and the lands can each stand a row of in what is left (two rows of turned cards and their zones' padding, about 20px; 84px while the rows had headings, until ROB-674). */
      const chip=el.querySelector('.cm-board-chip')?.offsetHeight||0, piles=Math.floor(((r.height-head-14-band-chip)/2-26)/1.4), rows=Math.floor((r.height-head-24-20-chip)/(2*cardRow));
      /* A board this small has no room for its zones' captions: the cards and piles keep the height. */
      el.toggleAttribute('data-tight',r.height<200);
      el.style.setProperty("--bc-cap",`${Math.max(16,Math.min(piles,rows)*Math.min(cards,1))*Math.max(cards,1)}px`);   /* the cap is the size that fits; Camera's Cards scales it either way (larger cards scroll in their zone) */
      /* A card under 30px wide (times the text size chosen) on the page has no room for a badge at the text floor: the board says so, and its badges stand down (crankmagic-stage.css). */
      const smallest=Math.min(...[...el.querySelectorAll('.cm-bcard')].map(c=>c.offsetWidth)),shown=el.offsetWidth?el.getBoundingClientRect().width/el.offsetWidth:1;el.toggleAttribute('data-tiny',smallest*shown<30*hudScale);   /* as drawn: the board's matrix scales it */
    };
    {
      for(const [i,el] of [...s.host.querySelectorAll('.cm-stage-rear')].entries()){if(g.rear[i]){position(el,g.rear[i]);size(el,g.rear[i]);el.toggleAttribute('data-larger',larger(g.others));el.toggleAttribute('data-counts',g.others.card>g.others.cardRest&&g.others.card*g.sx>=COUNT_CARD*hudScale);}}
      const front=s.host.querySelector('.cm-stage-slot');
      if(front){
        position(front,g.front);size(front,g.front);
        /* A mat drawn out keeps its cards: they are sized from the width the mat was fitted at (`rect.c`), never from more than the largest 16:9 inside it. So a
           larger mat holds more cards, in a row and in rows, and the zoom says how large they are seen (ROB-697: "balancing between their zoom and their max size"). */
        if(g.shaped)front.style.setProperty('--mat-fit-w',`${g.fit}px`);else front.style.removeProperty('--mat-fit-w');
      }
    }
    return g;
  }
  function paint(s,given) {
    if(current!==s||!s.engine||!s.box)return;
    const B=root.BABYLON,g=given||geo(s,{look:s.pose}),unit=50;
    /* Drawn at the resolution's pixels, shown at the stage's CSS size (crankmagic-stage.css sizes the canvas). */
    const ratio=pixelRatio();s.engine.setSize(Math.round(g.width*ratio),Math.round(g.height*ratio));
    const q=quality(),land=landOf(s.opts),pic=land&&stillOf(s.opts);
    /* A still is a page element (place): the engine has nothing to draw, so the engine's land comes down. */
    if(pic)dropLand(s);
    else if(land)ground(s,B,g,q,land);
    // The geometry's own camera in Babylon's units: its eye, and its turn and pitch as Babylon's yaw and pitch, no roll.
    const {eye,yaw,pitch}=g.camera;
    s.camera.position.set(eye[0]/unit,eye[1]/unit,eye[2]/unit);s.camera.rotation.set(pitch,yaw,0);
    /* The nearest and farthest the engine draws go out with the camera (`dolly`, 1 at rest; a playable area over 100
       moves it back). The nearest is 2 units, not a tenth of one: the eye is never that near anything on the land,
       and the water lies a hundredth of a unit over the ground, which a camera three times as far off could not tell
       apart from it with the nearer plane (ROB-700: dark bars across the stream at the largest playable area). */
    const projection=B.Matrix.PerspectiveFovLH(2*Math.atan(g.height/(2*g.focal)),g.width/g.height,2*g.dolly,200*g.dolly);
    // The plane's resting center at the geometry's screenY, high on the screen, the other players' boards at the top.
    projection.m[9]=2*(.5-g.screenY/g.height);
    s.camera.freezeProjectionMatrix(projection);
    s.geometry=g;
    /* A landscape that moves is drawn by its own loop, once a frame: drawing here as well would draw a camera drag twice over. */
    /* Over a still the canvas is drawn once at each size, empty: after that the camera moves page elements only. */
    const blank=pic?`${s.canvas.width}x${s.canvas.height}`:null,drawn=blank!==null&&s.blank===blank;s.blank=blank;
    pace(s);if(!s.looping&&!drawn){s.land?.time(landClock(s));s.scene.render();}
    /* Ready is said once what the stage draws stands: the still, or the engine's land. The land's builder may still be on its way (ground);
       its arrival paints again, and if it cannot load the still does (landBroken), so ready is said either way. */
    if(land&&!pic&&!s.land)return;
    s.host.dataset.renderer='webgl';s.host.dataset.engine='babylon';s.opts.onReady?.();
  }
  /* THE LAND UNDER THE BOARDS (ROB-681). The land is built for a whole layout -- the plane's width and length, where the stream runs, where the boards lie --
     and built again only when a new layout has been at rest for LAND_REST ms: the plane's length changes at every step
     of a Tilt drag and at every move of a stretch, and a build is some tens of milliseconds. Until then the land that
     stands is drawn under the new camera. */
  const LAND_REST=220;
  function ground(s,B,g,q,land) {
    if(!root.CrankLand){
      if(!s.landLoading)s.landLoading=loadLand().then(()=>{s.landLoading=null;if(current===s&&s.engine&&!s.lostContext&&s.box)paint(s);},
        ()=>{s.landLoading=null;landBroken=true;if(current===s&&s.box){environment(s);place(s);}});
      return;
    }
    const rect=r=>[r.x,r.y,r.width,r.height].map(Math.round);
    const spec={id:land.land,width:g.width,length:g.planeHeight,most:g.base+g.reachMost,cy:Math.round(g.cy*100)/100,streamY:g.land.streamY,streamWidth:g.land.streamWidth,open:Math.round(g.land.open/10)*10,rear:g.rear.map(r=>rect(r.plane||r)),front:rect(g.front.plane||g.front),fog:g.land.fog.map(Math.round),quality:q};
    const key=s.landWant=JSON.stringify(spec);
    if(!s.land||(s.landKey!==key&&s.landRested&&!s.opts.live)){
      const at=landClock(s);
      s.land?.dispose();
      s.land=root.CrankLand.build(B,s.scene,land.land,{...spec,engine:s.engine,camera:s.camera,distance:g.distance});
      s.landKey=key;s.landBuilds=(s.landBuilds||0)+1;if(s.landMeasured)s.land.measure();if(s.looping)s.land.motion(true);s.land.time(at);
    } else if(s.landKey!==key&&!s.landRested){
      clearTimeout(s.landLater);
      s.landLater=setTimeout(()=>{if(current!==s||!s.engine||s.lostContext||!s.box)return;s.landRested=true;try{paint(s);}finally{s.landRested=false;}},LAND_REST);
    }
  }
  function dropLand(s) {
    clearTimeout(s.landLater);
    if(!s.land)return;
    if(s.looping)halt(s);
    s.land.dispose();s.land=null;s.landKey=null;
  }
  /* THE LAND'S CLOCK AND ITS LOOP. The water, the wind and the cloud shadows follow one clock, in seconds. It runs while
     the land is drawn at every frame and stands still otherwise, so nothing jumps when it starts again. The loop runs
     only while a landscape stands, motion is not reduced (CrankMotion) nor switched off (landMotion), the page shows, the graphics context is alive
     and no moment is being held for a still (landFrame): otherwise the land is drawn once per change, like a table.
     Reduced motion holds everything: the clock stops and the motes in the air are not started. */
  function landClock(s) {
    const c=s.clock||(s.clock={at:2.2,since:0,running:false});
    return c.held??(c.running?c.at+(performance.now()-c.since)/1000:c.at);
  }
  /* Motion reduced, as the board last said or as CrankMotion says now. The browser's own "it changed" event is not
     enough to go by: with the land's loop running in the suites' browser, CrankMotion's listener did not hear a change
     that another listener on the same page heard, and the loop ran on for as long as it was watched (measured
     2026-12-23). Why is not known: in a room, and in Chromium by itself, the event arrived every time it was tried
     (ROB-684). So the loop asks at every frame it would draw. */
  const calm=s=>!!(s.opts.reduced||root.CrankMotion?.reduced?.());
  /* THE LANDSCAPE'S MOTION, A SWITCH (ROB-682): Settings › Video, in the app and at the table. Off, the land is drawn
     once per change and stands still, as a table is, and the graphics card rests between moves; the clock keeps its
     moment, so nothing jumps when it is switched on again. Kept on this device as `cm-stage-land-motion` set to `off`
     (nothing kept is on). Read once a page, and again when it is set or when Settings' Cancel puts the key back
     (landMotionKept). Where the landscape is a still nothing moves and the switch is not shown. */
  const LAND_MOTION_KEY='cm-stage-land-motion';
  let motionOn=null;
  function landMotion(){
    if(motionOn===null){motionOn=true;try{motionOn=localStorage.getItem(LAND_MOTION_KEY)!=='off';}catch{/* no storage: on */}}
    return motionOn;
  }
  /** Keep the landscape's motion on or off on this device, and start or stop it where a landscape stands. */
  function setLandMotion(on){
    motionOn=!!on;
    try{if(motionOn)localStorage.removeItem(LAND_MOTION_KEY);else localStorage.setItem(LAND_MOTION_KEY,'off');}catch{/* applied, not remembered */}
    if(current)still(current);return motionOn;
  }
  /** The kept switch read again and applied: after something else has written the key (Restore Play defaults). */
  function landMotionKept(){motionOn=null;if(current)still(current);return landMotion();}
  /** Show it on or off without keeping it (Settings, before Save); null goes back to the one kept. */
  function previewLandMotion(on){if(on===null||on===undefined)return landMotionKept();motionOn=!!on;if(current)still(current);return motionOn;}
  function pace(s) {
    if(current!==s||!s.engine)return;
    const c=s.clock||(landClock(s),s.clock);
    const run=!!s.land&&!!landOf(s.opts)&&!calm(s)&&landMotion()&&!document.hidden&&!s.lostContext&&c.held==null;
    if(run===!!s.looping)return;
    if(run){
      c.since=performance.now();c.running=true;s.looping=true;s.land.motion(true);
      s.frame=()=>{
        if(current!==s||s.lostContext||!s.land)return;
        if(calm(s)){s.opts.reduced=true;environment(s);still(s);return;}
        /* The head look steps here while the loop runs, before the frame is drawn: in an animation frame of its own it
           could run after the engine's, and the land would trail the boards by a frame for the whole look. */
        if(s.look?.due)tick(s,performance.now());
        s.land.time(landClock(s));s.scene.render();s.frames=(s.frames||0)+1;
      };
      s.engine.runRenderLoop(s.frame);
    } else {
      halt(s);s.land?.motion(false);
    }
  }
  /* Stop the loop where it stands: the clock keeps its moment, and a head look waiting on the loop's next frame goes on by itself. */
  function halt(s){const c=s.clock;if(c){c.at=landClock(s);c.running=false;}s.looping=false;s.engine?.stopRenderLoop(s.frame);handBack(s);}
  /* A head look waiting on the loop's next frame goes back to an animation frame of its own when the loop stops. */
  function handBack(s){const L=s.look;if(L?.due){L.due=false;L.raf=requestAnimationFrame(n=>tick(s,n));}}
  /* When what decides the loop changes with no new layout (motion reduced or allowed again): decide, and draw the land once if it now stands still. */
  function still(s){
    if(current!==s||!s.engine||s.lostContext||!s.land)return;
    pace(s);if(!s.looping){s.land.time(landClock(s));s.scene.render();}
  }
  /** Hold a landscape at a moment (seconds) and draw that one frame, for a still or a frame-by-frame capture; null lets
      it run again. Returns the moment drawn, or null where no landscape stands. */
  function landFrame(seconds){
    const s=current;if(!s?.land||!s.engine||s.lostContext)return null;
    const c=s.clock||(landClock(s),s.clock);
    if(seconds===null||seconds===undefined){if(c.held!=null){c.at=c.held;c.held=null;}still(s);return landClock(s);}
    c.held=Math.max(0,Number(seconds)||0);pace(s);s.land.time(c.held);s.scene.render();return c.held;
  }
  /** Turn the engine's own frame timers on for the landscape (tools/board-shots.mjs --perf): its info() then carries them. */
  function landMeasure(){const s=current;if(!s)return false;s.landMeasured=true;s.land?.measure();return !!s.land;}
  /* THE HEAD LOOK (Rob, 2026-10-25): "If I wanted to look at cards on the right side of my board in real life, I would
     turn my head slightly to center that section of the cards in my view, then I would tilt my shoulders slightly in that
     direction AND slightly tilt my head down ... then I would look down slightly to read." The place held is P on the
     table. u is its offset across the board from the centerline (of the half width), v its depth from where the camera
     looks at rest (of the half depth), and r = min(1, hypot(u, v)) how far out it is. Three motions overlap as a person's
     do, each eased in and out (cubic):
       - the head turns toward P first (0-60% of the time);
       - the shoulders lean toward it (20-80%): the eye moves 30% of the way across to P and a quarter of the way in
         depth, and drops by 6% of its height at r = 1, lowering the angle onto that part of the table;
       - the head pitches down (40-100%), so P ends at the center of the view, and leans in to read (60-100%): the eye
         goes 6% + 10%·r of the rest of the way toward P.
     It takes 0.25 s + 0.40 s·r, so the farthest places take about 0.65 s. Letting go runs the same motion backward from
     wherever it has reached -- a release halfway takes half the time -- and ends exactly at the resting camera. Reduced
     motion (CrankMotion) jumps to either end.
     SOFTER, A GLANCE (Rob, 2026-10-25: "softer, about half"): every part of the motion -- the turn, the lean, the pitch and
     the read -- is `LOOK.strength` (one half) of what would center P exactly, so P ends halfway to the center of the view.
     The timing is unchanged. The Admin tab in Settings carries the strength on this device.
     UP, THEN OVER, THEN CLOSER (Rob, 2026-10-26: "the camera should move (not look) up slightly as a head would when getting
     ready to lean over, then the zoom that occurs when looking down at the end should be a bit more, maybe 25-35% more"):
       - the eye rises first, straight up, without turning to look: 2% of its height over the table at r = 1 (1% at the
         centerline), in by 35% of the time and given back by 90% as the shoulders carry it over and down;
       - the read goes 30% farther toward P (`readBy`), so the place held is drawn about a third larger at the end.
     THE HEAD TURNS WITH THE POINTER (Rob, 2026-10-26: "if I move the mouse while still holding ... it should 'turn the
     head', the camera with the direction and distance of the mouse from the original place clicked"): while the look is
     held, the pointer's offset from the place pressed turns the head by the angle that offset spans in the view (atan of
     the offset over the focal length), across for yaw and down for pitch, so what was under the pointer comes toward where
     it was pressed. It follows with a head's lag (`steerMs`, 80 ms), never past 34 degrees aside or the near horizon above,
     nor past straight down; letting go takes it home with the rest of the motion. */
  const LOOK={turn:[0,.6],rise:[0,.35,.9],lean:[.2,.8],pitch:[.4,1],read:[.6,1],strength:.5,riseBy:.02,readBy:1.3,steerMs:80,steerYaw:.6,steerLow:.17,forward:.12,dropBy:.06};
  /* The Admin tab in Settings carries the strength (0 to 1, kept on the device as cm-look-strength); unset, the half Rob chose. */
  const lookStrength=()=>{try{const v=localStorage.getItem('cm-look-strength'),n=Number(v);return v!==null&&v!==''&&n>=0&&n<=1?n:LOOK.strength;}catch{return LOOK.strength;}};
  const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  const phase=(t,[a,b])=>ease(clamp((t-a)/(b-a),0,1));
  function aim(g,P) {
    const eye=g.camera.eye, u=clamp((P[0]-g.pan.x)/(g.width/2),-1,1), v=clamp((-P[2]-g.pan.y)/(g.base/2),-1,1), r=Math.min(1,Math.hypot(u,v));
    /* LEANING OVER THE TABLE (Rob, 2026-10-28: "the camera should move forward over the table a bit, leaning over the table, to look down at the held spot"):
       the eye goes forward toward the place held, whatever side of the table it is on, by `LOOK.forward` of the way (more for a far place), and drops with it. */
    const lean=[.3*(P[0]-eye[0]),-(.06+LOOK.dropBy*r)*eye[1],LOOK.forward*(.5+.5*r)*(P[2]-eye[2])], leaned=eye.map((n,i)=>n+lean[i]);
    const k=(.06+.1*r)*LOOK.readBy, read=leaned.map((n,i)=>k*(P[i]-n)), d=P.map((n,i)=>n-leaned[i]-read[i]);
    const f=lookStrength();
    return {lean:lean.map(n=>n*f),read:read.map(n=>n*f),yaw:f*Math.atan2(d[0],d[2]),pitch:f*(Math.atan2(-d[1],Math.hypot(d[0],d[2]))-g.camera.pitch),rise:LOOK.riseBy*eye[1]*(.5+.5*r),r,ms:250+400*r,point:P};
  }
  const mix=(a,b,k)=>({...b,lean:a.lean.map((n,i)=>n+(b.lean[i]-n)*k),read:a.read.map((n,i)=>n+(b.read[i]-n)*k),yaw:a.yaw+(b.yaw-a.yaw)*k,pitch:a.pitch+(b.pitch-a.pitch)*k,rise:a.rise+(b.rise-a.rise)*k,ms:a.ms+(b.ms-a.ms)*k});
  // A new hold while the last one is still easing back turns toward the new place over 150 ms, rather than jumping.
  const aimNow=(L,now)=>L.from&&now-L.since<150?mix(L.from,L.aim,ease(clamp((now-L.since)/150,0,1))):L.aim;
  // The rise: up by 35% of the time, back by 90%.
  const lift=t=>phase(t,[LOOK.rise[0],LOOK.rise[1]])-phase(t,[LOOK.rise[1],LOOK.rise[2]]);
  function pose(a,t,turned=null) {
    const l=phase(t,LOOK.lean),k=phase(t,LOOK.read),h=ease(clamp(t,0,1));
    return {x:a.lean[0]*l+a.read[0]*k,y:a.lean[1]*l+a.read[1]*k+(a.rise||0)*lift(t),z:a.lean[2]*l+a.read[2]*k,
      yaw:a.yaw*phase(t,LOOK.turn)+(turned?.yaw||0)*h,pitch:a.pitch*phase(t,LOOK.pitch)+(turned?.pitch||0)*h};
  }
  /** The head look's pose at progress t toward a table point (world), for a geometry at rest: what the motion draws. */
  const headPose=(g,world,t,turned=null)=>pose(aim(g,world),t,turned);
  /* The look's next step: in the landscape's loop while it runs (pace), otherwise in an animation frame of its own. */
  const nextLook=(s,L)=>{if(s.looping){L.raf=null;L.due=true;}else L.raf=requestAnimationFrame(n=>tick(s,n));};
  function tick(s,now) {
    const L=s.look;if(!L||current!==s)return;
    L.raf=null;L.due=false;
    const dt=Math.max(0,now-L.last),a=aimNow(L,now);L.last=Math.max(L.last,now);
    L.t=s.opts.reduced?(L.dir>0?1:0):clamp(L.t+L.dir*dt/a.ms,0,1);
    /* The turn the pointer asks for, followed with a head's lag. */
    if(L.steer){const q=s.opts.reduced?1:1-Math.exp(-dt/LOOK.steerMs),w=L.turned;L.turned={yaw:w.yaw+(L.steer.yaw-w.yaw)*q,pitch:w.pitch+(L.steer.pitch-w.pitch)*q};}
    s.pose=L.t>0?pose(a,L.t,L.turned):null;
    if(s.box)place(s);
    if(L.t===0&&L.dir<0){s.look=null;return;}
    const turning=L.steer&&(Math.abs(L.steer.yaw-L.turned.yaw)>1e-6||Math.abs(L.steer.pitch-L.turned.pitch)>1e-6);
    if(L.t===1&&L.dir>0&&!(L.from&&now-L.since<150)&&!turning)return;
    nextLook(s,L);
  }
  /** Start the head look at a viewport point. Returns the motion's length and reach, or null off the table's plane. */
  function look(clientX,clientY) {
    const s=current;if(!s?.box||s.opts.flat)return null;
    const box=s.host.getBoundingClientRect(),g=geo(s,{look:null});
    const hit=g.unproject(clientX-box.left,clientY-box.top);if(!hit)return null;
    const target=aim(g,hit.world),now=performance.now(),L=s.look;
    // The clock starts now, not at the next frame; a motion still running keeps its frames.
    s.look=L?{...L,from:aimNow(L,now),since:now,aim:target,dir:1,last:now,started:now,back:null}:{aim:target,t:0,dir:1,from:null,since:now,last:now,started:now,back:null};
    if(s.opts.reduced)tick(s,now);else if(!s.look.raf&&!s.look.due)nextLook(s,s.look);
    return {ms:target.ms,r:target.r,point:hit};
  }
  /** While held: turn the head by the pointer's offset (px) from the place pressed. */
  function steer(dx,dy) {
    const s=current,L=s?.look;if(!L||L.dir<0||!s.box)return;
    const g=geo(s,{look:null}),down=g.camera.pitch+L.aim.pitch;
    L.steer={yaw:clamp(Math.atan2(dx,g.focal),-LOOK.steerYaw,LOOK.steerYaw),pitch:clamp(Math.atan2(dy,g.focal),LOOK.steerLow-down,Math.PI/2-down)};
    L.turned??={yaw:0,pitch:0};
    const now=performance.now();
    if(s.opts.reduced)tick(s,now);else if(!L.raf&&!L.due){L.last=Math.max(L.last,now);nextLook(s,L);}
  }
  /** Let go: the same motion backward, from wherever it has reached. */
  function unlook() {
    const s=current,L=s?.look;if(!L)return;
    const now=performance.now();L.dir=-1;L.last=now;L.back={at:now,t:L.t};
    if(s.opts.reduced)tick(s,now);else if(!L.raf&&!L.due)nextLook(s,L);
  }
  /** The table point under a viewport point as the stage is drawn now: plane pixels, and the world point. */
  function pick(clientX,clientY) {
    const s=current;if(!s?.view)return null;
    const box=s.host.getBoundingClientRect();return s.view.unproject(clientX-box.left,clientY-box.top);
  }
  const planeOf=(g,P)=>{const c=Math.cos(g.yaw),q=Math.sin(g.yaw),Y=-P[2];return [c*P[0]+q*Y+g.width/2,-q*P[0]+c*Y+g.cy];};
  // Presentation diagnostics only: no cards, decisions, credentials, or game-room state.
  function diagnostics() {
    const s=current;if(s?.opts.flat)return {renderer:'flat',focus:!!s.view?.focus,board:s.view?.board||null,pan:s.view?{...s.view.pan}:null,view:s.view};
    if(!s?.engine||!s.geometry)return {renderer:s?.host.dataset.renderer||'unmounted'};
    const B=root.BABYLON,g=s.geometry,port=new B.Viewport(0,0,g.width,g.height);
    /* Where the engine draws the land against where the page lays the boards: three points down the middle of its stream, where the engine draws
       them and where the page's geometry puts the same points of the plane. */
    const L=s.land||null,drawn=landOf(s.opts);
    const land=L?{...L.info(),builds:s.landBuilds||0,frames:s.frames||0,looping:!!s.looping,clock:landClock(s),held:s.clock?.held??null,current:s.landKey===s.landWant,
      streamY:L.spec.streamY,stream:[.25,.5,.75].map(k=>{
        const x=L.spec.width*k,y=L.streamAt(x),X=(x-L.spec.width/2)/50,Z=-(y-L.spec.cy)/50,p=B.Vector3.Project(new B.Vector3(X,0,Z),B.Matrix.Identity(),s.scene.getTransformMatrix(),port);
        return {engine:[p.x,p.y],page:g.project(X*50+g.width/2,-Z*50+g.cy)};})}:null;
    /* The plane's four corners through the engine's camera (on the ground, at the height the stream is drawn at), against `domQuad`, where the page
       lays the same corners: the check the table top's corners made while there were tables (ROB-705). The camera's own matrices, made now: over a
       still the engine draws nothing as the camera moves (paint still places its camera), so the scene's last frame would be stale. */
    const view=s.camera.getViewMatrix(true).multiply(s.camera.getProjectionMatrix());
    const quad=[[0,0],[g.width,0],[g.width,g.planeHeight],[0,g.planeHeight]].flatMap(([x,y])=>{
      const p=B.Vector3.Project(new B.Vector3((x-g.width/2)/50,0,-(y-g.cy)/50),B.Matrix.Identity(),view,port);return [p.x,p.y];});
    /* The projection the DOM draws: its transform after the scale(k) of a mat laid out k times larger (sharpness). */
    const front=s.host.querySelector('.cm-stage-front'),k=Number(front?.dataset.sharp||1),shown=front?Array.from(new DOMMatrix(getComputedStyle(front).transform).toFloat64Array()).map((v,i)=>i<8?v*k:v):null;
    /* `frame` counts the scene's draws: a suite's way to see that a change drew once, or that the loop alone is drawing. */
    return {renderer:'babylon',frame:s.scene.getFrameId(),meshes:s.scene.meshes.length,materials:s.scene.materials.length,textures:s.scene.textures.length,quad,domQuad:g.quad,
      camera:{position:s.camera.position.asArray(),rotation:s.camera.rotation.asArray()},pan:{...g.pan},
      look:s.look?{t:s.look.t,dir:s.look.dir,ms:s.look.aim.ms,r:s.look.aim.r,clock:s.look.last,started:s.look.started,back:s.look.back,at:g.project(...planeOf(g,s.look.aim.point)),
        rise:s.look.aim.rise,steer:s.look.steer?{...s.look.steer}:null,turned:s.look.turned?{...s.look.turned}:null}:null,
      center:[g.width/2,g.screenY],front:{shown,matrix:g.front.matrix,height:g.front.height,quad:g.front.quad},rear:g.rear.map(r=>({height:r.height,width:r.width})),
      length:{base:g.base,reach:g.reach,most:g.reachMost,plane:g.planeHeight,built:L?L.spec.length:null},
      /* The background drawn: a landscape, its own backdrop (no video since ROB-705). */
      backdrop:{id:drawn?.id??null},
      land,
      /* Where the stage has put the boards (ROB-700): the playable area laid out, the stream's line down the screen, how far back the camera
         stands, and each board's place on the plane and its four corners on the page. */
      place:{area:g.land?g.land.area??null:null,streamScreen:g.land?g.land.streamScreen??null:null,dolly:g.dolly,front:{x:g.front.x,width:g.front.width,quad:g.front.quad},rear:g.rear.map(r=>({x:r.x,width:r.width,height:r.height,quad:r.quad}))},
      /* A still: its picture, whether it has arrived, the rectangle's corners as the page's geometry puts them and the matrix the picture is shown with, and the haze's two lines. */
      still:g.land?.still&&s.still?.isConnected?{id:drawn?.id??null,src:s.still.getAttribute('src'),size:[s.still.width,s.still.height],loaded:s.still.complete&&s.still.naturalWidth>0,rect:{x:g.land.still.x,y:g.land.still.y,width:g.land.still.width,height:g.land.still.height},
        quad:g.land.still.quad,shown:Array.from(new DOMMatrix(getComputedStyle(s.still).transform).toFloat64Array()),haze:{lines:g.land.haze,hidden:s.haze.hidden},grass:s.host.style.getPropertyValue('--land-grass')}:null,
      graphics:{resolution:resNow(),software:softwareGL(),ratio:pixelRatio(),canvas:[s.canvas.width,s.canvas.height],css:[s.canvas.clientWidth,s.canvas.clientHeight],dither:s.scene.imageProcessingConfiguration.ditheringEnabled}};
  }
  function unmount() {
    const s=current;current=null;if(!s)return;
    root.CrankHolo?.clear();
    if(s.look?.raf)cancelAnimationFrame(s.look.raf);
    s.unhear?.();
    if(s.landVisibility)document.removeEventListener('visibilitychange',s.landVisibility);
    clearTimeout(s.landLater);if(s.looping){s.engine?.stopRenderLoop(s.frame);s.looping=false;}try{s.land?.dispose();}catch{/* gone with its scene */}s.land=null;
    /* The host keeps its word that it is a landscape (data-land) until a stage is next mounted on it (environment): the boards on it stay laid out for the
       landscape meanwhile, and the page styles them by that word (no mats, the action pop-up in its place). Taken off here, a board between two stages
       (the page under it rendered again, ROB-700) stood laid out for a landscape and styled as if it were none, its pop-up over the other players' boards. */
    s.ground?.remove();delete s.host.dataset.landStill;s.host.style.removeProperty('--land-grass');
    if(s.canvas){s.canvas.removeEventListener('webglcontextlost',s.lost);s.canvas.remove();}
    s.scene?.dispose();s.engine?.dispose();
  }
  root.CrankStage=Object.freeze({geometry,sideMargins,SIDE_KEEP,flatGeometry,MAT_MIN,MAT_MOST,FLAT_ZOOM,AREA,OTHERS,REAR_ROWS,floorTilt,TILT_LIMIT,carousel,appearances,mount,layout,unmount,diagnostics,geometryNow:()=>current&&!current.opts.flat?current.view||null:null,look,steer,unlook,headPose,pick,
    landAvailable,landDraw:id=>landDraw(appearances.backgrounds.find(x=>x.id===(id??DEFAULT_BACKGROUND))),backgroundOf,DEFAULT_BACKGROUND,landFrame,landMeasure,LAND_DRAW_KEY,
    landMotion,setLandMotion,landMotionKept,previewLandMotion,LAND_MOTION_KEY,
    resolution,previewResolution,setResolution,RESOLUTION:Object.freeze({key:RES_KEY,min:RES_MIN,max:RES_MAX,default:RES_DEFAULT})});
})(globalThis);
