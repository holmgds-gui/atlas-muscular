/* Muscle Atlas — 3D body (owner, nov/2026: "adicione o modelo 3D no app com um botão 3D").
   Loaded only when the 3D button is tapped (import("./3d/v3.js")). Three.js comes from jsDelivr through the import map
   in index.html; the models are 3d/corpo-14.glb (male; 0.71 more muscle volume, 0.76 skin weights) and 3d/corpo-f-8.glb (now 3d/corpo-f-12.glb; 0.70: mannequin head shaped on the skull; more feminine in 0.66; female, owner 0.15–0.17; mannequin head 0.54, plain 0.57, smooth egg 0.58, jaw 0.59–0.60), each with its joint
   marks (3d/juntas-4.json, 3d/juntas-f-5.json — on the skeleton's joint centres since 0.68) (BodyParts3D, © DBCLS, CC BY-SA 2.1 JP, simplified, grouped by the
   Atlas muscle keys, A-pose, Classic Physique upper body, proportional legs, skull, skin on hands/feet — built by tools/corpo3d/build.py, see docs/FONTES.md).
   The 2D figure stays the source of truth: the app tells this viewer which key is red (on), orange (syn) and what colour
   the 2D figure shows for the rest (groups, cardio), and a tap here is passed back to the same code as a tap in 2D.

   mount(box, api) → {sync(state), view(v), refit(), sex(s), dispose()}
     api.sex()          — "m" | "f": which body to load first (sex(s) swaps it later)
     api.tap(key|null)  — a tap on a muscle (or on nothing)
     api.covered()      — true when the figure is the small one in the corner (taps only enlarge it, no rotating)
     api.progress(0..1), api.ready(), api.fail()
     xray("off"|"raiox"|"esq") — 0.65: skeleton (3d/ossos-N.glb, loaded the first time): Raio-X = see-through muscles with
       the bones inside, Esqueleto = bones only; api.xrProg(0..1|null) shows its loading, api.xrFail() when it could not load */
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";/* T65: models stored with lossless EXT_meshopt_compression (tools/corpo3d/meshopt.mjs) */
/* 0.80 (owner: "no supino o braço fica muito fino … está esticando muito"): dual-quaternion skinning. With the usual
   linear blend a part that twists (the forearm turning ~140° to hold the bar) or bends a lot (elbow, knee) shrinks — the
   "candy wrapper". Here each bone's matrix is turned into a dual quaternion (skinBody(): skeleton.update writes them
   into the first 8 floats of each bone's slot in the bone texture) and the shader blends those, which keeps the volume.
   All the SkinnedMeshes of the app are this body, so the chunks are replaced for every material. */
THREE.ShaderChunk.skinning_pars_vertex=THREE.ShaderChunk.skinning_pars_vertex.replace("uniform mat4 bindMatrix;","uniform mat4 bindMatrix;\n\tattribute float skinDq;");
/* 0.83: each vertex mixes the two ways (skinDq, from skinBody → dqShare()): 1 = dual quaternion (forearm twist, elbow, knee
   keep their volume), 0 = linear (the "sheets" that stretch from the trunk to a limb — armpit, chest, back, hip — which
   with dual quaternions swing out on an arc and fold inside out when the arm goes overhead) */
THREE.ShaderChunk.skinbase_vertex=`#ifdef USE_SKINNING
	mat4 dqmX=getBoneMatrix(skinIndex.x),dqmY=getBoneMatrix(skinIndex.y),dqmZ=getBoneMatrix(skinIndex.z),dqmW=getBoneMatrix(skinIndex.w);
	vec4 dqR=dqmX[0]*skinWeight.x,dqD=dqmX[1]*skinWeight.x;
	float dqs=dot(dqmX[0],dqmY[0])<0.0?-1.0:1.0;dqR+=dqmY[0]*skinWeight.y*dqs;dqD+=dqmY[1]*skinWeight.y*dqs;
	dqs=dot(dqmX[0],dqmZ[0])<0.0?-1.0:1.0;dqR+=dqmZ[0]*skinWeight.z*dqs;dqD+=dqmZ[1]*skinWeight.z*dqs;
	dqs=dot(dqmX[0],dqmW[0])<0.0?-1.0:1.0;dqR+=dqmW[0]*skinWeight.w*dqs;dqD+=dqmW[1]*skinWeight.w*dqs;
	float dqL=max(length(dqR),1e-6);dqR/=dqL;dqD/=dqL;
#endif`;
THREE.ShaderChunk.skinning_pars_vertex+=`
#ifdef USE_SKINNING
	vec3 dqRot(vec4 r,vec3 p){return p+2.0*cross(r.xyz,cross(r.xyz,p)+r.w*p);}
	vec3 dqTr(vec4 r,vec4 d){return 2.0*(r.w*d.xyz-d.w*r.xyz+cross(r.xyz,d.xyz));}
	vec3 dqLin(mat4 a,mat4 b,mat4 c,mat4 e,vec4 w,vec3 p){
		return w.x*(dqRot(a[0],p)+dqTr(a[0],a[1]))+w.y*(dqRot(b[0],p)+dqTr(b[0],b[1]))+w.z*(dqRot(c[0],p)+dqTr(c[0],c[1]))+w.w*(dqRot(e[0],p)+dqTr(e[0],e[1]));}
	vec3 dqLinN(mat4 a,mat4 b,mat4 c,mat4 e,vec4 w,vec3 n){return w.x*dqRot(a[0],n)+w.y*dqRot(b[0],n)+w.z*dqRot(c[0],n)+w.w*dqRot(e[0],n);}
#endif`;
THREE.ShaderChunk.skinning_vertex=`#ifdef USE_SKINNING
	vec3 dqp=(bindMatrix*vec4(transformed,1.0)).xyz;
	vec3 dqA=dqRot(dqR,dqp)+dqTr(dqR,dqD),dqB=dqLin(dqmX,dqmY,dqmZ,dqmW,skinWeight,dqp);
	transformed=(bindMatrixInverse*vec4(mix(dqB,dqA,skinDq),1.0)).xyz;
#endif`;
THREE.ShaderChunk.skinnormal_vertex=`#ifdef USE_SKINNING
	vec3 dqn=mat3(bindMatrix)*objectNormal;dqn=normalize(mix(dqLinN(dqmX,dqmY,dqmZ,dqmW,skinWeight,dqn),dqRot(dqR,dqn),skinDq));objectNormal=mat3(bindMatrixInverse)*dqn;
	#ifdef USE_TANGENT
		vec3 dqt=mat3(bindMatrix)*objectTangent;dqt=mix(dqLinN(dqmX,dqmY,dqmZ,dqmW,skinWeight,dqt),dqRot(dqR,dqt),skinDq);objectTangent=mat3(bindMatrixInverse)*dqt;
	#endif
#endif`;
const _dqM=new THREE.Matrix4(),_dqQ=new THREE.Quaternion();
function dqSkeleton(sk){const up=sk.update.bind(sk);
  sk.update=function(){up();const a=this.boneMatrices;
    for(let i=0,n=this.bones.length;i<n;i++){const o=16*i;_dqM.fromArray(a,o);_dqQ.setFromRotationMatrix(_dqM);
      const x=_dqQ.x,y=_dqQ.y,z=_dqQ.z,w=_dqQ.w,tx=a[o+12],ty=a[o+13],tz=a[o+14];
      a[o]=x;a[o+1]=y;a[o+2]=z;a[o+3]=w;
      a[o+4]=0.5*(tx*w+ty*z-tz*y);a[o+5]=0.5*(-tx*z+ty*w+tz*x);a[o+6]=0.5*(tx*y-ty*x+tz*w);a[o+7]=-0.5*(tx*x+ty*y+tz*z)}}
  return sk}

/* the parsed bodies are kept here and shared by every viewer (Atlas, Progresso, Força, Stories): one download, one
   parse, the geometry is shared between copies (owner 0.18: 3D in the whole app) */
const SCN={};
/* head (owner 0.54): "cabeca" = mannequin (default), "osso" + "pele_n" = skull with the front of the neck; Settings picks */
let HEAD="mq";const HEADS=new Set();
export function setHead(h){HEAD=h==="skull"?"skull":"mq";HEADS.forEach(f=>f())}
function getScene(file,onProg){
  if(!SCN[file])SCN[file]=(async()=>{const r=await fetch(new URL(file,import.meta.url));if(!r.ok)throw 0;const tot=+r.headers.get("content-length")||4000000;let buf;
    if(r.body&&r.body.getReader){const rd=r.body.getReader(),ch=[];let got=0;
      for(;;){const {done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;onProg&&onProg(Math.min(1,got/tot))}
      buf=await new Blob(ch).arrayBuffer()}else buf=await r.arrayBuffer();
    return new Promise((ok,no)=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buf,"",g=>ok(g.scene),no))})().catch(e=>{delete SCN[file];throw e});
  return SCN[file]}
export function mount(box, api){
  const canvas=document.createElement("canvas");canvas.className="v3c";box.prepend(canvas);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});renderer.localClippingEnabled=true;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(32,1,0.05,20);
  const controls=new OrbitControls(camera,canvas);
  /* zoom goes toward the finger, two fingers also move the body, the point it turns around stays inside the body */
  controls.enableDamping=true;controls.dampingFactor=0.1;controls.enablePan=true;controls.screenSpacePanning=true;controls.zoomToCursor=true;
  controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};controls.minDistance=0.3;controls.maxDistance=9;controls.rotateSpeed=0.85;
  /* owner: never straight from above or below (at most ~35° above and ~30° below the horizon) */
  controls.minPolarAngle=THREE.MathUtils.degToRad(72);controls.maxPolarAngle=THREE.MathUtils.degToRad(108);   /* owner 0.19: closer to level (was 55–120°) */
  /* owner 0.48 (Atlas, "muito mole, solto"): firm — stops the moment the finger lifts (no inertia), turns sideways and only
     a little up/down (±12°, owner 0.51), and the pinch zooms a bit faster than the fingers */
  if(api.firm){controls.enableDamping=false;controls.minPolarAngle=THREE.MathUtils.degToRad(78);controls.maxPolarAngle=THREE.MathUtils.degToRad(102);controls.zoomSpeed=1.35;controls.rotateSpeed=0.55}   /* 0.51: a little up/down (±12°) follows the mouse/finger again; 0.56: turns slower (owner: "muito rápido o girar", 0.85 → 0.55) */
  let XR="off",bones=null,bonesSex=null,boneN=0,boneMs=[],bonesVis=false;
  let CLOUD=null,ready=false,BB=new THREE.Box3(new THREE.Vector3(-.4,0,-.2),new THREE.Vector3(.4,1.7,.2)),CY=0.9,need=true,alive=true,curV="front";
  scene.add(new THREE.HemisphereLight(0xffffff,0x9aa0a8,1.25));
  const key=new THREE.DirectionalLight(0xffffff,1.6);key.position.set(0.6,0.8,1);camera.add(key);
  const rim=new THREE.DirectionalLight(0xffffff,0.45);rim.position.set(-1,0.3,-0.6);camera.add(rim);scene.add(camera);

  const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const C={};const readColors=()=>{for(const [k,v] of [["m","--v3-m"],["mlo","--v3-mlo"],["bone","--v3-bone"],["sep","--v3-sep"],["fib","--v3-fib"],["base","--v3-base"],["hov","--v3-hov"],["aura","--v3-aura"],["target","--target"],["syn","--syn"],["art","--fig-art"],["art2","--fig-art2"],["surf","--surface"],["thi","--target-hi"]])C[k]=new THREE.Color(css(v)||"#888");
    C.acc=new THREE.Color(css("--accent")||css("--target")||"#E8343B");
    C.sepA=parseFloat(css("--v3-sepa"))||.45;/* skeleton: real bone ivory in both themes (the skull head keeps --v3-bone) */C.osso=new THREE.Color("#e6decd");C.cart=C.osso.clone().lerp(new THREE.Color("#9db3c9"),0.42)};readColors();

  const parts={},pickables=[],meshes=[];let state={},hov=null,hovJ=null,root=null,curSex=null;
  /* the female breasts are split by the pectoral part under them ("mama_peito_medial"…): same colour, a tap on them is a tap on that part */
  const BASEK=k=>k.startsWith("mama_")?k.slice(5):k;
  /* owner 0.17: the female breasts are a see-through "aura" (node "mama"): no tap, no outline, the pectoral shows through */
  const ghosts=[];
  /* aura: almost clear in the middle, stronger toward the outline (like a glow around the shape) */
  const ghostMat=()=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.FrontSide,vertexColors:true,uniforms:{col:{value:new THREE.Color()},a0:{value:.14},a1:{value:.45},sagP:{value:new THREE.Vector3()},sagN:{value:new THREE.Vector3(0,0,1)},sagK:{value:0}},
    vertexShader:`#include <common>
#include <skinning_pars_vertex>
uniform vec3 sagP;uniform vec3 sagN;uniform float sagK;varying vec3 vN;varying vec3 vV;varying float vF;void main(){
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
float sgd=dot(transformed-sagP,sagN);if(sgd>0.0)transformed-=sagN*sgd*sagK;
vec4 mv=modelViewMatrix*vec4(transformed,1.0);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vF=color.r;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform vec3 col;uniform float a0;uniform float a1;varying vec3 vN;varying vec3 vV;varying float vF;void main(){float r=1.0-abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(col,(a0+a1*pow(r,3.0))*vF);}`});   /* vF: fades out toward the edge */
  const jScene=new THREE.Scene(),jMarks=[],jFills=[];jScene.visible=false;
  const ringG=new THREE.RingGeometry(0.62,1,40),dotG=new THREE.CircleGeometry(0.64,40);
  function clearJoints(){for(const g of jMarks){jScene.remove(g);g.children.forEach(c=>c.material.dispose())}jMarks.length=0;jFills.length=0}
  function addJoints(JT){for(const [j,pts] of Object.entries(JT))for(const p of pts){const g=new THREE.Group();g.position.set(p[0],p[1],p[2]);
    const mk=(geo,o)=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true}));m.renderOrder=o;g.add(m);return m};
    const fill=mk(dotG,10),ring=mk(ringG,11);fill.userData.j=j;g.userData={j,fill,ring,i:pts.indexOf(p)};jMarks.push(g);jFills.push(fill);jScene.add(g)}paint()}
  const ro=new ResizeObserver(()=>{resize();need=true});ro.observe(box);
  let lastSz=null;
  function resize(){const r=box.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();need=true;
    /* the box changed shape (small figure in the corner, sheet up/down): fit the whole body again, keeping the side it is seen from */
    if(lastSz&&ready&&(Math.abs(r.width/lastSz[0]-1)>.15||Math.abs(r.height/lastSz[1]-1)>.15)){const dir=camera.position.clone().sub(controls.target).normalize();
      if(MOT){controls.target.copy(MOT.tgt);camera.position.copy(MOT.tgt).add(dir.multiplyScalar(fitD()*MOT.dk))}
      else{controls.target.set(0,CY,0);camera.position.copy(controls.target).add(dir.multiplyScalar(fitD()))}}
    lastSz=[r.width,r.height];if(ready&&!MOT)lims()}
  /* owner (0.14, tighter in 0.19): not far away (1.1× the framing, was 1.3×) and not too close (0.5×, was 0.3 m) */
  function lims(){const f=fitD();controls.maxDistance=f*1.1;controls.minDistance=f*0.5}
  const reduce=()=>document.documentElement.classList.contains("noanim")||matchMedia("(prefers-reduced-motion: reduce)").matches;
  let BW=1.2,BH=1.7;
  /* the whole body fits the box with a small margin, whatever its shape */
  const fitD=()=>{const t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));return Math.max(BH*1.06/(2*t),BW*1.08/(2*t*camera.aspect))};
  function view(v,anim=true){curV=v;if(MOT)return;const d=fitD(),a=v==="back"?Math.PI:0;
    const to=new THREE.Vector3(Math.sin(a)*d,CY+0.03,Math.cos(a)*d),tt=new THREE.Vector3(0,CY,0);
    if(!anim||reduce()){camera.position.copy(to);controls.target.copy(tt);need=true;return}
    const from=camera.position.clone(),t0=performance.now(),ft=controls.target.clone();
    /* turn around the body instead of cutting through it */
    const fa=Math.atan2(from.x,from.z),fd=Math.hypot(from.x,from.z);let da=a-fa;da=Math.atan2(Math.sin(da),Math.cos(da));
    (function step(){if(!alive||MOT)return;const k=Math.min(1,(performance.now()-t0)/550),e=1-Math.pow(1-k,3),ang=fa+da*e,dd=fd+(d-fd)*e;
      camera.position.set(Math.sin(ang)*dd,from.y+(to.y-from.y)*e,Math.cos(ang)*dd);controls.target.lerpVectors(ft,tt,e);need=true;if(k<1)requestAnimationFrame(step)})()}

  function paint(){const art=!!state.__art,dk=C.m.getHSL({}).l<0.42;let anySel=!!state.__j;
    for(const [k0,o] of Object.entries(parts)){if(k0==="mama"){o.userData.gm.uniforms.col.value.copy(art?C.art:C.aura);continue}const k=BASEK(k0),s=art?{}:state[k]||{};
    if(s.on||s.syn||(s.c&&!s.dim))anySel=true;
    const c=art?(/^(osso|fundo|base|pele|pele_n|cabeca|tend)$/.test(k)?C.art:C.art2):s.on?C.target:s.syn?C.syn:k==="osso"?C.bone:k==="fundo"||k==="base"?C.base:k==="deco"||k==="tend"?C.mlo:/^(pele|pele_n|cabeca)$/.test(k)?C.m:s.c?(s.dim?new THREE.Color(s.c).lerp(C.m,.75):new THREE.Color(s.c)):(k===hov?C.hov:C.m);
    if(o.userData.fu)o.userData.fu.value.copy(C.fib);baseU.value.copy(C.base);
    o.material.color.copy(c);o.material.emissive.copy(s.on?C.target:s.syn?C.syn:new THREE.Color(0));o.material.emissiveIntensity=s.on||s.syn?0.18:0;
    /* Raio-X: glassy muscles, the red/orange ones a bit stronger so they still read */
    if(xrOn()&&XR==="raiox"&&o.material.isMeshStandardMaterial){o.material.opacity=s.on?0.55:s.syn?0.45:/^(pele|cabeca)$/.test(k)?(dk?0.16:0.1):(dk?0.26:0.16)}}
    /* 0.91: subtle Fresnel rim light on body silhouette in the active accent colour (tamed when a muscle is focused, off in X-ray/Skeleton) */
    rimColU.value.copy(C.acc);
    /* 0.97: a bit stronger (owner: "aumente bem pouco essa luz vermelha dele") */rimIntU.value=(xrOn()&&(XR==="raiox"||XR==="esq"))?0:(anySel?(dk?0.07:0.035):(dk?0.32:0.13));
    for(const o of boneMs)o.material.color.copy(isCart(o.userData.k)?C.cart:C.osso);
    /* Articulações: the joint marks (ring + dot, like the 2D) show only in that mode; the chosen joint is red */
    jScene.visible=art;for(const j of jMarks){const on=state.__j===j.userData.j;j.userData.fill.material.color.copy(on?C.target:(j.userData.j===hovJ?C.syn:C.surf));j.userData.ring.material.color.copy(on?C.thi:C.syn)}
    need=true}

  /* separation lines: every mesh is drawn once more with its own id into an off-screen buffer; a full-screen pass draws a
     thin dark line wherever neighbouring pixels have different ids (where muscles meet, at bones, around the outline) */
  const idT=new THREE.WebGLRenderTarget(2,2,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  /* 0.76: skinning-aware (the body bends with the skeleton) */
  const idVS=`#include <common>
#include <skinning_pars_vertex>
attribute float omb;uniform vec2 lv;varying float vx;varying float vy;void main(){
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 w=modelMatrix*vec4(transformed,1.0);vx=w.x;vy=(modelMatrix*vec4(position,1.0)).y;gl_Position=projectionMatrix*viewMatrix*w;float s=max(omb,0.0)*lv.x+max(-omb,0.0)*lv.y;if(s>0.0){vec4 q=viewMatrix*w;q.xyz+=normalize(q.xyz)*s;gl_Position=projectionMatrix*q;}}`;   /* vy: height at rest, so the nape clip follows the body when it bends */
  const idFS=`uniform float id;uniform float sd;uniform float clipY;uniform float cl;varying float vx;varying float vy;void main(){if(cl>0.5&&vy>clipY)discard;gl_FragColor=vec4(id/255.0,sd>0.5?(vx>0.0?1.0:0.5):0.5,0.0,1.0);}`;
  /* 1.38 (pendência c, emendas atrás do ombro no agachamento): the inside of a mesh (back faces, seen where the skin folds)
     gets the mesh's own id, not a separate one, and no line is drawn round islands of an id only a few pixels wide (fewer than
     4 of 12 samples 3 px away share it) — the ragged dashes where two muscles cross each other go, the real seams stay */
  /* inflated muscles overlap a little; the outer layer always wins the depth test */
  const LAYER={trapezio_superior:-3,trapezio_medio:-3,trapezio_inferior:-3,ombro_frontal:-3,ombro_lateral:-3,ombro_posterior:-3,peito_superior:-3,peito_medial:-3,peito_inferior:-3,
    dorsal_superior:-2,dorsal_inferior:-2,gluteo_maximo:-3,obliquos:-1,abdomen_supra:-2,abdomen_infra:-2,biceps_longa:-2,biceps_curta:-2,triceps_longa:-2,triceps_lateral:-2,
    antebraco_braquiorradial:-2,quad_reto_femoral:-2,isquio_biceps_femoral:-2,panturrilha_gastro:-2,abdutores:-1,
    infraespinhal:1,redondo_maior:1,serratil:1,gluteo_medio:1,braquial:1,adutores:1,panturrilha_soleo:1,triceps_medial:1,osso:3,fundo:3,tend:2};
  const lay=(m,k)=>{const l=LAYER[k]||0;if(l){m.polygonOffset=true;m.polygonOffsetFactor=l;m.polygonOffsetUnits=l*4}};
  const sepMat=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
    uniforms:{t:{value:idT.texture},px:{value:new THREE.Vector2()},col:{value:new THREE.Color()},a:{value:0.9}},
    vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
    fragmentShader:`uniform sampler2D t;uniform vec2 px;uniform vec3 col;uniform float a;varying vec2 u;
      float df(vec2 c,vec2 o){return step(0.001,distance(c,texture2D(t,u+o).rg))*step(0.001,distance(c,texture2D(t,u+2.0*o).rg));}
      void main(){vec2 c=texture2D(t,u).rg;
        float L=df(c,vec2(-px.x,0.0)),R=df(c,vec2(px.x,0.0)),D=df(c,vec2(0.0,-px.y)),U=df(c,vec2(0.0,px.y));
        float e=max(max(L,R),max(U,D))*(1.0-L*R)*(1.0-U*D);float s=0.0;for(int i=0;i<12;i++){float a=float(i)*0.5236;s+=step(distance(c,texture2D(t,u+3.0*px*vec2(cos(a),sin(a))).rg),0.001);}e*=step(3.5,s);
        gl_FragColor=vec4(col,a*e);}`});
  const sepScene=new THREE.Scene(),sepCam=new THREE.Camera();sepScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),sepMat));
  function draw(){layers();
    const sz=renderer.getDrawingBufferSize(new THREE.Vector2());if(!sz.x||!sz.y)return;
    if(idT.width!==sz.x||idT.height!==sz.y){idT.setSize(sz.x,sz.y);const o=Math.max(1,Math.round(renderer.getPixelRatio()*0.75));sepMat.uniforms.px.value.set(o/sz.x,o/sz.y)}
    const dd=camera.position.distanceTo(controls.target);nearU.value=Math.min(1,Math.max(0,(2.5-dd)/1.1));
    sepMat.uniforms.col.value.copy(C.sep);sepMat.uniforms.a.value=C.sepA*Math.min(1,Math.max(0.3,1.5/dd));
    renderer.autoClear=true;renderer.render(scene,camera);if(!meshes.length)return;
    for(const o of meshes)o.userData.mat=o.material,o.material=o.userData.idm;for(const o of eqMeshes)o.userData.mat=o.material,o.material=o.userData.idm;for(const o of ghosts){o.userData.vis=o.visible;o.visible=false}
    const bv=bonesVis;if(bv){if(XR==="esq")for(const o of boneMs){o.userData.mat=o.material;o.material=o.userData.idm}else boneShow(false)}
    renderer.setRenderTarget(idT);renderer.setClearColor(0x000000,1);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.setClearColor(0x000000,0);
    for(const o of meshes)o.material=o.userData.mat;for(const o of eqMeshes)o.material=o.userData.mat;for(const o of ghosts)o.visible=o.userData.vis!==false;
    if(bv){if(XR==="esq")for(const o of boneMs)o.material=o.userData.mat;else boneShow(true)}
    if(xrOn()&&XR==="raiox")sepMat.uniforms.a.value*=0.3;
    renderer.autoClear=false;renderer.render(sepScene,sepCam);
    if(jScene.visible){const s=camera.position.distanceTo(controls.target)*0.0085+0.004;for(const g of jMarks){g.quaternion.copy(camera.quaternion);g.scale.setScalar(s)}renderer.render(jScene,camera)}
    renderer.autoClear=true}

  /* hand-drawn fibre strokes along each muscle (uv.x across the fibres, uv.y along them), fading out when far away;
     the inside of a muscle seen through a gap is painted a flat deep colour so the body reads as solid */
  const baseU={value:new THREE.Color()},nearU={value:1},rimColU={value:new THREE.Color()},rimIntU={value:0};
  const rimGL="\n if(gl_FrontFacing)totalEmissiveRadiance+=rimCol*rimInt*pow(1.0-clamp(abs(dot(geometryNormal,geometryViewDir)),0.0,1.0),4.0);";
  /* 1.76 (owner's print: ragged bits of the front deltoid and chest over the back, arms overhead): the linear skin squashes
     the shoulder and the front and back muscles cross each other. Near the shoulder ("omb": + right, − left) and with the arm
     raised, the ones that belong to the side the camera does not see are pushed back along the view ray, so nothing moves on
     screen, only who is in front changes (LVD m at most; the amount follows the camera and the arm smoothly). */
  const LVD=0.03,FRENTE=/^(ombro_frontal|peito_)/,TRAS=/^(trapezio|ombro_posterior|infraespinhal|redondo)/,lvN=new THREE.Vector3(),lvC=new THREE.Vector3(),lvM=new THREE.Matrix4();
  function layers(){const sk=meshes[0]&&meshes[0].skeleton;if(!rig||!sk)return;const L=rig.R.pele,mx=i=>lvM.multiplyMatrices(sk.bones[i].matrixWorld,sk.boneInverses[i]),it=L.indexOf("T4");if(it<0)return;
    lvN.set(0,0,1).transformDirection(mx(it));const c=lvC.copy(camera.position).sub(controls.target).normalize().dot(lvN)/0.5,f=Math.max(0,Math.min(1,c)),b=Math.max(0,Math.min(1,-c)),up=lvN.set(0,1,0).transformDirection(lvM).clone();
    const arm=["d","e"].map(sd=>{const i=L.indexOf("ombro_"+sd);if(i<0)return 0;const ax=rig.C0["cotovelo_"+sd].clone().sub(rig.C0["ombro_"+sd]).normalize(),t=(ax.transformDirection(mx(i)).dot(up)+0.35)/0.7;return THREE.MathUtils.smoothstep(t,0,1)});
    for(const o of meshes){const k=o.userData.k,m=FRENTE.test(k)?b:TRAS.test(k)?f:0;o.userData.lv.value.set(m*LVD*arm[0],m*LVD*arm[1])}}
  function shade(o,fib){const g=o.geometry;if(fib)g.setAttribute("fib",g.attributes.uv);const fu={value:new THREE.Color()};o.userData.fu=fu;
    o.material.onBeforeCompile=sh=>{sh.uniforms.lv=o.userData.lv;
      sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nattribute float omb;uniform vec2 lv;").replace("#include <project_vertex>","#include <project_vertex>\nmvPosition.xyz+=normalize(mvPosition.xyz)*(max(omb,0.0)*lv.x+max(-omb,0.0)*lv.y);gl_Position=projectionMatrix*mvPosition;");
      sh.uniforms.fibCol=fu;sh.uniforms.baseCol=baseU;sh.uniforms.fibNear=nearU;sh.uniforms.rimCol=rimColU;sh.uniforms.rimInt=rimIntU;
      /* 0.76: the nape clip (trapezius top, deep neck tissue) is cut at the height they have at rest, so it rides along
         when the body bends instead of slicing through a raised shoulder */
      if(o.userData.clip){sh.uniforms.clipY=CLIPU;
        sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nvarying float vRestY;").replace("#include <begin_vertex>","#include <begin_vertex>\nvRestY=(modelMatrix*vec4(position,1.0)).y;");
        sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nvarying float vRestY;uniform float clipY;").replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\n if(vRestY>clipY)discard;")}
      if(!fib){sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nuniform vec3 baseCol;uniform vec3 rimCol;uniform float rimInt;").replace("#include <color_fragment>","#include <color_fragment>\n if(!gl_FrontFacing)diffuseColor.rgb=baseCol;").replace("#include <lights_fragment_end>","#include <lights_fragment_end>"+rimGL);return}
      sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nattribute vec2 fib;varying vec2 vFib;").replace("#include <begin_vertex>","#include <begin_vertex>\nvFib=fib;");
      sh.fragmentShader=sh.fragmentShader.replace("#include <common>",`#include <common>
        varying vec2 vFib;uniform vec3 fibCol;uniform vec3 baseCol;uniform float fibNear;uniform vec3 rimCol;uniform float rimInt;
        float h1(float n){return fract(sin(n*127.1)*43758.5453);}
        float fibre(vec2 f){float s=f.x/0.0058,v=f.y/0.0058;
          s+=0.22*sin(v*0.55+floor(s)*1.7)+0.07*sin(v*1.9+floor(s)*3.3);
          float id=floor(s),d=abs(fract(s)-0.5),fw=fwidth(s);
          float w=0.05+0.04*h1(id+3.1);float line=1.0-smoothstep(w,w+clamp(fw,0.02,0.06),d);
          float dash=smoothstep(-0.35,0.15,sin(v*(0.22+0.2*h1(id))+h1(id+7.0)*6.283));
          float st=0.45+0.55*h1(id+11.0);
          return line*dash*st*(1.0-smoothstep(0.045,0.12,fw));}`)
        .replace("#include <color_fragment>","#include <color_fragment>\n if(gl_FrontFacing)diffuseColor.rgb*=1.0-0.28*fibNear*fibre(vFib); else diffuseColor.rgb=baseCol;")
        .replace("#include <lights_fragment_end>","#include <lights_fragment_end>"+rimGL);
    };o.material.customProgramCacheKey=()=>(fib?"fib":"solid")+(o.userData.clip?"-clip":"")}   /* 0.76: the nape clip makes a different shader */

  /* tap vs drag; a double tap zooms on that spot */
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();let down=null,lastHit=null,lastTap={t:0,x:0,y:0};
  function pickJ(x,y){const r=canvas.getBoundingClientRect();ndc.set(((x-r.left)/r.width)*2-1,-((y-r.top)/r.height)*2+1);ray.setFromCamera(ndc,camera);
    for(const g of jMarks){g.updateMatrixWorld(true)}
    /* a finger is wide: a mark counts as tapped within ~1.6× its size */
    let best=null,bd=Infinity;for(const g of jMarks){const p=g.position.clone().project(camera),dx=(p.x-ndc.x)*r.width/2,dy=(p.y-ndc.y)*r.height/2,d=Math.hypot(dx,dy);
      const rad=Math.max(16,g.scale.x/ (camera.position.distanceTo(g.position)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*r.height/2*1.6);if(d<rad&&d<bd){bd=d;best=g.userData.j}}return best}
  function pick(x,y){const r=canvas.getBoundingClientRect();ndc.set(((x-r.left)/r.width)*2-1,-((y-r.top)/r.height)*2+1);ray.setFromCamera(ndc,camera);
    const hs=ray.intersectObjects(pickables.filter(o=>o.visible),false),h=hs[0];lastHit=h?h.point:null;if(!h||!h.face)return null;
    const front=x=>x.face&&x.face.normal.clone().transformDirection(x.object.matrixWorld).dot(ray.ray.direction)<0;  /* the inside of a muscle seen through a gap is not a tap on it */
    const NM=k=>/^(osso|fundo|base|deco|tend|pele|pele_n|cabeca)$/.test(k);
    if(!front(h))return null;if(!NM(h.object.userData.k))return BASEK(h.object.userData.k);
    /* the filler layer sits just under the muscles: a tap on a seam still picks the muscle right behind it */
    const m=hs.find(x=>x.distance-h.distance<0.02&&!NM(x.object.userData.k)&&front(x));return m?BASEK(m.object.userData.k):h.object.userData.k}
  function focusAt(pt){if(!pt)return;const t0=performance.now(),ft=controls.target.clone(),fp=camera.position.clone(),dir=fp.clone().sub(ft).normalize();
    const nd=Math.max(controls.minDistance,Math.min(1.1,fp.distanceTo(ft)*0.5)),tp=pt.clone().add(dir.multiplyScalar(nd));
    (function step(){if(!alive)return;const k=Math.min(1,(performance.now()-t0)/420),e=1-Math.pow(1-k,3);controls.target.lerpVectors(ft,pt,e);camera.position.lerpVectors(fp,tp,e);need=true;if(k<1)requestAnimationFrame(step)})()}
  canvas.addEventListener("pointerdown",e=>{if(e.button===2){down=null;return}down={x:e.clientX,y:e.clientY,t:performance.now()}});   // right button = the menu
  /* a tap opens the list right where the finger is: without this the browser's late "click" would land on the list
     and open the exercise under the finger */
  canvas.addEventListener("touchend",e=>{if(e.cancelable)e.preventDefault()},{passive:false});
  canvas.addEventListener("pointerup",e=>{if(!down)return;const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y),dt=performance.now()-down.t;down=null;
    if(moved>7||dt>500)return;
    if(api.covered()){api.tap(null);return}
    if(state.__art){const j=pickJ(e.clientX,e.clientY);if(j){api.joint(j);return}}
    const k=state.__art?null:pick(e.clientX,e.clientY),now=performance.now();
    if(now-lastTap.t<330&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<30){lastTap.t=0;focusAt(lastHit);return}
    lastTap={t:now,x:e.clientX,y:e.clientY};api.tap(k&&!/^(osso|fundo|base|deco|tend|pele|pele_n|cabeca)$/.test(k)?k:null)});
  const tip=document.createElement("div");tip.className="v3tip";tip.hidden=true;box.appendChild(tip);
  canvas.addEventListener("pointermove",e=>{if(e.pointerType!=="mouse"||e.buttons)return;
    if(state.__art){const j=pickJ(e.clientX,e.clientY);if(j!==hovJ){hovJ=j;paint();canvas.style.cursor=j?"pointer":"grab"}tip.hidden=!j;if(j){const r=box.getBoundingClientRect();tip.textContent=api.jname(j);tip.style.left=(e.clientX-r.left)+"px";tip.style.top=(e.clientY-r.top)+"px"}return}
    const k=pick(e.clientX,e.clientY),nm=k&&api.name(k);const nk=nm?k:null;
    if(nk!==hov){hov=nk;paint();canvas.style.cursor=nk?"pointer":"grab"}
    if(nm){const r=box.getBoundingClientRect();tip.hidden=false;tip.textContent=nm;tip.style.left=(e.clientX-r.left)+"px";tip.style.top=(e.clientY-r.top)+"px"}else tip.hidden=true});
  canvas.addEventListener("pointerleave",()=>{tip.hidden=true;if(hov){hov=null;paint()}});
  controls.addEventListener("change",()=>{need=true});

  const mo=new MutationObserver(()=>{readColors();paint()});mo.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","class","style"]});
  const mq=matchMedia("(prefers-color-scheme: dark)"),onMq=()=>{readColors();paint()};mq.addEventListener("change",onMq);

  const FILES={m:["./corpo-15.glb","./juntas-4.json"],f:["./corpo-f-13.glb","./juntas-f-5.json"]};let loadN=0;
  async function load(sx){sx=sx==="f"?"f":"m";if(sx===curSex)return;curSex=sx;const my=++loadN,live=()=>alive&&my===loadN;
    fetch(new URL(FILES[sx][1],import.meta.url)).then(r=>r.json()).then(j=>{if(live()){clearJoints();addJoints(j)}}).catch(()=>{});
    const rp=fetch(new URL(RIGF[sx],import.meta.url)).then(r=>r.ok?r.json():null).catch(()=>null);
    let base;try{base=await getScene(FILES[sx][0],api.progress)}catch(e){if(live())api.fail();return}
    if(!live())return;
    {const g={scene:base.clone(true)};
      /* swapping ♂/♀: the old body goes away only when the new one is ready */
      if(root){scene.remove(root);root.traverse(o=>{if(o.isMesh){[].concat(o.material).forEach(m=>m.dispose());o.userData.idm&&o.userData.idm.dispose()}})}   /* geometry is shared: kept */
      for(const k in parts)delete parts[k];pickables.length=0;meshes.length=0;ghosts.length=0;root=g.scene;
      let ms=[];g.scene.traverse(o=>{if(o.isMesh)ms.push(o)});
      /* 0.76: the joints come with the body, and the body is skinned to them */
      if(rigRoot){scene.remove(rigRoot);rigRoot=null}rig=null;dropBones();
      {const R=await rp;if(!live())return;if(R&&R.pele){rig=buildRig(R);rig.sex=sx;scene.add(rigRoot);ms=skinBody(ms)}}
      ms.forEach(o=>{const k=(o.name&&o.name!=="mesh"?o.name:(o.parent&&o.parent.name)||"deco").replace(/_\d+$/,"");
        o.material=new THREE.MeshStandardMaterial({color:0x999999,roughness:k==="osso"?0.75:k==="cabeca"?0.62:0.55,metalness:0,side:THREE.DoubleSide,vertexColors:!!o.geometry.attributes.color});   /* skull: baked shadow in the orbits, nose and teeth */
        o.userData.clip=CLIPK.has(k);
        o.userData.lv={value:new THREE.Vector2()};shade(o,!!o.geometry.attributes.uv&&k!=="osso"&&k!=="fundo");o.userData.k=k;parts[k]=o;pickables.push(o);
        o.userData.idm=new THREE.ShaderMaterial({uniforms:{lv:o.userData.lv,clipY:CLIPU,cl:{value:CLIPK.has(k)?1:0},id:{value:k.startsWith("mama_")?250:meshes.length+1},sd:{value:/^(osso|fundo|base|pele|pele_n|cabeca|tend|mama_.*)$/.test(k)?0:1}},vertexShader:idVS,fragmentShader:idFS,side:THREE.DoubleSide});
        if(k==="mama"){const gm=ghostMat(),pre=gm.clone();pre.uniforms=gm.uniforms;pre.colorWrite=false;pre.depthWrite=true;   /* 1.71: depth first, then colour: only the front layer shows (inner folds used to pile up as dark blots) */
          o.geometry.clearGroups();o.geometry.addGroup(0,Infinity,0);o.geometry.addGroup(0,Infinity,1);o.material=[pre,gm];o.userData.gm=gm;o.renderOrder=5;
          pickables.splice(pickables.indexOf(o),1);ghosts.push(o);return}
        lay(o.material,k);lay(o.userData.idm,k);meshes.push(o)});
      scene.add(g.scene);const b=new THREE.Box3().setFromObject(g.scene),H=b.max.y-b.min.y;CY=b.min.y+H*0.5;BB=b.clone().expandByScalar(0.05);BH=H;BW=b.max.x-b.min.x;
      /* a light cloud of points on the body: the camera is kept a little away from it, so zooming never goes inside */
      {const P=[];g.scene.updateMatrixWorld(true);const v=new THREE.Vector3();
        for(const o of ms){const a=o.geometry.attributes.position,st=Math.max(1,Math.floor(a.count/260));for(let i=0;i<a.count;i+=st){v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);P.push(v.x,v.y,v.z)}}
        CLOUD=new Float32Array(P)}
      applyHead();if(XR!=="off")loadBones();const first=!ready;ready=true;if(first){resize();view(curV,false)}else{lims();need=true}paint();if(MOT){const o=MOT;MOT=null;motionStart(o.key,{...o.opt,play:o.play,speed:o.speed})}readyRes&&readyRes();api.ready()}}
  /* an old model without the mannequin keeps its skull */
  /* with the mannequin, the tops of the upper trapezius and of the deep neck tissue would poke through the back of
     its head (thin ragged bits with outlines): they are clipped a little above the nape (0.58) */
  const CLIPK=new Set(["trapezio_superior","deco","fundo"]),CLIPU={value:99},CLIPP=new THREE.Plane(new THREE.Vector3(0,-1,0),99);
  /* 0.72 (owner: "parece uma gola"): the upper trapezius was cut flat at the nape and its rim stuck out ~2 cm around the
     mannequin's neck. With the mannequin, the vertices from just above the base of the neck up to the cut are drawn in
     toward the neck's own ellipse (measured on the head model), so the muscle tapers into the neck and the rim hides
     inside it. The geometry is cloned (the loaded one is shared); both versions are kept and swapped by applyHead. */
  function neckFit(){const o=parts.trapezio_superior,h=parts.cabeca;if(!o||!h||o.userData.nk)return;
    const m=o.matrixWorld,mh=h.matrixWorld;o.updateWorldMatrix(true,false);h.updateWorldMatrix(true,false);
    const hb=new THREE.Box3().setFromObject(h),y0=hb.min.y,y1=hb.max.y-0.172*(hb.max.y-hb.min.y)/0.328,v=new THREE.Vector3();
    const ha=h.geometry.attributes.position;let xn=1e9,xx=-1e9,zn=1e9,zx=-1e9;
    for(let i=0;i<ha.count;i++){v.fromBufferAttribute(ha,i).applyMatrix4(mh);if(v.y>y0+0.03&&v.y<y0+0.10){xn=Math.min(xn,v.x);xx=Math.max(xx,v.x);zn=Math.min(zn,v.z);zx=Math.max(zx,v.z)}}
    if(xx<xn)return;
    const cx=(xn+xx)/2,cz=(zn+zx)/2,rx=(xx-xn)/2*NK.fit,rz=(zx-zn)/2*NK.fit,a0=y0+NK.from,inv=m.clone().invert();
    const g=o.geometry.clone(),pa=g.attributes.position,buf=pa.isInterleavedBufferAttribute?pa.data:pa,orig=buf.array.slice();   /* the model's buffers are interleaved: positions, normals, … share one array */
    for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i).applyMatrix4(m);
      let t=(v.y-a0)/(y1-a0);t=Math.min(1,Math.max(0,t));t=t*t*(3-2*t);if(t<=0)continue;
      const dx=v.x-cx,dz=v.z-cz,n=Math.hypot(dx/rx,dz/rz),k=n>1?1/n:1,f=1+(k-1)*t;
      v.set(cx+dx*f,v.y,cz+dz*f).applyMatrix4(inv);pa.setXYZ(i,v.x,v.y,v.z)}
    if(g.attributes.normal)g.computeVertexNormals();
    o.geometry=g;o.userData.nk={buf,orig,fit:buf.array.slice()}}
  const NK={fit:0.92,from:0.045};
  function neckApply(on){const o=parts.trapezio_superior,n=o&&o.userData.nk;if(!n)return;
    n.buf.array.set(on?n.fit:n.orig);n.buf.needsUpdate=true;
    o.geometry.computeBoundingSphere();o.geometry.computeBoundingBox()}
  function applyHead(){const mq=HEAD!=="skull"&&!!parts.cabeca;if(mq)neckFit();neckApply(mq);if(parts.osso)parts.osso.visible=!mq;if(parts.pele_n)parts.pele_n.visible=!mq;if(parts.cabeca)parts.cabeca.visible=mq;applyXr();
    let y=99;if(mq){const b=new THREE.Box3().setFromObject(parts.cabeca);y=b.max.y-0.172*(b.max.y-b.min.y)/0.328}
    CLIPU.value=y;CLIPP.constant=y;need=true}
  HEADS.add(applyHead);
  /* ---- skeleton (owner 0.65): the real BodyParts3D bones, posed like the muscles (tools/corpo3d/build.py → ossos.glb):
     "esq" = bone (ivory, baked shadow), "cart" = costal cartilages and intervertebral discs (bluish). Downloaded only when
     Raio-X or Esqueleto is chosen. Raio-X: the muscles turn glassy (front faces only, no depth write) and the deep
     filler/skull/tendon nodes of the body hide (the skeleton replaces them). Esqueleto: only the bones, with an outline. */
  const SKF={m:"./ossos-4.glb",f:"./ossos-f-5.glb"},RIGF={m:"./rig-4.json",f:"./rig-f-4.json"};
  const xrOn=()=>XR!=="off"&&!!bones&&bonesSex===curSex&&bonesVis;
  /* 0.78: since 0.76 the bone meshes live on the joints (attachBones), not under "bones": they are shown/hidden one by one
     (the 0.76/0.77 bug — bones stayed visible through the muscles after leaving Esqueleto/Raio-X) */
  function boneShow(v){if(bones)bones.visible=v;for(const o of boneMs)o.visible=v}
  function dropBones(){if(!bones)return;for(const o of boneMs){o.parent&&o.parent.remove(o);o.material.dispose();o.userData.idm.dispose()}scene.remove(bones);bones=null;boneMs=[];bonesSex=null;bonesVis=false}
  const isCart=k=>k==="cart"||k.startsWith("c_");
  async function loadBones(){if(XR==="off"||!curSex)return;if(bones&&bonesSex===curSex){applyXr();return}
    const sx=curSex,my=++boneN;let base;api.xrProg&&api.xrProg(0);
    try{base=await getScene(SKF[sx],x=>api.xrProg&&api.xrProg(x))}catch(e){api.xrProg&&api.xrProg(null);if(alive&&my===boneN)api.xrFail&&api.xrFail();return}
    api.xrProg&&api.xrProg(null);if(!alive||my!==boneN||sx!==curSex)return;
    dropBones();
    bones=base.clone(true);bonesSex=sx;
    bones.traverse(o=>{if(!o.isMesh)return;const k=o.name&&o.name!=="mesh"?o.name:(o.parent&&o.parent.name)||"esq";o.userData.k=k;
      o.material=new THREE.MeshStandardMaterial({color:isCart(k)?C.cart:C.osso,roughness:isCart(k)?0.42:0.68,metalness:0,vertexColors:!!o.geometry.attributes.color});
      o.userData.idm=new THREE.ShaderMaterial({uniforms:{clipY:CLIPU,cl:{value:0},id:{value:isCart(k)?240:241},sd:{value:0}},vertexShader:idVS,fragmentShader:idFS,side:THREE.DoubleSide})});
    boneMs=[];bones.traverse(o=>{if(o.isMesh)boneMs.push(o)});scene.add(bones);if(rig&&rig.sex===sx)attachBones(bones);applyXr()}
  /* ---- joints of the skeleton (0.68, stage 1 of the animations; tools/corpo3d/rig.py → 3d/rig-N.json): one group per
     joint at its centre of rotation, nested like the body (pelvis → spine → head; shoulder girdle → arm → hand → fingers;
     hip → knee → ankle → foot → toes); each bone piece ("o_<joint>", "c_<joint>") hangs from the joint that moves it.
     pose({joint:{movement:degrees}}) takes anatomical angles (0 = anatomical position) and turns each joint by
     (angle − the angle the A-pose already has), kept inside the joint's range; order: rotation about the bone, then
     the side-to-side movement, then flexion. "coluna" / "lombar" / "toracica" / "cervical" spread a movement over the
     levels in proportion to each level's range. Couplings: scapulohumeral rhythm, patella, knee screw-home. */
  let rig=null,rigRoot=null;
  function buildRig(R){const J=R.articulacoes,G={},C0={};rigRoot=new THREE.Group();rigRoot.name="rig";
    const mk=id=>{if(G[id])return G[id];const j=J[id];const g=new THREE.Group();g.name="j_"+id;C0[id]=new THREE.Vector3().fromArray(j.centro);
      const par=j.pai&&J[j.pai]?mk(j.pai):rigRoot;g.position.copy(C0[id]);if(j.pai&&J[j.pai])g.position.sub(C0[j.pai]);par.add(g);G[id]=g;return g};
    Object.keys(J).forEach(mk);rigRoot.updateMatrixWorld(true);
    const P0={},M1={};for(const id in G)P0[id]=G[id].position.clone();
    for(const [id,j] of Object.entries(J)){
      j._ord=[...j.mov].sort((a,b)=>(a.id==="rot"||a.id==="pron"?0:a.id==="flex"||a.id==="elev"?2:1)-(b.id==="rot"||b.id==="pron"?0:b.id==="flex"||b.id==="elev"?2:1));
      j._m=Object.create(null);const dq=new THREE.Quaternion(),tq=new THREE.Quaternion();
      for(const d of j.mov){d._ax=new THREE.Vector3().fromArray(d.eixo).normalize();j._m[d.id]=d;
        const v0=Math.min(d.max,Math.max(d.min,d.repouso)),dl=THREE.MathUtils.degToRad(v0-d.repouso);if(dl)dq.premultiply(tq.setFromAxisAngle(d._ax,dl))}
      j._defQ=dq}
    for(const [k,re] of Object.entries(SPINE))M1[k]=Object.keys(J).filter(id=>re.test(id));
    const CP=R.acoplamentos||[];
    for(const c of CP){const [sid,smv]=c.de.split(".");c._s=[sid,smv,J[sid]&&J[sid]._m[smv]];
      c._p=c.para.map(([tg,k])=>{const [tid,tmv]=tg.split("."),td=J[tid]&&J[tid]._m[tmv];return td?[tid,tmv,td,k,td._ax]:null}).filter(Boolean)}
    const MK={pescoco:["C4"],toracica:["T6"],lombar:["L3"]};for(const k of ["ombro","cotovelo","punho","quadril","joelho","tornozelo"])MK[k]=[k+"_d",k+"_e"];
    return {J,G,C0,P0,R,CP,ang:{},SL:M1,JL:Object.entries(J),MK}}
  /* bone pieces ("o_<joint>", "c_<joint>") hang from the joint that moves them, keeping their place */
  function attachBones(root){const ms=[];root.traverse(o=>{if(o.isMesh&&o.userData.k)ms.push(o)});root.updateMatrixWorld(true);rigRoot.updateMatrixWorld(true);
    for(const o of ms){const seg=o.userData.k.replace(/^[oc]_/,"");const g=rig.G[seg]||rig.G.pelve;
      const w=o.matrixWorld.clone();o.parent.remove(o);g.add(o);
      /* placed against the joint at rest (the body may be posed right now) */
      const id=Object.keys(rig.G).find(k=>rig.G[k]===g),c=rig.C0[id];o.matrix.copy(new THREE.Matrix4().makeTranslation(-c.x,-c.y,-c.z).multiply(w));o.matrix.decompose(o.position,o.quaternion,o.scale)}}
  /* 0.76 (stage 2): each body mesh becomes a SkinnedMesh on the joints, with the weights baked by build.py ("_skinidx",
     "_skinw"); the loaded geometry is shared, the skin attributes are added to it once */
  function skinBody(ms){const sk=dqSkeleton(new THREE.Skeleton(rig.R.pele.map(id=>rig.G[id])));rigRoot.updateMatrixWorld(true);
    return ms.map(o=>{const g=o.geometry,si=g.attributes._skinidx,sw=g.attributes._skinw;if(!si||!sw)return o;
      if(!g.attributes.skinIndex){const n=si.count,I=new Uint16Array(n*4),W=new Float32Array(n*4);
        for(let i=0;i<n;i++){I[i*4]=si.getX(i);I[i*4+1]=si.getY(i);I[i*4+2]=si.getZ(i);I[i*4+3]=si.getW(i);
          const a=sw.getX(i),b=sw.getY(i),c=sw.getZ(i),d=sw.getW(i),t=(a+b+c+d)||1;W[i*4]=a/t;W[i*4+1]=b/t;W[i*4+2]=c/t;W[i*4+3]=d/t}
        for(const sd of ["d","e"])shoulderSpread(g,o,I,W,sd);
        {const O=new Float32Array(n),v=new THREE.Vector3();o.updateWorldMatrix(true,false);for(let i=0;i<n;i++)for(const [sd,s] of [["d",1],["e",-1]]){const G=rig.C0["ombro_"+sd];if(!G)continue;v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld);const t=1-THREE.MathUtils.smoothstep(v.distanceTo(G),0.11,0.18);if(t>0)O[i]=s*t}
          g.setAttribute("omb",new THREE.Float32BufferAttribute(O,1))}
        for(const sd of ["d","e"]){hingeSpread(g,o,I,W,"quadril_"+sd,["joelho_"+sd],"joelho_"+sd,"tornozelo_"+sd,0.055);hingeSpread(g,o,I,W,"ombro_"+sd,["cotovelo_"+sd,"antebraco_"+sd],"cotovelo_"+sd,"punho_"+sd,0.045)}
        twistSpread(g,o,I,W);
        g.setAttribute("skinDq",new THREE.Float32BufferAttribute(dqShare(I,W),1));
        g.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(I,4));g.setAttribute("skinWeight",new THREE.Float32BufferAttribute(W,4))}
      const s=new THREE.SkinnedMesh(g,o.material);s.name=o.name;s.userData=o.userData;s.position.copy(o.position);s.quaternion.copy(o.quaternion);s.scale.copy(o.scale);
      s.frustumCulled=false;const par=o.parent;par.add(s);par.remove(o);s.updateMatrixWorld(true);s.bind(sk,s.matrixWorld);return s})}
  /* 0.80: the forearm's turn (pronation, joint "antebraco") is spread along its length, as in a real arm (the radius
     rolls over the ulna and the skin twists little by little): the share of "cotovelo" + "antebraco" in a vertex goes from
     all-elbow at the elbow to all-forearm at the wrist (before, the side near the radius turned and the side near the ulna
     did not, which tore and thinned the forearm) */
  /* 0.80: knee and elbow — the share between the bone above (thigh / upper arm) and the one below (shin / forearm) follows
     the line of the lower bone: all "above" a few cm before the joint, all "below" a few cm after (w), smooth in between.
     The weights by distance to the bones mixed over a wide band and the shin/forearm folded and thinned when bent. */
  /* 0.83: how much of each vertex is skinned by dual quaternions: the share of the limb joints that bend or twist
     (elbow, forearm, wrist, fingers, knee, ankle, toes), doubled — so the elbow and knee bands are fully DQ and the
     shoulder/hip/trunk blends are linear */
  const DQJ=/^(cotovelo|antebraco|punho|mcf|ifp|ifd|cmc1|mcf1|if1|joelho|patela|tornozelo|subtalar|mtf|ifh|ifpp|ifdp)/;
  function dqShare(I,W){const L=rig.R.pele,isD=L.map(k=>DQJ.test(k)),isE=L.map(k=>/^cotovelo/.test(k)),n=I.length/4,out=new Float32Array(n);
    for(let i=0;i<n;i++){let d=0,e=0;for(let k=0;k<4;k++){if(isD[I[i*4+k]])d+=W[i*4+k];if(isE[I[i*4+k]])e+=W[i*4+k]}out[i]=Math.min(1,d*2)*(1-0.5*e)}return out}
  /* 0.83: the shoulder. Within SH.R of the shoulder joint the share that follows the arm depends on the direction from
     the joint (along the arm's line at rest = arm, toward the trunk = trunk, smooth between), fading into the old weights
     toward SH.R; those vertices are skinned linearly (dqShare), so the armpit stretches like a web instead of folding */
  const SH={R:0.15,R0:0.07,a0:40,a1:105};
  function shoulderSpread(g,o,I,W,sd){const L=rig.R.pele,arm=["ombro_","cotovelo_","antebraco_"].map(k=>L.indexOf(k+sd)),io=arm[0];if(io<0)return;
    o.updateWorldMatrix(true,false);const G=rig.C0["ombro_"+sd],ax=rig.C0["cotovelo_"+sd].clone().sub(G).normalize(),pa=g.attributes.position,v=new THREE.Vector3();
    const c0=Math.cos(THREE.MathUtils.degToRad(SH.a0)),c1=Math.cos(THREE.MathUtils.degToRad(SH.a1)),ie=L.indexOf("esc_"+sd);
    for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld).sub(G);const r=v.length();if(r>SH.R||r<1e-4||(v.x+G.x)*G.x<0)continue;
      let a=0,ja=-1;for(let k=0;k<4;k++){const b=I[i*4+k];if(arm.includes(b)){a+=W[i*4+k];if(b===io)ja=k}}
      let cone=(v.dot(ax)/r-c1)/(c0-c1);cone=Math.min(1,Math.max(0,cone));cone=cone*cone*(3-2*cone);
      let lam=(SH.R-r)/(SH.R-SH.R0);lam=Math.min(1,Math.max(0,lam));lam=lam*lam*(3-2*lam);
      const a2=a+lam*(cone-a);if(Math.abs(a2-a)<1e-3)continue;
      const fa=a>1e-6?a2/a:0,ft=(1-a)>1e-6?(1-a2)/(1-a):0;
      for(let k=0;k<4;k++){const b=I[i*4+k];W[i*4+k]*=arm.includes(b)?fa:ft}
      if(a<=1e-6){if(ja<0){let m=-1,mw=9;for(let k=0;k<4;k++)if(W[i*4+k]<mw){mw=W[i*4+k];m=k}ja=m;I[i*4+ja]=io;W[i*4+ja]=0}W[i*4+ja]+=a2}
      if((1-a)<=1e-6&&ie>=0){let m=-1,mw=9;for(let k=0;k<4;k++)if(k!==ja&&W[i*4+k]<mw){mw=W[i*4+k];m=k}if(m>=0){I[i*4+m]=ie;W[i*4+m]=1-a2}}
      let s=0;for(let k=0;k<4;k++)s+=W[i*4+k];for(let k=0;k<4;k++)W[i*4+k]/=s||1}}
  function hingeSpread(g,o,I,W,par,kids,jid,eid,w){const L=rig.R.pele,ip=L.indexOf(par),ik=kids.map(k=>L.indexOf(k)),i0=ik[0];if(ip<0||i0<0)return;
    o.updateWorldMatrix(true,false);const J=rig.C0[jid],ax=rig.C0[eid].clone().sub(J).normalize(),pa=g.attributes.position,v=new THREE.Vector3();
    for(let i=0;i<pa.count;i++){let sp=0,sk=0,jp=-1,jk=-1;for(let k=0;k<4;k++){const b=I[i*4+k];if(b===ip){sp+=W[i*4+k];jp=k}else if(ik.includes(b)){sk+=W[i*4+k];if(b===i0)jk=k}}
      const tot=sp+sk;if(tot<0.02||(sp<0.002&&sk<0.002))continue;v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);
      let t=(v.sub(J).dot(ax)+w)/(2*w);t=Math.min(1,Math.max(0,t));t=t*t*(3-2*t);
      /* the kids keep their own split (elbow/forearm), scaled to the new total */
      const nk=tot*t,np=tot-nk,f=sk>1e-6?nk/sk:0;
      for(let k=0;k<4;k++){const b=I[i*4+k];if(ik.includes(b))W[i*4+k]*=f}
      if(sk<1e-6&&nk>0){if(jk<0){let m=-1,mw=9;for(let k=0;k<4;k++)if(k!==jp&&W[i*4+k]<mw){mw=W[i*4+k];m=k}jk=m;I[i*4+jk]=i0}W[i*4+jk]=nk}
      if(jp<0&&np>0){let m=-1,mw=9;for(let k=0;k<4;k++)if(k!==jk&&!ik.includes(I[i*4+k])&&W[i*4+k]<mw){mw=W[i*4+k];m=k}if(m>=0){jp=m;I[i*4+jp]=ip}}
      if(jp>=0)W[i*4+jp]=np;let s=0;for(let k=0;k<4;k++)s+=W[i*4+k];for(let k=0;k<4;k++)W[i*4+k]/=s||1}}
  function twistSpread(g,o,I,W){const L=rig.R.pele,ix=k=>L.indexOf(k),pa=g.attributes.position,v=new THREE.Vector3();o.updateWorldMatrix(true,false);
    for(const sd of ["d","e"]){const ce=ix("cotovelo_"+sd),an=ix("antebraco_"+sd);if(ce<0||an<0)continue;const E=rig.C0["cotovelo_"+sd],Wr=rig.C0["punho_"+sd],EW=Wr.clone().sub(E),l2=EW.lengthSq();
      for(let i=0;i<pa.count;i++){let sc=0,sa=0,jc=-1,ja=-1;for(let k=0;k<4;k++){const b=I[i*4+k];if(b===ce){sc+=W[i*4+k];jc=k}else if(b===an){sa+=W[i*4+k];ja=k}}
        const tot=sc+sa;if(tot<0.02)continue;v.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);let t=v.sub(E).dot(EW)/l2;t=Math.min(1,Math.max(0,(t-0.08)/0.84));t=t*t*(3-2*t);
        const wa=tot*t,wc=tot-wa;
        if(jc<0){let m=-1,mw=9;for(let k=0;k<4;k++)if(k!==ja&&W[i*4+k]<mw){mw=W[i*4+k];m=k}jc=m;I[i*4+jc]=ce;W[i*4+jc]=0}
        if(ja<0){let m=-1,mw=9;for(let k=0;k<4;k++)if(k!==jc&&W[i*4+k]<mw){mw=W[i*4+k];m=k}ja=m;I[i*4+ja]=an;W[i*4+ja]=0}
        W[i*4+jc]=wc;W[i*4+ja]=wa;let s=0;for(let k=0;k<4;k++)s+=W[i*4+k];for(let k=0;k<4;k++)W[i*4+k]/=s||1}}}
  const wpos=g=>{g.updateWorldMatrix(true,false);return new THREE.Vector3().setFromMatrixPosition(g.matrixWorld)};
  const wq=g=>{g.updateWorldMatrix(true,false);return g.getWorldQuaternion(new THREE.Quaternion())};
  function setWorldQ(g,q){const pq=wq(g.parent);g.quaternion.copy(pq.invert().multiply(q));g.updateWorldMatrix(false,true)}
  /* two-bone IK (hip–knee–ankle, shoulder–elbow–wrist): law of cosines for the middle joint (bent about its own
     anatomical axis), then the shortest turn of the first joint that puts the end on the target */
  const _ikA=new THREE.Vector3(),_ikB=new THREE.Vector3(),_ikE=new THREE.Vector3(),_ikQ=new THREE.Quaternion(),_ikTq=new THREE.Quaternion();
  const _rpQ=new THREE.Quaternion(),_rpT=new THREE.Quaternion(),_rpR=new THREE.Quaternion(),_rpV=new THREE.Vector3(),_rpEu=new THREE.Euler(0,0,0,"YXZ"),_rpM=new THREE.Vector3();
  const _D2R=THREE.MathUtils.degToRad;
  function ik2(A,B,E,T,midId,axWant){if(!A||!B||!E)return;
    const a=wpos(A),b=wpos(B),e=wpos(E),l1=a.distanceTo(b),l2=b.distanceTo(e);
    const d=Math.min(l1+l2-1e-4,Math.max(Math.abs(l1-l2)+1e-4,a.distanceTo(T)));
    const chain=[];let cur=E;while(cur&&cur!==B){chain.push(cur);cur=cur.parent}chain.reverse();
    const fastChain=cur===B;
    const inner=()=>{if(!fastChain){const b2=wpos(B),e2=wpos(E),a2=wpos(A);return a2.sub(b2).angleTo(e2.sub(b2))}
      _ikA.copy(a);_ikB.setFromMatrixPosition(B.matrixWorld);_ikE.setFromMatrixPosition(E.matrixWorld);
      return _ikA.sub(_ikB).angleTo(_ikE.sub(_ikB))};
    let want=Math.acos(Math.min(1,Math.max(-1,(l1*l1+l2*l2-d*d)/(2*l1*l2))));
    const fx=rig.J[midId]._m.flex,ax=new THREE.Vector3().fromArray(fx.eixo).normalize().applyQuaternion(wq(B.parent));
    /* 0.77: the bend is found by bisection on the joint's own flexion (0 … max): the inner angle only shrinks as it flexes,
       so it never bends backwards and it is exact even when the axis is not square to the limb */
    const axL=fx._ax,rep=fx.repouso;
    /* 0.80: the couplings of this flexion go along (knee → patella 70 %, "screw-home" twist), else the kneecap stayed behind
       when the IK bent the knee and made a beak in the squat */
    const CPs=rig.CP.filter(c=>c.de===midId+".flex"),f=(c,x)=>c.apos!=null?Math.max(0,x-c.apos):Math.max(0,c.ate-x);
    const cpInfo=CPs.map(c=>[c,c._p]);
    const ownMeta=rig.J[midId]._m;
    const setF=(deg,full)=>{const q=_ikQ.identity(),own=[];
      for(const [c,ps] of cpInfo)for(const [tid,tmv,td,k,tax] of ps){
        const val=Math.min(td.max,Math.max(td.min,td.repouso+k*(f(c,deg)-f(c,rep))));
        if(tid===midId)own.push(ownMeta[tmv]._ax,_D2R(val-td.repouso));else{rig.G[tid].quaternion.setFromAxisAngle(tax,_D2R(val-td.repouso));if(full)rig.G[tid].updateWorldMatrix(false,true);else rig.G[tid].updateMatrix()}}
      for(let i=0;i<own.length;i+=2)q.premultiply(_ikTq.setFromAxisAngle(own[i],own[i+1]));
      q.premultiply(_ikTq.setFromAxisAngle(axL,_D2R(deg-rep)));B.quaternion.copy(q);
      if(full)B.updateWorldMatrix(false,true);
      else{B.updateMatrix();if(B.parent)B.matrixWorld.multiplyMatrices(B.parent.matrixWorld,B.matrix);else B.matrixWorld.copy(B.matrix);
        if(fastChain)for(let i=0;i<chain.length;i++){const g=chain[i];g.updateMatrix();g.matrixWorld.multiplyMatrices(g.parent.matrixWorld,g.matrix)}}};
    /* T62: arm reaching for a hand target at the edge of its reach (top of the bench press, pull-up, dip…): the elbow used to stay
       locked while the target was out of reach and then snap to bent (3–6 cm in one frame) when it came back in. The reach now eases
       into its real maximum (the elbow at its own limit, not l1+l2) over the last 8 mm, so the elbow bends smoothly; the hand stays ≤ 3 mm short. Knees too: walking (a real stride never locks the knee), and standing / leg press over 3 mm (the straight leg of the lateral lunge snapped 4 cm) */
    const kn=/^joelho_/.test(midId);if(/^cotovelo_/.test(midId)||(kn&&MOT&&/^(andando|pe|legpress)$/.test(MOT.d.setup))){setF(Math.max(0,fx.min),false);const ph=inner(),R0=Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(ph)),K=kn&&MOT.d.setup!=="andando"?0.003:0.008,dr=a.distanceTo(T);
      if(dr>R0-K){const ds=R0-K*Math.exp(-(dr-(R0-K))/K);want=Math.acos(Math.min(1,Math.max(-1,(l1*l1+l2*l2-ds*ds)/(2*l1*l2))))}}
    let lo=Math.max(0,fx.min),hi=fx.max;for(let i=0;i<22;i++){const mid=(lo+hi)/2;setF(mid,false);if(inner()>want)lo=mid;else hi=mid}setF((lo+hi)/2,true);
    const e2=wpos(E),from=e2.sub(a).normalize(),to=T.clone().sub(a).normalize();
    setWorldQ(A,new THREE.Quaternion().setFromUnitVectors(from,to).multiply(wq(A)));
    /* pole: the shortest turn can twist the limb (knees crossing or bending backwards); spin it about hip/shoulder→target
       so the elbow hinge axis lies as the angles above left it; with the foot flat on the floor the knee follows the toes
       (hinge = its rest axis turned by the foot's giro), as coaches cue in the squat */
    const ax1=new THREE.Vector3().fromArray(fx.eixo).normalize().applyQuaternion(wq(B.parent)),pr=v=>v.sub(to.clone().multiplyScalar(v.dot(to)));
    const p0=pr((axWant||ax).clone()),p1=pr(ax1);
    if(p0.lengthSq()>1e-4&&p1.lengthSq()>1e-4){const ang=Math.atan2(to.dot(p1.clone().cross(p0)),p1.dot(p0));
      setWorldQ(A,new THREE.Quaternion().setFromAxisAngle(to,ang).multiply(wq(A)))}}
  const SPINE={lombar:/^L\d$/,toracica:/^T\d+$/,cervical:/^C[2-7]$/,coluna:/^([LT]\d+|C[2-7])$/};
  /* pegada_d / pegada_e (0–1): closes the fingers round a bar (1 = full grip) */
  const GRIP={mcf:70,ifp:85,ifd:50,cmc1:{abd:50,flex:-10,rot:30},mcf1:35,if1:40};/* 1.38: cmc1.rot = thumb opposition (new in rig-4), so the thumb wraps the bar instead of hanging under it (squat) */
  function grip(P){const Q={...P};for(const sd of ["d","e"]){const k=P["pegada_"+sd];delete Q["pegada_"+sd];if(!k)continue;
      for(const f of [2,3,4,5])for(const j of ["mcf","ifp","ifd"])Q[j+f+"_"+sd]={flex:GRIP[j]*k,...(Q[j+f+"_"+sd]||{})};
      Q["cmc1_"+sd]={abd:GRIP.cmc1.abd*k,flex:GRIP.cmc1.flex*k,rot:(GRIP.cmc1.rot||0)*k*(sd==="d"?-1:1),...(Q["cmc1_"+sd]||{})};/* T88: em rig-4/rig-f-4 o eixo rot de cmc1_d nao e espelho de cmc1_e */
      for(const j of ["mcf1","if1"])Q[j+"_"+sd]={flex:GRIP[j]*k,...(Q[j+"_"+sd]||{})}}return Q}
  function rigPose(P){if(!rig)return;const A={};P=P&&grip(P);
    for(const [id,v] of Object.entries(P||{})){if(SPINE[id]){const lv=rig.SL[id];
      for(const [mv,deg] of Object.entries(v)){
          let sw=0;const w=lv.map(k=>{const d=rig.J[k]._m[mv],x=d?(deg>=0?d.max:-d.min):0;sw+=x;return x});sw=sw||1;
          for(let i=0;i<lv.length;i++){const k=lv[i],ak=A[k]||(A[k]={});ak[mv]=(ak[mv]||0)+deg*w[i]/sw}}}
      else A[id]={...(A[id]||{}),...v}}
    const J=rig.J;
    const get=(id,mv)=>{const d=J[id]&&J[id]._m[mv];return d?(A[id]&&A[id][mv]!=null?A[id][mv]:d.repouso):0};
    for(const c of rig.CP){const [sid,smv,sd]=c._s;if(!sd)continue;
      const f=x=>c.apos!=null?Math.max(0,x-c.apos):Math.max(0,c.ate-x),dv=f(get(sid,smv))-f(sd.repouso);if(!dv)continue;
      for(const [tid,tmv,,k] of c._p){(A[tid]||(A[tid]={}))[tmv]=get(tid,tmv)+k*dv}}
    rig.ang=A;
    const q=_rpQ,t=_rpT;
    for(const [id,j] of rig.JL){const g=rig.G[id],ai=A[id];if(!ai){g.quaternion.copy(j._defQ);continue}
      const ord=j._ord;q.identity();
      for(let i=0;i<ord.length;i++){const d=ord[i],val0=ai[d.id]!=null?ai[d.id]:d.repouso,val=Math.min(d.max,Math.max(d.min,val0)),dl=_D2R(val-d.repouso);
        if(dl){t.setFromAxisAngle(d._ax,dl);q.premultiply(t)}}
      g.quaternion.copy(q)}
    /* the arm angles asked for are against the trunk (as in an exam): the shoulder blade and collarbone move with the
       scapulohumeral rhythm, and the glenohumeral takes only what is left, so the arm ends exactly where it was asked */
    for(const s of ["d","e"]){const gh=rig.G["ombro_"+s],tr=rig.G.T4,sc=rig.G["esc_"+s];if(!gh||!tr||!sc)continue;
      _rpR.identity();let p=sc,ok=false;while(p&&p!==tr){_rpR.premultiply(p.quaternion);p=p.parent;if(p===tr){ok=true;break}}
      if(!ok){tr.updateWorldMatrix(true,false);sc.updateWorldMatrix(true,false);tr.getWorldQuaternion(_rpT);sc.getWorldQuaternion(_rpR);_rpR.premultiply(_rpT.invert())}
      gh.quaternion.premultiply(_rpR.invert())}
    /* root (0.76): pelve:{pos:[x,y,z] metres added to its place, flex (tips forward, + ) / incl (to the left, +) / rot (turns
       left, +) in degrees} — moves and turns the whole body, e.g. lying on the bench (flex −90) */
    const G0=rig.G.pelve,pv=P&&P.pelve;G0.position.copy(rig.P0.pelve);G0.quaternion.identity();
    if(pv){if(pv.pos)G0.position.add(_rpV.fromArray(pv.pos));
      G0.quaternion.setFromEuler(_rpEu.set(_D2R(pv.flex||0),_D2R(pv.rot||0),-_D2R(pv.incl||0),"YXZ"))}
    /* IK (0.76): ik:{pe_d:[x,y,z], mao_e:[x,y,z]…} — the ankle / wrist goes to that point (world metres), the knee / elbow
       bends just enough and the hip / shoulder turns toward it, keeping the bend's direction from the angles above; the
       foot stays flat on the floor (its rest orientation; {alvo:[…],giro:20} turns the toes out 20°) unless {alvo:[…],plano:false} */
    if(P&&P.ik)for(const [k,t] of Object.entries(P.ik)){const m=/^(pe|mao)_([de])$/.exec(k);if(!m||!t)continue;const sd=m[2],leg=m[1]==="pe";
      const T=new THREE.Vector3().fromArray(Array.isArray(t)?t:t.alvo);
      const flat=leg&&!(t&&t.plano===false),qf=new THREE.Quaternion().setFromAxisAngle(Y,_D2R((t&&t.giro||0)*(sd==="d"?-1:1)));
      const qk=flat?new THREE.Quaternion().setFromAxisAngle(Y,_D2R(((t&&t.giro||0)-(t&&t.joelho||0))*(sd==="d"?-1:1)))
        :(leg&&t&&t.joelho?wq(rig.G.pelve).multiply(new THREE.Quaternion().setFromAxisAngle(Y,_D2R(-t.joelho*(sd==="d"?-1:1)))):null);
      const kw=qk?rig.J["joelho_"+sd]._m.flex._ax.clone().applyQuaternion(qk):null;
      ik2(rig.G[(leg?"quadril_":"ombro_")+sd],rig.G[(leg?"joelho_":"cotovelo_")+sd],rig.G[(leg?"tornozelo_":"punho_")+sd],T,(leg?"joelho_":"cotovelo_")+sd,kw);
      if(flat)setWorldQ(rig.G["tornozelo_"+sd],qf);else if(leg&&t.q)setWorldQ(rig.G["tornozelo_"+sd],t.q)}  /* 1.00: q = the foot's world turn */
    /* the Articulações marks follow their joint */
    for(const g of jMarks){const id=(rig.MK[g.userData.j]||[])[g.userData.i],G=id&&rig.G[id];if(!G)continue;G.updateWorldMatrix(true,false);G.getWorldPosition(g.position)}
    mamaSag();need=true}
  /* 1.02 (m): the ♀ breasts (rigid on the trunk) hung like cones with the chest facing the floor (push-up, plank). The part in
     front of the chest wall is pressed toward it, more the more the chest faces down (up to 30%) */
  function mamaSag(){const o=parts.mama;if(!o||!o.isSkinnedMesh||!o.userData.gm)return;const U=o.userData.gm.uniforms,sk=o.skeleton;
    if(!o.userData.sag){const g=o.geometry,pa=g.attributes.position,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,tot=new Map();let z0=9,y=0;const v=new THREE.Vector3();
      for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i).applyMatrix4(o.bindMatrix);if(v.z<z0)z0=v.z;y+=v.y;for(let k=0;k<4;k++){const b=si.getComponent(i,k);tot.set(b,(tot.get(b)||0)+sw.getComponent(i,k))}}
      const bi=[...tot].sort((a,b)=>b[1]-a[1])[0][0];o.userData.sag={bi,p:new THREE.Vector3(0,y/pa.count,z0+0.01)}}
    const S=o.userData.sag,M=new THREE.Matrix4().multiplyMatrices(sk.bones[S.bi].matrixWorld,sk.boneInverses[S.bi]),P=S.p.clone().applyMatrix4(M),N=new THREE.Vector3(0,0,1).transformDirection(M);
    U.sagK.value=0.3*THREE.MathUtils.smoothstep(-N.y,0.2,0.8);U.sagP.value.copy(P).applyMatrix4(o.bindMatrixInverse);U.sagN.value.copy(N).transformDirection(o.bindMatrixInverse)}
  /* for screenshots and checks: dots at the joint centres and short lines along each axis (flexion red, side-to-side
     green, rotation blue) */
  let rigDbg=null;
  function rigDebug(on){if(rigDbg){for(const g of rigDbg){g.parent&&g.parent.remove(g);g.traverse(o=>{o.geometry&&o.geometry.dispose();o.material&&o.material.dispose()})}rigDbg=null}
    if(!on||!rig)return need=true;rigDbg=[];const sg=new THREE.SphereGeometry(0.0055,10,8);
    for(const [id,j] of Object.entries(rig.J)){const g=new THREE.Group();rig.G[id].add(g);
      const dot=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({color:0xff7a00,depthTest:false,transparent:true}));dot.renderOrder=20;g.add(dot);
      for(const d of j.mov){const c=d.id==="flex"||d.id==="elev"?0xe8202a:d.id==="rot"||d.id==="pron"?0x2a6cf0:0x22a05a,L=/^(mcf|ifp|ifd|if1|mtf|ifpp|ifdp|ifh)/.test(id)?0.014:0.035;
        const v=new THREE.Vector3().fromArray(d.eixo).normalize().multiplyScalar(L);
        const ln=new THREE.Line(new THREE.BufferGeometry().setFromPoints([v.clone().negate(),v]),new THREE.LineBasicMaterial({color:c,depthTest:false,transparent:true}));ln.renderOrder=21;g.add(ln)}
      rigDbg.push(g)}
    need=true}
  function applyXr(){const on=XR!=="off"&&!!bones&&bonesSex===curSex;bonesVis=on;boneShow(on);
    for(const [k,o] of Object.entries(parts)){
      if(on&&(XR==="esq"||/^(fundo|tend|osso|pele_n)$/.test(k)))o.visible=false;
      else if(k==="osso"||k==="pele_n")o.visible=HEAD==="skull"||!parts.cabeca;
      else if(k==="cabeca")o.visible=HEAD!=="skull";
      else o.visible=true;
      const m=o.material;if(!m||!m.isMeshStandardMaterial)continue;const glass=on&&XR==="raiox";
      if(m.transparent!==glass){m.transparent=glass;m.depthWrite=!glass;m.side=glass?THREE.FrontSide:THREE.DoubleSide;if(!glass)m.opacity=1;m.needsUpdate=true}}
    paint()}
  let readyRes=null;const readyP=new Promise(r=>readyRes=r);
  load(api.sex?api.sex():"m");

  /* ---- 0.77 (owner "3,4"): gym equipment (etapa 3) and the exercise movement (etapa 4).
     Equipment = real sizes: Olympic bar (2,2 m, grip 28 mm, sleeves 50 mm), 45 cm plates (2 each side), flat bench with the
     pad top at 44 cm and uprights, squat stands. Drawn in the outline pass with their own ids (251–254) so the lines of the
     body stop at the bar. The movement: two poses (start u=0, other end u=1) mixed along a timeline (hold, go, hold, come
     back: down slow ~2 s, up ~1,2 s), feet planted by IK, the bar placed from the body each frame (on the back, over the
     midfoot, over the chest) and both hands put on it by IK (palm centre ~7,5 cm past the wrist along the forearm). */
  const EQID={bar:251,plate:252,pad:253,frame:254},eqMeshes=[];let MOT=null,PLATE=null;
  const eqMat=(c,m,r)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r});
  function eqMesh(geo,mat,idk,parent){const o=new THREE.Mesh(geo,mat);o.castShadow=false;
    o.userData.idm=new THREE.ShaderMaterial({uniforms:{clipY:CLIPU,cl:{value:0},id:{value:EQID[idk]},sd:{value:0}},vertexShader:idVS,fragmentShader:idFS,side:THREE.DoubleSide});
    parent.add(o);eqMeshes.push(o);return o}
  function plateGeo(){if(PLATE)return PLATE;const t=0.045,y0=-t/2,y1=t/2,rc=0.006,P=[[0.026,y0],[0.07,y0],[0.08,y0+rc],[0.198,y0+rc],[0.206,y0],[0.219,y0],[0.225,y0+0.007],[0.225,y1-0.007],[0.219,y1],[0.206,y1],[0.198,y1-rc],[0.08,y1-rc],[0.07,y1],[0.026,y1],[0.026,y0]];
    PLATE=new THREE.LatheGeometry(P.map(p=>new THREE.Vector2(p[0],p[1])),56);PLATE.rotateZ(Math.PI/2);PLATE.computeVertexNormals();return PLATE}
  /* 0.98: a short curl bar (1,2 m) with small plates, for the preacher curl */
  function curlBar(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x2a2d32,0,.72);
    const cyl=(r,len,x,mat,seg=24)=>{const geo=new THREE.CylinderGeometry(r,r,len,seg);geo.rotateZ(Math.PI/2);const o=eqMesh(geo,mat,"bar",g);o.position.x=x;return o};
    cyl(0.0135,0.9,0,st);for(const s of [-1,1]){cyl(0.03,0.02,s*0.46,st,24);cyl(0.024,0.17,s*0.55,st);const p=eqMesh(plateGeo(),ru,"plate",g);p.scale.set(1,0.5,0.5);p.position.x=s*0.5;cyl(0.03,0.02,s*0.535,st,24)}
    return g}
  function barbell(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),dk=eqMat(0x9ea3aa,.6,.42),ru=eqMat(0x2a2d32,0,.72);
    const cyl=(r,len,x,mat,seg=24)=>{const geo=new THREE.CylinderGeometry(r,r,len,seg);geo.rotateZ(Math.PI/2);const o=eqMesh(geo,mat,"bar",g);o.position.x=x;return o};
    cyl(0.014,0.42,0,st);for(const s of [-1,1]){cyl(0.0142,0.445,s*0.4325,dk);   /* knurled grip parts a little darker */
      cyl(0.037,0.03,s*0.67,st,28);cyl(0.025,0.415,s*0.8925,st);
      for(const x of [0.7125,0.7575]){const p=eqMesh(plateGeo(),ru,"plate",g);p.position.x=s*x}
      cyl(0.033,0.022,s*0.791,dk,24)}
    return g}
  function hexBar(gx=0.31){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),dk=eqMat(0x9ea3aa,.6,.42),ru=eqMat(0x2a2d32,0,.72);
    const cyl=(r,len,x,z,mat,ax="x",seg=20)=>{const geo=new THREE.CylinderGeometry(r,r,len,seg);if(ax==="x")geo.rotateZ(Math.PI/2);else if(ax==="z")geo.rotateX(Math.PI/2);const o=eqMesh(geo,mat,"bar",g);o.position.set(x,0,z);return o};
    for(const sz of [-1,1])cyl(0.014,0.28,0,sz*0.32,st,"x");
    for(const s of [-1,1]){cyl(0.015,0.3,s*gx,0,dk,"z");
      for(const sz of [-1,1])setCyl(eqMesh(new THREE.CylinderGeometry(0.014,0.014,1,12),st,"bar",g),new THREE.Vector3(s*gx,0,sz*0.15),new THREE.Vector3(s*0.14,0,sz*0.32));
      const sl=gx+0.34;cyl(0.014,0.32,s*(gx+0.16),0,st,"x");cyl(0.037,0.03,s*(sl-0.02),0,st,"x",24);cyl(0.025,0.34,s*(sl+0.16),0,st,"x",24);
      for(const x of [sl+0.04,sl+0.085]){const p=eqMesh(plateGeo(),ru,"plate",g);p.position.x=s*x}cyl(0.033,0.022,s*(sl+0.118),0,dk,"x",20)}
    return g}
  const ebox=(g,sx,sy,sz,x,y,z,mat,idk)=>{const o=eqMesh(new THREE.BoxGeometry(sx,sy,sz),mat,idk,g);o.position.set(x,y,z);return o};
  /* an upright with a flat foot and a J-hook facing +dir (z) at hookY */
  function upright(g,x,z,dir,hookY,fr,st){const H=hookY+0.16;ebox(g,0.055,H,0.055,x,H/2,z,fr,"frame");ebox(g,0.07,0.035,0.55,x,0.0175,z,fr,"frame");ebox(g,0.4,0.035,0.07,x,0.0175,z,fr,"frame");
    ebox(g,0.062,0.025,0.085,x,hookY-0.0125,z+dir*0.07,st,"frame");ebox(g,0.062,0.055,0.016,x,hookY+0.012,z+dir*0.112,st,"frame")}
  function flatBench(g,topY,z0,z1){const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),len=z1-z0,zc=(z0+z1)/2,w=0.13,h=0.03,r=0.018,bs=0.009;
    const sh=new THREE.Shape();sh.moveTo(-w+r,-h);sh.lineTo(w-r,-h);sh.quadraticCurveTo(w,-h,w,-h+r);sh.lineTo(w,h-r);sh.quadraticCurveTo(w,h,w-r,h);sh.lineTo(-w+r,h);sh.quadraticCurveTo(-w,h,-w,h-r);sh.lineTo(-w,-h+r);sh.quadraticCurveTo(-w,-h,-w+r,-h);
    const geo=new THREE.ExtrudeGeometry(sh,{depth:len-2*bs,bevelEnabled:true,bevelThickness:bs,bevelSize:bs,bevelSegments:3,curveSegments:5});geo.translate(0,0,-(len-2*bs)/2);
    const p=eqMesh(geo,pad,"pad",g);p.position.set(0,topY-h-bs,zc);const pb=topY-2*(h+bs);
    ebox(g,0.2,0.02,len*0.86,0,pb-0.01,zc,fr,"frame");
    for(const zz of [z0+0.16,z1-0.16]){ebox(g,0.06,pb-0.02,0.06,0,(pb-0.02)/2,zz,fr,"frame");ebox(g,0.46,0.04,0.06,0,0.02,zz,fr,"frame")}
    ebox(g,0.05,0.05,z1-z0-0.32,0,0.09,zc,fr,"frame")}
  function clearEq(){if(!MOT||!MOT.g)return;scene.remove(MOT.g);MOT.g.traverse(o=>{if(o.isMesh){o.geometry!==PLATE&&o.geometry.dispose();o.material.dispose();o.userData.idm&&o.userData.idm.dispose()}});eqMeshes.length=0;MOT.g=null;need=true}

  const lerpP=(a,b,u)=>{if(typeof a==="number")return a+((b==null?a:b)-a)*u;if(Array.isArray(a))return a.map((x,i)=>x+(b[i]-x)*u);const o={};for(const k in a)o[k]=lerpP(a[k],b?b[k]:a[k],u);return o};
  const sm=x=>x*x*(3-2*x);
  const V=a=>new THREE.Vector3().fromArray(a);
  const jp=id=>{const v=new THREE.Vector3();rig.G[id].getWorldPosition(v);return v};
  /* ---- 0.83 engine (owner: "comece a fazer … faça minuciosamente"): each movement says how the body is placed
     (setup: "pe" standing, "deitado" on a flat bench, "inclinado" reclined on an adjustable bench at `inc`°, "sentado"
     upright on it, "barra_fixa" hanging), where the feet go, what the hands hold (bar: a barbell — hands on it by the
     finger hook; db: two dumbbells; fk: the hands follow the angles and the equipment follows the hands) and where it
     travels (place(m,u) after a first pass with the angles). a/b = the angles at u=0 / u=1 (same keys); t = timeline
     [seconds, u to reach]; cam = [degrees around, target height, distance × framing, target z]. */
  const ARMS_SQ={ombro_d:{abd:72,flex:8,rot:-50},ombro_e:{abd:72,flex:8,rot:-50},cotovelo_d:{flex:110},cotovelo_e:{flex:110},antebraco_d:{pron:-40},antebraco_e:{pron:-40}};
  const both=(j,v)=>({[j+"_d"]:v,[j+"_e"]:v});
  const toes=fl=>Object.fromEntries([1,2,3,4,5].flatMap(i=>[["mtf"+i+"_d",{flex:fl}],["mtf"+i+"_e",{flex:fl}]]));/* 1.47: toes bent (kneeling: tips off the floor) */
  const SUP_LEGS={...both("quadril",{flex:20,abd:20}),...both("joelho",{flex:80})};
  const STAND=(o={})=>({pelve:{pos:[0,-0.012,0],flex:0},coluna:{flex:0},cervical:{flex:0},...both("quadril",{abd:6,rot:-6}),...o});
  /* 1.42: seated upright on a machine (setup "maquina"), legs bent in front; o = the arms */
  const SEATM=(o={})=>({pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...o});
  const SIDEARM=["cla","esc","ombro","cotovelo","antebraco","punho"],SIDELEG=["quadril","joelho","tornozelo","mtf1","mtf2","mtf3","mtf4","mtf5","ifh"];
  const REST_E_HANG={ombro_e:{flex:4,abd:10,rot:0},cotovelo_e:{flex:10},antebraco_e:{pron:0}};
  const REST_E_SEAT={ombro_e:{flex:36,abd:10,rot:15},cotovelo_e:{flex:60},antebraco_e:{pron:20}};
  function freezeSide(P,A,js,sd){for(const j of js){const k=j+"_"+sd;if(A[k])P[k]={...A[k]};else delete P[k]}}
  const SB=-40;/* 1.11: side bend toward the right (dumbbell) side; sign checked by the head x */
  const MOV={
    agach:{setup:"pe",feet:{wide:0.07,giro:20},hands:"bar",bar:"costas",gx:[0.34,0.31],eq:["stands"],
      vars:{"e.ct":{hands:"fk",bar:null,eq:[],pegada:0.3,fp:[{j:["quadril_d","quadril_e"],belt:true,off:[0,0.06,0.01],s:[0.19,0.022],chain:true,pv:[0,0.06,0.1],abs:true}],a:{...both("ombro",{flex:30,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:55,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})},deep:{...both("ombro",{flex:55,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})}},"e.sm":{eq:["smith"],feet:{wide:0.07,giro:20},a:{pelve:{pos:[0,-0.035,0],flex:4}},b:{pelve:{pos:[0,-0.40,-0.02],flex:34}},deep:{pelve:{pos:[0,-0.50,-0.02],flex:36}}},"e.ha":{hands:"fk",bar:null,eq:[],holds:"db",dbCen:"Y",a:{...both("ombro",{flex:40,abd:14,rot:32}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:40,abd:14,rot:32}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:0})},deep:{...both("ombro",{flex:40,abd:14,rot:32}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:0})}},"e.ze":{hands:"fk",bar:null,eq:[],holds:"bar",gx:[0.22,0.2],a:{...both("ombro",{flex:44,abd:12,rot:36}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-10})},b:{...both("ombro",{flex:44,abd:12,rot:36}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-10})},deep:{...both("ombro",{flex:44,abd:12,rot:36}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-10})}}},
      a:{pelve:{pos:[0,-0.035,-0.01],flex:4},coluna:{flex:-3},cervical:{flex:0},quadril_d:{abd:12,rot:-12},quadril_e:{abd:12,rot:-12},...ARMS_SQ},
      b:{pelve:{pos:[0,-0.40,-0.13],flex:38},coluna:{flex:-4},cervical:{flex:-10},quadril_d:{abd:18,rot:-15},quadril_e:{abd:18,rot:-15},...ARMS_SQ},
      deep:{pelve:{pos:[0,-0.50,-0.10],flex:40},coluna:{flex:-2},cervical:{flex:-10},quadril_d:{abd:22,rot:-18},quadril_e:{abd:22,rot:-18},...ARMS_SQ},
      t:[[0.7,0],[2.0,1],[0.35,1],[1.25,0]],cam:[60,0.86,1.22,0],errCam:[15,0.62,1.15,0,0.3],con:0,err:{joelho:26}},
    terra:{setup:"pe",feet:{giro:8},hands:"bar",bar:"pend",floor:true,legs:true,gx:[0.24,0.22],
      vars:{"e.hx":{holds:"hx",gd:"Z",gx:[0.31,0.29],a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}},"e.ha":{hands:"fk",bar:null,holds:"db",a:{...both("ombro",{flex:74,abd:18}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:4,abd:18}),...both("antebraco",{pron:0})}},"st.su":{feet:{wide:0.2,giro:35},gx:[0.18,0.16],cam:[28,0.62,1.25,0],a:{pelve:{pos:[0,-0.22,-0.16],flex:58},coluna:{flex:0},cervical:{flex:-18},...both("quadril",{abd:30,rot:-25}),...both("ombro",{flex:58,abd:0})},b:{pelve:{pos:[0,-0.055,0],flex:-2},coluna:{flex:-2},cervical:{flex:0},...both("quadril",{abd:22,rot:-22}),...both("ombro",{flex:4,abd:0})}},"st.su,e.ha":{hands:"fk",bar:null,holds:"db",a:{...both("ombro",{flex:58,abd:6}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:4,abd:6}),...both("antebraco",{pron:0})}}},
      a:{pelve:{pos:[0,-0.145,-0.25],flex:76},coluna:{flex:0},cervical:{flex:-24},...both("quadril",{abd:8,rot:-8}),...both("ombro",{flex:74,abd:4}),...both("cotovelo",{flex:0}),...both("antebraco",{pron:70})},
      b:{pelve:{pos:[0,-0.012,0],flex:-2},coluna:{flex:-2},cervical:{flex:0},...both("quadril",{abd:8,rot:-8}),...both("ombro",{flex:4,abd:4}),...both("cotovelo",{flex:0}),...both("antebraco",{pron:70})},
      ease:{"pelve.pos":u=>[u,Math.pow(u,0.75),Math.pow(u,2.4)],"pelve.flex":u=>Math.pow(u,1.8),"coluna.flex":u=>Math.pow(u,1.8),"ombro_d.flex":u=>Math.pow(u,1.6),"ombro_e.flex":u=>Math.pow(u,1.6)},
      t:[[0.8,0],[1.4,1],[0.6,1],[1.8,0]],cam:[60,0.62,1.15,0],con:1,err:{a:{coluna:{flex:36},cervical:{flex:-4}}}},
    supino:{setup:"deitado",hands:"bar",bar:"peito",gx:[0.37,0.33],eq:["banco","suportes"],
      vars:{"e.sm":{eq:["banco","smith"]},"e.ha":{hands:"db",db:"press",bar:null,gx:[0.07,0.065],eq:["banco"]},"e.ha,g.ne":{a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}},"e.ha,g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}},"w.fe":{gx:[0.2,0.18],a:{...both("ombro",{flex:85,abd:4,rot:0})},b:{...both("ombro",{flex:20,abd:22,rot:10}),...both("cotovelo",{flex:100})}},"w.ab":{gx:[0.45,0.41],a:{...both("ombro",{flex:80,abd:16,rot:0})},b:{...both("ombro",{flex:6,abd:68,rot:16}),...both("cotovelo",{flex:90})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:82,abd:10,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:8,abd:58,rot:16}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:60})},
      t:[[0.7,0],[2.0,1],[0.3,1],[1.15,0]],cam:[42,0.68,1.38,-0.3],con:0,err:{b:{...both("ombro",{flex:0,abd:88,rot:20})},low:-0.14}},
    /* 0.83: bent-over row with the bar — trunk ~45°, knees soft, bar from straight arms to the belly */
    remcurv:{setup:"pe",feet:{giro:8},hands:"bar",bar:"remo",legs:true,gx:[0.27,0.24],
      vars:{"e.sm":{eq:["smith"]},"e.ha":{hands:"fk",bar:null,holds:"db",a:{...both("ombro",{flex:66,abd:16}),...both("antebraco",{pron:20})},b:{...both("ombro",{flex:-24,abd:22,rot:8}),...both("antebraco",{pron:20})}},"e.ha,g.su":{a:{...both("ombro",{flex:66,abd:22}),...both("antebraco",{pron:-75})},b:{...both("ombro",{flex:-24,abd:26,rot:8}),...both("antebraco",{pron:-75})}},"e.ha,g.ne":{a:{...both("ombro",{flex:66,abd:20}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:-24,abd:28,rot:8}),...both("antebraco",{pron:0})}},"e.tb":{barra:"vpega",gd:"Z",gx:[0.045,0.042],eq:["tbar"],a:{...both("ombro",{flex:68,abd:6}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:-22,abd:20,rot:6}),...both("antebraco",{pron:0})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}},"w.fe":{gx:[0.18,0.16],a:{...both("ombro",{flex:66,abd:4})},b:{...both("ombro",{flex:-28,abd:16,rot:6}),...both("cotovelo",{flex:105})}},"w.ab":{gx:[0.38,0.34],a:{...both("ombro",{flex:64,abd:16})},b:{...both("ombro",{flex:-18,abd:44,rot:12}),...both("cotovelo",{flex:95})}}},
      a:{pelve:{pos:[0,-0.09,-0.17],flex:64},coluna:{flex:4},cervical:{flex:-24},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:66,abd:8}),...both("cotovelo",{flex:5}),...both("antebraco",{pron:70})},
      b:{pelve:{pos:[0,-0.09,-0.17],flex:64},coluna:{flex:2},cervical:{flex:-24},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:-25,abd:28,rot:10}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:70})},
      t:[[0.6,0],[1.0,1],[0.35,1],[1.7,0]],cam:[65,0.75,1.12,0],con:1,err:{b:{pelve:{pos:[0,-0.06,-0.12],flex:34},coluna:{flex:-4}}}},
    /* Romanian deadlift: from standing, hips go back with soft knees, the bar slides down the thighs to below the knees */
    stiff:{setup:"pe",feet:{giro:6},hands:"bar",bar:"pend",legs:true,gx:[0.24,0.22],
      vars:{"e.sm":{eq:["smith"]},"e.ha":{hands:"fk",bar:null,holds:"db",a:{...both("ombro",{flex:4,abd:18}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:72,abd:18}),...both("antebraco",{pron:0})}},"e.kb":{hands:"fk",bar:null,holds:"kb",kbs:true,a:{...both("ombro",{flex:4,abd:14}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:72,abd:14}),...both("antebraco",{pron:0})}},"l.un":{lSide:"leg",noFreeze:true,umPe:"d",a:{pelve:{pos:[-0.04,-0.012,0]},quadril_e:{flex:-12,abd:4,rot:0},joelho_e:{flex:42},tornozelo_e:{flex:-15}},b:{pelve:{pos:[-0.04,-0.06,-0.17]},quadril_e:{flex:-74,abd:4,rot:0},joelho_e:{flex:16},tornozelo_e:{flex:-10}}}},
      a:{...STAND(),...both("ombro",{flex:4,abd:4}),...both("cotovelo",{flex:0}),...both("antebraco",{pron:70})},
      b:{pelve:{pos:[0,-0.06,-0.17],flex:78},coluna:{flex:2},cervical:{flex:-20},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:72,abd:4}),...both("cotovelo",{flex:0}),...both("antebraco",{pron:70})},
      ease:{"pelve.pos":u=>[u,Math.pow(u,0.8),Math.pow(u,0.85)]},
      t:[[0.7,0],[2.2,1],[0.3,1],[1.3,0]],cam:[62,0.7,1.15,0],con:0,err:{b:{coluna:{flex:34},cervical:{flex:-30}}}},
    /* standing barbell press: from the front of the shoulders to straight arms overhead; the bar goes up in front of the face */
    desenv_ba:{setup:"pe",feet:{giro:6},hands:"bar",bar:"press",gx:[0.27,0.245],
      vars:{"e.sm":{eq:["smith"]},"g.su":{a:{...both("antebraco",{pron:-55})},b:{...both("antebraco",{pron:-55})}}},
      a:{...STAND(),cervical:{flex:-6},...both("ombro",{flex:55,abd:55,rot:-40}),...both("cotovelo",{flex:125}),...both("antebraco",{pron:40})},
      b:{...STAND(),cervical:{flex:4},...both("ombro",{flex:165,abd:18,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:40})},
      t:[[0.6,0],[1.1,1],[0.35,1],[1.8,0]],cam:[40,1.05,1.12,0],con:1,err:{b:{pelve:{pos:[0,-0.012,0.02],flex:-6},coluna:{flex:-16}}}},
    /* standing barbell curl: upper arms still at the sides, the bar follows the hands */
    rosca:{setup:"pe",feet:{giro:6},hands:"fk",holds:"bar",
      vars:{"e.bw":{barra:"curta"},"e.po":{barra:"cabo",eq:["polia_chao"],pd:0.65},"e.po,g.ne":{holds:"corda",barra:null,pegada:1,eq:["polia_chao"],pd:0.65,a:{...both("ombro",{flex:6,abd:10}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:16,abd:10}),...both("cotovelo",{flex:127}),...both("antebraco",{pron:0})}},"g.pr":{a:{...both("ombro",{flex:12,abd:8}),...both("antebraco",{pron:72})},b:{...both("ombro",{flex:18,abd:8}),...both("antebraco",{pron:72})}},"g.ne":{holds:"db",barra:null,a:{...both("ombro",{flex:2,abd:22}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:14,abd:20}),...both("cotovelo",{flex:127}),...both("antebraco",{pron:0})}},"w.fe":{a:{...both("ombro",{abd:2})},b:{...both("ombro",{abd:2})}},"w.ab":{a:{...both("ombro",{abd:18})},b:{...both("ombro",{abd:18})}},"g.ne,w.fe":{holds:"db",barra:null,a:{...both("ombro",{flex:10,abd:18,rot:12}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:18,abd:16,rot:12}),...both("cotovelo",{flex:126}),...both("antebraco",{pron:0})}},"g.ne,w.ab":{holds:"db",barra:null,a:{...both("ombro",{flex:4,abd:26,rot:-12}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:14,abd:26,rot:-12}),...both("cotovelo",{flex:124}),...both("antebraco",{pron:0})}},"l.un":{lSide:"arm",um:"d",barra:null,holds:"alcas",pegada:1,restE:REST_E_HANG},"g.ne,l.un":{holds:"alcas"},"l.un,p.cz":{holds:"alcas",barra:null,pegada:1,eq:["polia_lado"],lado:-1,ph:0.15,pd:null,a:{ombro_d:{flex:4,abd:14,rot:0}},b:{ombro_d:{flex:16,abd:2,rot:45}}}},
      a:{...STAND(),...both("ombro",{flex:4,abd:8}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:-72})},
      b:{...STAND(),...both("ombro",{flex:16,abd:8}),...both("cotovelo",{flex:138}),...both("antebraco",{pron:-72})},
      t:[[0.5,0],[1.0,1],[0.3,1],[2.0,0]],cam:[40,0.95,1.05,0],con:1,err:{b:{pelve:{pos:[0,-0.012,0],flex:-8},coluna:{flex:-14},...both("ombro",{flex:42,abd:8})}}},
    rosca_h:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      vars:{"g.pr":{a:{...both("antebraco",{pron:72})},b:{...both("antebraco",{pron:72})}},"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{...STAND(),...both("ombro",{flex:0,abd:20,rot:-8}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:-75})},
      b:{...STAND(),...both("ombro",{flex:12,abd:16,rot:-8}),...both("cotovelo",{flex:138}),...both("antebraco",{pron:-75})},
      t:[[0.5,0],[1.0,1],[0.3,1],[2.0,0]],cam:[40,0.95,1.05,0],con:1,err:{b:{pelve:{pos:[0,-0.012,0],flex:-8},coluna:{flex:-14},...both("ombro",{flex:40,abd:16,rot:-8})}}},
    martelo:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      vars:{"p.cz":{lSide:"arm",b:{...both("ombro",{flex:16,abd:2,rot:45})}},"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{...STAND(),...both("ombro",{flex:0,abd:20}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:0})},
      b:{...STAND(),...both("ombro",{flex:12,abd:16}),...both("cotovelo",{flex:127}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.3,1],[2.0,0]],cam:[45,0.95,1.05,0],con:1,err:{b:{pelve:{pos:[0,-0.012,0],flex:-8},coluna:{flex:-14},...both("ombro",{flex:40,abd:13})}}},
    /* lateral raise: the arms go out in the scapular plane (~25° forward), elbows slightly bent, hands at shoulder height */
    elevlat:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      vars:{"e.ma":{setup:"maquina",seat:0.5,holds:null,eq:["maq"],pegada:1,maq:{kind:"elevlat",pv:[0.07,0.04,0.1],stack:-0.7,back:0.85},cam:[30,1.0,1.6,0.1],a:SEATM({...both("ombro",{flex:10,abd:16,rot:0}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})}),b:SEATM({...both("ombro",{flex:10,abd:86,rot:0}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})}),err:{b:SEATM({...both("cla",{elev:24}),...both("ombro",{flex:10,abd:104,rot:0}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})})}},"e.ma,p.se":{setup:"maquina",seat:0.5,holds:null,eq:["maq"],pegada:1,maq:{kind:"elevlat",pv:[0.07,0.04,0.1],stack:-0.7,back:0.85},cam:[30,1.0,1.6,0.1],a:SEATM({...both("ombro",{flex:10,abd:16,rot:0}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})}),b:SEATM({...both("ombro",{flex:10,abd:86,rot:0}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})}),err:{b:SEATM({...both("cla",{elev:24}),...both("ombro",{flex:10,abd:104,rot:0}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})})}},"e.po":{holds:"alcas",eq:["polia_dupla"],px:1.25,py:0.15,pz:0.05,pegada:1},"e.po,l.un":{lSide:"arm",um:"d",eq:["polia_lado"],lado:1,ph:0.15,px:null,py:null,pz:null,holds:"alcas",pegada:1,restE:REST_E_HANG},"e.po,p.la":{eq:["poste","polia_lado"],lado:1,ph:0.15,px:null,py:null,pz:null},"e.po,l.un,p.la":{eq:["poste","polia_lado"],restE:null},"c.fl,e.po,l.un,p.la":{eq:["poste","polia_lado"],restE:null},"e.el":{holds:null,eq:["elastico"],el:"pe",pegada:1},"e.el,p.la":{eq:["poste","elastico"],el:"pe",px:null,py:null,pz:null},"e.el,l.un,p.la":{eq:["poste","elastico"],restE:null},"c.fl,e.el,l.un,p.la":{eq:["poste","elastico"],restE:null},"p.se":{setup:"inclinado",seat:0.47,eq:["assento"],cam:[20,0.88,1.3,0],a:{pelve:{pos:[0,0,0],flex:2},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:88,abd:16}),...both("joelho",{flex:88}),...both("ombro",{flex:4,abd:26,rot:0})},b:{pelve:{pos:[0,0,0],flex:2},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:88,abd:16}),...both("joelho",{flex:88})},err:{b:{...both("ombro",{flex:14,abd:118,rot:10}),...both("cotovelo",{flex:6})}}},"c.fl":{a:{...both("ombro",{flex:8,abd:22,rot:0}),...both("cotovelo",{flex:90})},b:{...both("ombro",{flex:18,abd:85,rot:0}),...both("cotovelo",{flex:90})},err:{b:{...both("ombro",{flex:14,abd:116,rot:10}),...both("cotovelo",{flex:90})}}},"c.fl,p.la":{a:{ombro_d:{flex:10,abd:22,rot:0},cotovelo_d:{flex:90},ombro_e:{flex:10,abd:82,rot:0},cotovelo_e:{flex:12}},b:{ombro_d:{flex:20,abd:102,rot:-5},cotovelo_d:{flex:90},ombro_e:{flex:10,abd:82,rot:0},cotovelo_e:{flex:12}},err:{b:{ombro_d:{flex:14,abd:126,rot:10},cotovelo_d:{flex:90},ombro_e:{flex:10,abd:82,rot:0},cotovelo_e:{flex:12}}}},"c.fl,e.ma,p.se":{a:{...both("cotovelo",{flex:90})},b:{...both("cotovelo",{flex:90})},err:{b:{...both("cotovelo",{flex:90})}}},"p.la":{um:"d",eq:["poste"],cam:[15,0.95,1.65,0],a:{...STAND({pelve:{pos:[-0.22,-0.04,0],incl:-18}}),coluna:{incl:-4},cervical:{incl:14},ombro_d:{flex:10,abd:22,rot:0},cotovelo_d:{flex:12},antebraco_d:{pron:15},ombro_e:{flex:10,abd:82,rot:0},cotovelo_e:{flex:12},antebraco_e:{pron:0}},b:{...STAND({pelve:{pos:[-0.22,-0.04,0],incl:-18}}),coluna:{incl:-4},cervical:{incl:14},ombro_d:{flex:20,abd:102,rot:-5},cotovelo_d:{flex:15},antebraco_d:{pron:15},ombro_e:{flex:10,abd:82,rot:0},cotovelo_e:{flex:12},antebraco_e:{pron:0}},err:{b:{ombro_d:{flex:14,abd:126,rot:10},cotovelo_d:{flex:6},ombro_e:{flex:10,abd:82,rot:0},cotovelo_e:{flex:12}}}},"p.ld":{setup:"lado",banco:true,um:"d",eq:["banco_lado_corpo"],cam:[0,0.68,1.55,0],a:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:38,abd:8,rot:18},cotovelo_d:{flex:12},antebraco_d:{pron:0},...both("quadril",{flex:30,abd:0,rot:0}),...both("joelho",{flex:65})},b:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:10,abd:88,rot:0},cotovelo_d:{flex:14},antebraco_d:{pron:0},...both("quadril",{flex:30,abd:0,rot:0}),...both("joelho",{flex:65})},err:{b:{ombro_d:{flex:10,abd:116,rot:10},cotovelo_d:{flex:6},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120}}}},"p.ct":{lSide:"arm",um:"d",eq:["polia_lado"],lado:1,ph:0.15,px:null,py:null,pz:-0.35,holds:"alcas",pegada:1,restE:REST_E_HANG,cam:[168,0.98,1.55,0],a:{ombro_d:{flex:-26,abd:6,rot:8},cotovelo_d:{flex:14},antebraco_d:{pron:10},ombro_e:{flex:4,abd:14,rot:0}},b:{ombro_d:{flex:-6,abd:86,rot:-5},cotovelo_d:{flex:16},antebraco_d:{pron:10},ombro_e:{flex:4,abd:14,rot:0}},err:{b:{ombro_d:{flex:-6,abd:118,rot:10},cotovelo_d:{flex:6},ombro_e:{flex:4,abd:14,rot:0}}}},"e.po,p.se":{eq:["assento","polia_dupla"]},"e.el,p.se":{eq:["assento","elastico"]},"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{...STAND(),...both("ombro",{flex:4,abd:17,rot:0}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:15})},
      b:{...STAND(),...both("ombro",{flex:24,abd:85,rot:-5}),...both("cotovelo",{flex:15}),...both("antebraco",{pron:15})},
      t:[[0.5,0],[1.0,1],[0.25,1],[1.8,0]],cam:[20,0.98,1.38,0],con:1,err:{b:{...both("ombro",{flex:14,abd:118,rot:10}),...both("cotovelo",{flex:6})}}},
    /* incline dumbbell press, bench at 35° */
    supino_inc_h:{setup:"inclinado",inc:35,hands:"db",db:"press",gx:[0.07,0.065],eq:["banco_inc"],
      vars:{"g.ne":{a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}},"g.su":{a:{...both("antebraco",{pron:-60})},b:{...both("antebraco",{pron:-60})}}},
      a:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:88,abd:10}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:12,abd:50,rot:12}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:60})},
      t:[[0.6,0],[2.0,1],[0.3,1],[1.2,0]],cam:[55,0.85,1.3,-0.15],con:0,err:{b:{...both("ombro",{flex:0,abd:92,rot:15})},dbLat:0.1}},
    /* 1.36: floor press with dumbbells — lying on the floor, knees up and feet flat (as the crunch); the elbows stop on the
       floor at ~45° from the trunk, so the low point is higher than on the bench (dbB) */
    supino_ch:{setup:"chao",hands:"db",db:"press",dbB:[0.21,-0.08,0.2],gx:[0.07,0.065],eq:[],
      vars:{"e.sm":{hands:"bar",bar:"peito",barAlto:0.08,db:null,dbB:null,gx:[0.37,0.33],eq:["smith"],a:{...both("ombro",{flex:82,abd:10,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:60})},b:{...both("ombro",{flex:8,abd:58,rot:16}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:60})}},"g.ne":{a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}},"g.su":{a:{...both("antebraco",{pron:-60})},b:{...both("antebraco",{pron:-60})}}},
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("ombro",{flex:86,abd:10}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("ombro",{flex:2,abd:46,rot:20}),...both("cotovelo",{flex:92}),...both("antebraco",{pron:60})},
      t:[[0.6,0],[1.8,1],[0.5,1],[1.1,0]],cam:[60,0.45,1.25,-0.1],con:0,err:{b:{...both("ombro",{flex:0,abd:86,rot:18})},dbLat:0.1}},    /* 0.84: pull-up — hanging from a bar, pronated, hands a little wider than the shoulders; the body stays facing forward
       until the chin passes over the bar (head stays upright behind the bar, without crossing it) */
    barrafixa:{setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.31,0.28],eq:["barra_fixa"],
      vars:{"e.ma":{fp:[{j:["joelho_d","joelho_e"],off:[0,-0.075,-0.1],s:[0.42,0.05,0.3],arm:[-0.27,0.27],pv:[0,-0.3,0.45],post:true}],a:{...both("quadril",{flex:2,abd:4}),...both("joelho",{flex:95}),...both("tornozelo",{flex:-40})},b:{...both("quadril",{flex:4,abd:4}),...both("joelho",{flex:95}),...both("tornozelo",{flex:-40})}},"e.lt":{eq:["barra_fixa","cinto_peso"],a:{...both("quadril",{flex:-4,abd:10}),...both("joelho",{flex:24})},b:{...both("quadril",{flex:-4,abd:10}),...both("joelho",{flex:24})}},"g.su":{gx:[0.22,0.2],a:{...both("ombro",{flex:165,abd:15,rot:0}),...both("antebraco",{pron:-75})},b:{...both("ombro",{flex:48,abd:22,rot:0}),...both("antebraco",{pron:-75})}},"g.ne":{gd:"Z",gx:[0.24,0.22],a:{...both("ombro",{flex:18,abd:164,rot:-30}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:42,abd:34,rot:-15}),...both("antebraco",{pron:0})}},"w.fe":{gx:[0.19,0.17],a:{...both("ombro",{flex:14,abd:170,rot:0})},b:{...both("ombro",{flex:38,abd:32,rot:0})}},"w.ab":{gx:[0.42,0.38],a:{...both("ombro",{flex:10,abd:148,rot:0})},b:{...both("ombro",{flex:14,abd:78,rot:0}),...both("cotovelo",{flex:124})}}},
      a:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:18,abd:4}),...both("joelho",{flex:55}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:-6},cervical:{flex:-12},...both("quadril",{flex:22,abd:4}),...both("joelho",{flex:60}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:22,abd:62,rot:0}),...both("cotovelo",{flex:132}),...both("antebraco",{pron:60})},
      t:[[0.6,0],[1.1,1],[0.4,1],[1.8,0]],cam:[28,1.55,1.3,0],con:1,err:{half:0.5}},
    /* 1.09: dead hang — straight arms, shoulders a little active (not up by the ears); a hold.
       Mistake: the shoulders sink and the head drops between them */
    hang:{setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.31,0.28],eq:["barra_fixa"],rise:0,
      vars:{"l.un":{lSide:"arm",um:"d",gx:[0.18,0.16],restE:REST_E_HANG}},
      a:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:10}),...both("tornozelo",{flex:-25}),...both("cla",{elev:0}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:10}),...both("tornozelo",{flex:-25}),...both("cla",{elev:0}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60})},
      t:[[3,0]],cam:[28,1.3,1.45,0],con:0,err:{a:{...both("cla",{elev:24}),cervical:{flex:14}},b:{...both("cla",{elev:24}),cervical:{flex:14}}}},
    /* 1.09: scapular depression on the bar — from a loose hang (shoulders by the ears) the shoulder blades pull down with
       straight arms, so the body rises a few cm. Mistake: bending the elbows (it turns into a pull-up) */
    escap:{setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.31,0.28],eq:["barra_fixa"],rise:0,
      a:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:10}),...both("tornozelo",{flex:-25}),...both("cla",{elev:24}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:-4},cervical:{flex:0},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:10}),...both("tornozelo",{flex:-25}),...both("cla",{elev:-10}),...both("ombro",{flex:12,abd:160,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60})},
      t:[[0.6,0],[1.0,1],[1.5,1],[1.4,0]],cam:[28,1.3,1.45,0],con:1,err:{rise:0.12}},
    /* push-up — straight body from the toes, hands flat under the shoulders, chest close to the floor */
    flexao:{setup:"flexao",hands:"chao",gx:[0,0],
      vars:{"e.tr":{toeY:0.5,trx:{to:"pes",y:2.3,dz:0.1,one:true,top:true},cam:[62,0.6,1.7,0.15],a:{pelve:{pos:[0,0,0],flex:98}},b:{pelve:{pos:[0,0,0],flex:98}},err:{a:{pelve:{pos:[0,0,0],flex:98},lombar:{flex:-14},...both("quadril",{flex:-6,abd:4})},b:{pelve:{pos:[0,0,0],flex:98},lombar:{flex:-16},cervical:{flex:-20},...both("quadril",{flex:-6,abd:4})}}},"e.tr,w.fe":{hBot:0.28},"b.pe,w.fe":{hBot:0.28},"b.pe":{toeY:0.464,eq:["banco_pes"],cam:[62,0.45,1.35,0.15],a:{pelve:{pos:[0,0,0],flex:96}},b:{pelve:{pos:[0,0,0],flex:96}},err:{a:{pelve:{pos:[0,0,0],flex:96},lombar:{flex:-14},...both("quadril",{flex:-6,abd:4})},b:{pelve:{pos:[0,0,0],flex:96},lombar:{flex:-16},cervical:{flex:-20},...both("quadril",{flex:-6,abd:4})}}},"b.ma":{maoY:0.491,toeY:0.025,hBot:0.615,eq:["banco_maos"],cam:[62,0.55,1.35,0.15],a:{pelve:{pos:[0,0,0],flex:60}},b:{pelve:{pos:[0,0,0],flex:60}},err:{hBot:0.68,a:{pelve:{pos:[0,0,0],flex:60},lombar:{flex:-14},...both("quadril",{flex:-6,abd:4})},b:{pelve:{pos:[0,0,0],flex:60},lombar:{flex:-16},cervical:{flex:-20},...both("quadril",{flex:-6,abd:4})}}},"e.bo":{bolaMaos:0.27,maoX:-0.02,toeY:0.025,eq:["bola_maos"],cam:[62,0.58,1.35,0.15],a:{pelve:{pos:[0,0,0],flex:60}},b:{pelve:{pos:[0,0,0],flex:60},...both("ombro",{flex:40,abd:24,rot:12}),...both("cotovelo",{flex:92})},err:{a:{pelve:{pos:[0,0,0],flex:60},lombar:{flex:-14},...both("quadril",{flex:-6,abd:4})},b:{pelve:{pos:[0,0,0],flex:60},lombar:{flex:-16},cervical:{flex:-20},...both("quadril",{flex:-6,abd:4})}}},"w.fe":{maoX:-0.05,a:{...both("ombro",{flex:84,abd:8,rot:0})},b:{...both("ombro",{flex:36,abd:18,rot:15}),...both("cotovelo",{flex:102})}},"w.ab":{maoX:0.15,a:{...both("ombro",{flex:78,abd:32,rot:0}),...both("cotovelo",{flex:4})},b:{...both("ombro",{flex:40,abd:52,rot:18}),...both("cotovelo",{flex:84})}}},
      a:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:84,abd:24,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:30})},
      b:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-8},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:40,abd:40,rot:20}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:30})},
      t:[[0.5,0],[1.6,1],[0.25,1],[1.0,0]],cam:[62,0.36,1.2,0.22],con:0,err:{b:{lombar:{flex:-16},cervical:{flex:-20},...both("quadril",{flex:-7,abd:4})},a:{lombar:{flex:-15},...both("quadril",{flex:-7,abd:4})}}},
    /* crunch on the floor — knees bent, hands by the head; the upper back curls up, the lower back stays down */
  /* 1.39: kneeling cable crunch — kneeling in front of a high pulley, the rope held by the head; the trunk curls down (ribs to hips) with the hips still. Mistake: sitting back and pulling with the arms */
  crunch_po:{setup:"joelhos",kY:0.09/* T63: knees 9 cm up (the knee skin went 1,4–3,3 cm into the floor at 6,2) */,hands:"fk",holds:"corda",eq:["polia_alta"],pegada:1,pz:0.35,
    a:{pelve:{pos:[0,0,0],flex:22},lombar:{flex:4},toracica:{flex:8},cervical:{flex:6},...both("quadril",{flex:22,abd:6}),...both("joelho",{flex:96}),...both("tornozelo",{flex:-50}),...toes(40),...both("ombro",{flex:150,abd:18,rot:0}),...both("cotovelo",{flex:135}),...both("antebraco",{pron:0})},
    b:{pelve:{pos:[0,0,0],flex:34},lombar:{flex:26},toracica:{flex:40},cervical:{flex:18},...both("quadril",{flex:34,abd:6}),...both("joelho",{flex:96}),...both("tornozelo",{flex:-50}),...toes(40),...both("ombro",{flex:150,abd:18,rot:0}),...both("cotovelo",{flex:135}),...both("antebraco",{pron:0})},
    t:[[0.5,0],[0.9,1],[0.5,1],[1.3,0]],cam:[70,0.8,1.5,0.1],con:1,err:{b:{pelve:{pos:[0,-0.08,0],flex:60},lombar:{flex:6},toracica:{flex:10},...both("quadril",{flex:75,abd:6}),...both("joelho",{flex:110}),...both("ombro",{flex:100,abd:18,rot:0}),...both("cotovelo",{flex:90})}}},
    /* 1.40: e.dc = on the decline bench (the decline press bench: shins under the roller, head down 18°) */
    crunch:{vars:{"e.ma":{setup:"maquina",seat:0.5,hands:"fk",eq:["maq"],pegada:1,soltos:false,maq:{kind:"crunch",pv:[0.14,-0.42,0.02],stack:-0.75,back:0.8},cam:[60,1.0,1.7,0.1],a:{pelve:{pos:[0,0,0],flex:-8},lombar:{flex:0},toracica:{flex:0},cervical:{flex:-2},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:112,abd:34,rot:0}),...both("cotovelo",{flex:128}),...both("antebraco",{pron:10})},b:{pelve:{pos:[0,0,0],flex:-2},lombar:{flex:14},toracica:{flex:32},cervical:{flex:10},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:112,abd:34,rot:0}),...both("cotovelo",{flex:128}),...both("antebraco",{pron:10})},err:{b:{pelve:{pos:[0,0,0],flex:24},lombar:{flex:2},toracica:{flex:6},cervical:{flex:4}}}},"e.bo":{setup:"inclinado",seat:0.42,eq:["bola"],soltos:false,cam:[75,0.5,1.6,0],a:{pelve:{pos:[0,0,0],flex:-78},lombar:{flex:-12},toracica:{flex:-8},cervical:{flex:8},...both("quadril",{flex:82,abd:12}),...both("joelho",{flex:88}),...both("tornozelo",{flex:0})},b:{pelve:{pos:[0,0,0],flex:-78},lombar:{flex:10},toracica:{flex:30},cervical:{flex:16},...both("quadril",{flex:82,abd:12}),...both("joelho",{flex:88}),...both("tornozelo",{flex:0})},err:{a:{pelve:{pos:[0,0,0],flex:-60}},b:{pelve:{pos:[0,0,0],flex:-35},lombar:{flex:4},toracica:{flex:10},cervical:{flex:30}}}},"e.dc":{setup:"declinado",dec:18,eq:["banco_dec"],soltos:false,cam:[75,0.55,1.6,0],a:{pelve:{pos:[0,0,0],flex:-108},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10})},b:{pelve:{pos:[0,0,0],flex:-108},lombar:{flex:16},toracica:{flex:34},cervical:{flex:16},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10})},err:{b:{cervical:{flex:44},lombar:{flex:4},toracica:{flex:14}}}},"v.br":{a:{...both("ombro",{flex:172,abd:8,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:160,abd:8,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})}},"v.pv":{soltos:true,a:{...both("quadril",{flex:88,abd:4}),...both("joelho",{flex:6})},b:{...both("quadril",{flex:88,abd:4}),...both("joelho",{flex:6})}},"v.ca":{a:{...both("quadril",{flex:45,abd:10}),...both("joelho",{flex:80}),...both("tornozelo",{flex:20})},b:{...both("quadril",{flex:45,abd:10}),...both("joelho",{flex:80}),...both("tornozelo",{flex:20})}}},setup:"chao",hands:"fk",pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("ombro",{flex:60,abd:92,rot:40}),...both("cotovelo",{flex:148}),...both("antebraco",{pron:-20})},
      b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:8},toracica:{flex:28},cervical:{flex:14},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("ombro",{flex:60,abd:92,rot:40}),...both("cotovelo",{flex:148}),...both("antebraco",{pron:-20})},
      t:[[0.5,0],[0.9,1],[0.5,1],[1.3,0]],cam:[70,0.3,1.0,0.0],con:1,err:{b:{cervical:{flex:42},lombar:{flex:4},toracica:{flex:14}}}},
    /* 0.84: hip thrust — the upper back on the edge of a bench (sideways), feet flat, a padded bar on the hips; the hips go
       from low to the top where trunk and thighs make a line (solve() keeps the back on the edge, the feet stay put) */
    hipthrust:{setup:"ponte",hands:"bar",bar:"quadril",gx:[0.3,0.27],eq:["banco_x"],
      vars:{"e.ma":{hands:"fk",bar:null,pegada:0.2,fp:[{j:["quadril_d","quadril_e"],pf:0.15,s:[0.46,0.11],cyl:true,arm:[-0.3,0.3],pv:[0,-0.2,0.55],post:true}],a:{...both("ombro",{flex:0,abd:50,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:0,abd:50,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})}},"e.sm":{eq:["banco_x","smith"]},"ap.ch,e.sm":{eq:["smith"]},"e.ha":{hands:"fk",bar:null,holds:"db",dbCen:true,a:{...both("ombro",{flex:30,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:30,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})}},"e.co":{hands:"fk",bar:null,pegada:0.4},"ap.ch":{setup:"chao",costas:"fixo",eq:[],cam:[35,0.35,1.35,0.15],a:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:4},cervical:{flex:10},...both("quadril",{flex:64,abd:10}),...both("joelho",{flex:96}),...both("ombro",{flex:24,abd:24,rot:0}),...both("cotovelo",{flex:18})},b:{pelve:{pos:[0,0,0],flex:-114},coluna:{flex:2},cervical:{flex:18},...both("quadril",{flex:2,abd:8}),...both("joelho",{flex:112}),...both("ombro",{flex:24,abd:24,rot:0}),...both("cotovelo",{flex:18})},err:{b:{pelve:{pos:[0,0,0],flex:-102},lombar:{flex:-24},...both("quadril",{flex:16,abd:8})}}},"ap.fp":{setup:"chao",costas:"fixo",pesJuntos:true,eq:[],cam:[25,0.4,1.35,0.2],a:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:4},cervical:{flex:10},...both("quadril",{flex:62,abd:48,rot:-48}),...both("joelho",{flex:114}),...both("tornozelo",{flex:0}),...both("ombro",{flex:24,abd:24,rot:0}),...both("cotovelo",{flex:18})},b:{pelve:{pos:[0,0,0],flex:-114},coluna:{flex:2},cervical:{flex:18},...both("quadril",{flex:6,abd:48,rot:-48}),...both("joelho",{flex:118}),...both("tornozelo",{flex:0}),...both("ombro",{flex:24,abd:24,rot:0}),...both("cotovelo",{flex:18})},err:{b:{pelve:{pos:[0,0,0],flex:-102},lombar:{flex:-24},...both("quadril",{flex:18,abd:44,rot:-44})}}},"l.un":{lSide:"leg",noFreeze:true,umPe:"d",a:{quadril_e:{flex:56,abd:10,rot:0},joelho_e:{flex:58},tornozelo_e:{flex:-10}},b:{quadril_e:{flex:4,abd:10,rot:0},joelho_e:{flex:72},tornozelo_e:{flex:-10}}}},
      a:{pelve:{pos:[0,0,0],flex:-56},coluna:{flex:6},cervical:{flex:18},...both("quadril",{flex:64,abd:10}),...both("joelho",{flex:80}),...both("ombro",{flex:30,abd:22}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-92},coluna:{flex:4},cervical:{flex:30},...both("quadril",{flex:2,abd:8}),...both("joelho",{flex:90}),...both("ombro",{flex:30,abd:22}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:60})},
      t:[[0.5,0],[0.9,1],[0.7,1],[1.3,0]],cam:[32,0.42,1.3,0.2],con:1,err:{b:{lombar:{flex:-20},...both("quadril",{flex:16,abd:8})}}},
    /* Bulgarian split squat with dumbbells — the back foot on a bench behind, the front foot well ahead; straight down and up */
    bulgaro:{setup:"bulgaro",hands:"db",db:"hang",eq:["banco_tras"],
      vars:{"e.ba":{hands:"bar",bar:"costas",db:null,gx:[0.34,0.31],a:{...ARMS_SQ},b:{...ARMS_SQ}},"e.sm":{hands:"bar",bar:"costas",db:null,gx:[0.34,0.31],eq:["banco_tras","smith"],a:{...ARMS_SQ},b:{...ARMS_SQ}},"dir.fr,e.sm":{chao:true,eq:["smith"],b:{pelve:{pos:[0,-0.3,-0.08],flex:16}}},"dir.tr,e.sm":{chao:true,eq:["smith"],b:{pelve:{pos:[0,-0.3,-0.08],flex:16}}},"e.co":{hands:"fk",db:null,pegada:0.4,a:{...both("ombro",{flex:14,abd:10}),...both("cotovelo",{flex:70})},b:{...both("ombro",{flex:14,abd:10}),...both("cotovelo",{flex:70})}}},
      a:{pelve:{pos:[0,-0.12,-0.06],flex:6},coluna:{flex:2},cervical:{flex:-4},...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0}),tornozelo_e:{flex:-45}},
      b:{pelve:{pos:[0,-0.36,-0.08],flex:16},coluna:{flex:4},cervical:{flex:-8},...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0}),tornozelo_e:{flex:-35}},
      t:[[0.5,0],[1.3,1],[0.25,1],[1.0,0]],cam:[70,0.62,1.15,0],con:0,err:{b:{pelve:{pos:[0,-0.36,-0.04],flex:40},coluna:{flex:12}}}},
    /* standing calf raise with dumbbells — straight legs, the heels go up and the body rises on the balls of the feet */
    pant:{setup:"ponta",hands:"db",db:"hang",
      vars:{"p.se":{setup:"pant_se",seat:0.38,dbUp:true,hands:"fk",db:null,holds:"db",eq:["assento"],cam:[55,0.42,1.2,0.1],a:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:12,rot:0}),...both("joelho",{flex:90}),...both("tornozelo",{flex:-4}),...both("ombro",{flex:26,abd:16,rot:0}),...both("cotovelo",{flex:60}),...both("antebraco",{pron:75})},b:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:12,rot:0}),...both("joelho",{flex:90}),...both("tornozelo",{flex:-42}),...both("ombro",{flex:28,abd:16,rot:0}),...both("cotovelo",{flex:62}),...both("antebraco",{pron:75})},err:{a:{...both("joelho",{flex:90})},b:{...both("quadril",{flex:88,abd:12,rot:0}),...both("joelho",{flex:90}),...both("tornozelo",{flex:-14})}}},"p.se,j.fl":{a:{...both("joelho",{flex:90})},b:{...both("joelho",{flex:90})}},"j.fl,p.se":{a:{...both("joelho",{flex:90})},b:{...both("joelho",{flex:90})}},"e.sm,p.se":{bar:null,holds:"bar",gx:[0.22,0.2],dbUp:false,eq:["assento","smith"]},"p.se,e.co":{hands:"fk",holds:null,db:null,pegada:0.4,a:{...both("ombro",{flex:14,abd:16,rot:0}),...both("cotovelo",{flex:40})},b:{...both("ombro",{flex:14,abd:16,rot:0}),...both("cotovelo",{flex:40})}},"p.se,l.un":{umPe:"d",um:"d",restE:{ombro_e:{flex:14,abd:16,rot:0},cotovelo_e:{flex:40},antebraco_e:{pron:0},quadril_e:{flex:88,abd:12,rot:0},joelho_e:{flex:90},tornozelo_e:{flex:-4}}},"p.lp":{setup:"legpress",pantLp:true,peS:-0.08,hands:"fk",db:null,holds:null,eq:["legpress"],pegada:0.85,cam:[112,0.8,1.45,0.3],a:{pelve:{pos:[0,0,0],flex:-58},coluna:{flex:0},cervical:{flex:10},...both("quadril",{flex:74,abd:10,rot:0}),...both("joelho",{flex:12}),...both("tornozelo",{flex:4}),...both("ombro",{flex:30,abd:30}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:30})},b:{pelve:{pos:[0,0,0],flex:-58},coluna:{flex:0},cervical:{flex:10},...both("quadril",{flex:74,abd:10,rot:0}),...both("joelho",{flex:12}),...both("tornozelo",{flex:-32}),...both("ombro",{flex:30,abd:30}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:30})},err:{b:{...both("tornozelo",{flex:-12}),...both("joelho",{flex:26})},a:{...both("joelho",{flex:24})}}},"p.lp,l.un":{lSide:"leg",umPe:"d",restE:{quadril_e:{flex:48,abd:16,rot:0},joelho_e:{flex:112},tornozelo_e:{flex:-15}}},"j.fl":{a:{...both("joelho",{flex:24})},b:{...both("joelho",{flex:24})}},"e.sm":{hands:"bar",bar:"costas",db:null,gx:[0.34,0.31],eq:["smith"],a:{...ARMS_SQ},b:{...ARMS_SQ}},"e.co":{hands:"fk",db:null,pegada:0.4},"p.bu":{eq:["banco_burrinho"],hands:"fk",db:null,holds:null,pegada:0.4,cam:[70,0.62,1.35,0.1],a:{pelve:{pos:[0,0,0],flex:82},coluna:{flex:2},cervical:{flex:-20},...both("quadril",{flex:82,abd:5}),...both("joelho",{flex:4}),...both("tornozelo",{flex:-13}),...both("ombro",{flex:14,abd:10,rot:0}),...both("cotovelo",{flex:18}),...both("antebraco",{pron:70})},b:{pelve:{pos:[0,0,0],flex:82},coluna:{flex:2},cervical:{flex:-20},...both("quadril",{flex:82,abd:5}),...both("joelho",{flex:4}),...both("tornozelo",{flex:-44}),...both("ombro",{flex:10,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:70})},err:{b:{...both("quadril",{flex:94,abd:5}),...both("tornozelo",{flex:-22}),...both("joelho",{flex:16})},a:{...both("quadril",{flex:90,abd:5}),...both("tornozelo",{flex:-13}),...both("joelho",{flex:12})}}},"p.bu,l.un":{lSide:"leg",umPe:"d",restE:{ombro_e:{flex:14,abd:10,rot:0},cotovelo_e:{flex:18},antebraco_e:{pron:70},quadril_e:{flex:76,abd:5},joelho_e:{flex:78},tornozelo_e:{flex:-15}}},"l.un,p.se":{umPe:null},"l.un,p.lp":{umPe:null},"l.un":{lSide:"leg",umPe:"d",um:"d",restE:{ombro_e:{flex:0,abd:10},cotovelo_e:{flex:10},antebraco_e:{pron:0},quadril_e:{flex:-6,abd:5},joelho_e:{flex:78},tornozelo_e:{flex:-15}}}},
      a:{...STAND(),...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0}),...both("tornozelo",{flex:-9})},
      b:{...STAND(),...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0}),...both("tornozelo",{flex:-42})},
      t:[[0.5,0],[0.8,1],[0.7,1],[1.4,0]],cam:[60,0.45,1.1,0],con:1,err:{b:{...both("tornozelo",{flex:-20}),...both("joelho",{flex:16})},a:{...both("joelho",{flex:12})}}},
    /* 0.85: cable station — triceps pushdown with the rope: elbows stay at the sides, only the forearms move */
    pushdown:{setup:"pe",feet:{giro:6},hands:"fk",holds:"corda",eq:["polia_alta"],pegada:1,
      vars:{"g.ba":{holds:"bar",barra:"cabo",pegada:null,a:{...both("ombro",{flex:8,abd:10,rot:0}),...both("antebraco",{pron:72})},b:{...both("ombro",{flex:12,abd:10,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:72})}},"g.su":{holds:"bar",barra:"cabo",pegada:null,a:{...both("ombro",{flex:8,abd:10,rot:0}),...both("antebraco",{pron:-72})},b:{...both("ombro",{flex:12,abd:10,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:-72})}},"l.un":{lSide:"arm",holds:"alcas",pegada:1,um:"d",restE:REST_E_HANG,a:{ombro_d:{flex:-4,abd:10,rot:8},antebraco_d:{pron:0}},b:{ombro_d:{flex:-8,abd:14,rot:8},antebraco_d:{pron:0}}},"l.al":{lSide:"arm",holds:"alcas",eq:["polia_dupla"],px:0.85,py:2.05,pz:0.35,pegada:1,cam:[12,1.05,1.05,0.1],a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}}},
      a:{...STAND({pelve:{pos:[0,-0.02,-0.02],flex:10}}),coluna:{flex:2},cervical:{flex:-6},...both("ombro",{flex:-4,abd:10,rot:8}),...both("cotovelo",{flex:108}),...both("antebraco",{pron:-5})},
      b:{...STAND({pelve:{pos:[0,-0.02,-0.02],flex:10}}),coluna:{flex:2},cervical:{flex:-6},...both("ombro",{flex:-8,abd:14,rot:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:-5})},
      t:[[0.5,0],[0.8,1],[0.5,1],[1.4,0]],cam:[58,1.05,1.05,0.1],con:1,err:{a:{...both("ombro",{flex:42,abd:12,rot:8})},b:{...both("ombro",{flex:-2,abd:14,rot:8})}}},
    /* lat pulldown, pronated, a little wider than the shoulders: seated with the thighs under the pads, the bar comes from
       straight arms overhead to the top of the chest, the trunk leans back a little */
    puxada:{setup:"inclinado",seat:0.47,hands:"bar",bar:"puxada",gx:[0.34,0.31],eq:["polia_puxada"],
      vars:{"e.ma":{hands:"fk",bar:null,eq:["maq"],pegada:1,maq:{kind:"puxada",pv:[0.1,0.6,-0.32],stack:-0.55,back:0,seat:true},a:{...both("antebraco",{pron:30})},b:{...both("antebraco",{pron:30})}},"e.ma,g.ne":{barra:null,gd:null,a:{...both("ombro",{flex:24,abd:152,rot:-15}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:44,abd:34,rot:0}),...both("cotovelo",{flex:128}),...both("antebraco",{pron:0})}},"e.ma,l.un":{holds:null},"g.su":{gx:[0.23,0.21],lowOff:[0.065,-0.02],a:{...both("ombro",{flex:14,abd:166,rot:0}),...both("antebraco",{pron:-75})},b:{...both("ombro",{flex:48,abd:20,rot:0}),...both("cotovelo",{flex:130}),...both("antebraco",{pron:-75})}},"g.ne":{barra:"vpega",gd:"Z",gx:[0.045,0.045],lowOff:[0.065,-0.03],a:{...both("ombro",{flex:24,abd:162,rot:-15}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:52,abd:20,rot:0}),...both("cotovelo",{flex:130}),...both("antebraco",{pron:0})}},"w.fe":{gx:[0.23,0.21],lowOff:[0.08,-0.01],a:{...both("ombro",{flex:14,abd:168,rot:0})},b:{...both("ombro",{flex:42,abd:24,rot:-4}),...both("cotovelo",{flex:128})}},"w.ab":{gx:[0.44,0.4],a:{...both("ombro",{flex:10,abd:146,rot:0})},b:{...both("ombro",{flex:14,abd:78,rot:-10}),...both("cotovelo",{flex:112})}},"g.su,w.fe":{gx:[0.22,0.2],lowOff:[0.065,-0.02],a:{...both("ombro",{flex:14,abd:168,rot:0}),...both("antebraco",{pron:-75})},b:{...both("ombro",{flex:48,abd:20,rot:0}),...both("cotovelo",{flex:130}),...both("antebraco",{pron:-75})}},"g.ne,w.fe":{barra:"vpega",gd:"Z",gx:[0.045,0.045],lowOff:[0.065,-0.03],a:{...both("ombro",{flex:24,abd:162,rot:-15}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:52,abd:20,rot:0}),...both("cotovelo",{flex:130}),...both("antebraco",{pron:0})}},"l.un":{lSide:"arm",hands:"fk",holds:"alcas",um:"d",pegada:1,restE:REST_E_SEAT,a:{ombro_d:{flex:14,abd:162,rot:0},cotovelo_d:{flex:8},antebraco_d:{pron:0}},b:{ombro_d:{flex:46,abd:24,rot:0},cotovelo_d:{flex:128},antebraco_d:{pron:0}}}},
      a:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:86,abd:10}),...both("joelho",{flex:95}),...both("ombro",{flex:12,abd:160,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-14},coluna:{flex:-6},cervical:{flex:-10},...both("quadril",{flex:100,abd:10}),...both("joelho",{flex:95}),...both("ombro",{flex:20,abd:60,rot:-10}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:60})},
      t:[[0.6,0],[1.0,1],[0.4,1],[1.7,0]],cam:[40,1.15,1.3,0],con:1,err:{b:{pelve:{pos:[0,0,0],flex:-32},coluna:{flex:-10},...both("quadril",{flex:118,abd:10})}}},
    /* seated cable row with the V handle (neutral grip): feet on the plate, trunk upright, the handle comes to the belly */
    rembaixa:{setup:"remo",hands:"bar",bar:"vpega",gx:[0.045,0.042],eq:["polia_baixa"],
      vars:{"g.pr":{barra:"lat",gd:"X",gx:[0.26,0.24],a:{...both("ombro",{flex:70,abd:12}),...both("antebraco",{pron:70})},b:{...both("ombro",{flex:-24,abd:24}),...both("antebraco",{pron:70})}},"g.su":{barra:"lat",gd:"X",gx:[0.24,0.22],a:{...both("ombro",{flex:70,abd:10}),...both("antebraco",{pron:-75})},b:{...both("ombro",{flex:-26,abd:18}),...both("antebraco",{pron:-75})}},"w.fe":{barra:"lat",gd:"X",gx:[0.18,0.16],a:{...both("ombro",{flex:70,abd:6})},b:{...both("ombro",{flex:-28,abd:12})}},"w.ab":{barra:"lat",gd:"X",gx:[0.32,0.29],a:{...both("ombro",{flex:66,abd:22})},b:{...both("ombro",{flex:-18,abd:42}),...both("cotovelo",{flex:95})}},"g.ne,w.fe":{barra:null,gd:null,gx:[0.045,0.042],a:{...both("ombro",{flex:70,abd:6}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:-30,abd:14}),...both("cotovelo",{flex:105}),...both("antebraco",{pron:0})}},"l.un":{lSide:"arm",hands:"fk",holds:"alcas",um:"d",pegada:1,restE:REST_E_SEAT},"l.al":{lSide:"arm",hands:"fk",holds:"alcas",eq:["polia_baixa","polia_dupla"],px:0.42,py:0.88,pz:1.25,pegada:1}},
      a:{pelve:{pos:[0,0,0],flex:4},coluna:{flex:4},cervical:{flex:-4},...both("quadril",{flex:84,abd:5}),...both("joelho",{flex:32}),...both("tornozelo",{flex:18}),...both("ombro",{flex:70,abd:6}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:-4},cervical:{flex:-4},...both("quadril",{flex:76,abd:5}),...both("joelho",{flex:32}),...both("tornozelo",{flex:18}),...both("ombro",{flex:-30,abd:14}),...both("cotovelo",{flex:105}),...both("antebraco",{pron:0})},
      t:[[0.6,0],[1.0,1],[0.4,1],[1.7,0]],cam:[68,0.7,1.2,0.25],con:1,err:{a:{coluna:{flex:30},cervical:{flex:8}},b:{pelve:{pos:[0,0,0],flex:-20},coluna:{flex:-10},...both("quadril",{flex:60,abd:5})}}},
    /* 0.86: machines. Leg extension: seated, back on the pad, the roller on the front of the shins; only the knees move */

  /* 1.39: seated chest press machine — upright seat, handles at chest height; the levers come down from a pivot above and behind the shoulders. Mistake: elbows flared up with the shoulders shrugging */

  /* 1.39: seated shoulder press machine — the levers pivot behind the shoulders and go up past the head. Mistake: arching the low back */
  desenv_maq:{setup:"maquina",seat:0.5,hands:"fk",eq:["maq"],pegada:1,maq:{kind:"desenv",pv:[0.1,0.05,0.42],stack:-0.7,back:0.85},
    vars:{"l.un":{lSide:"arm",um:"d",restE:REST_E_SEAT},"l.al":{lSide:"arm"}},
    a:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:28,abd:70,rot:0}),...both("cotovelo",{flex:110}),...both("antebraco",{pron:40})},
    b:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:150,abd:28,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:40})},
    t:[[0.5,0],[0.9,1],[0.4,1],[1.4,0]],cam:[55,1.15,1.7,0.1],con:1,err:{b:{lombar:{flex:-18},...both("ombro",{flex:140,abd:30,rot:0})}}},
  /* 1.39: seated row machine — chest toward the pad, the levers pivot low in front; the elbows go back past the trunk. Mistake: leaning back to pull */
  rembaixa_maq:{setup:"maquina",seat:0.5,hands:"fk",eq:["maq"],pegada:1,maq:{kind:"rembaixa",pv:[0.06,-0.55,-0.75],stack:0.95,back:0,seat:true},
    vars:{"l.un":{lSide:"arm",um:"d",restE:REST_E_SEAT},"l.al":{lSide:"arm"}},
    a:{pelve:{pos:[0,0,0],flex:4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:8}),...both("joelho",{flex:70}),...both("tornozelo",{flex:10}),...both("ombro",{flex:80,abd:12,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0}),...both("cla",{prot:12})},
    b:{pelve:{pos:[0,0,0],flex:4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:8}),...both("joelho",{flex:70}),...both("tornozelo",{flex:10}),...both("ombro",{flex:-8,abd:16,rot:0}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:0}),...both("cla",{prot:-14})},
    t:[[0.5,0],[0.9,1],[0.4,1],[1.4,0]],cam:[60,1.0,1.7,0.1],con:1,err:{b:{pelve:{pos:[0,0,0],flex:-22}}}},

  /* 1.39: pec deck — seated upright, upper arms out at shoulder height with the elbows bent; the arms close in front of the chest. Mistake: the shoulders rolling forward and up */
  crucifixo_maq:{setup:"maquina",seat:0.5,hands:"fk",eq:["maq"],pegada:1,maq:{kind:"crucifixo",pv:[0.02,0.3,0.02],stack:-0.62,back:0.85},
    a:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:12,abd:84,rot:10}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})},
    b:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:84,abd:0,rot:22}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})},
    t:[[0.5,0],[0.9,1],[0.5,1],[1.4,0]],cam:[35,1.1,1.7,0.1],con:1,err:{b:{...both("cla",{elev:22,prot:20}),...both("ombro",{flex:90,abd:-4,rot:22})}}},
  supino_maq:{setup:"maquina",seat:0.5,hands:"fk",eq:["maq"],pegada:1,maq:{kind:"supino",pv:[0.08,0.5,0.12],stack:-0.62},
    vars:{"b.in":{maq:{kind:"supino",pv:[0.08,0.52,0.02],stack:-0.62},a:{pelve:{pos:[0,0,0],flex:-32},...both("quadril",{flex:60,abd:8}),...both("ombro",{flex:28,abd:60,rot:0}),...both("cotovelo",{flex:96})},b:{pelve:{pos:[0,0,0],flex:-32},...both("quadril",{flex:60,abd:8}),...both("ombro",{flex:98,abd:14,rot:0}),...both("cotovelo",{flex:8})}},"b.de":{a:{pelve:{pos:[0,0,0],flex:-2},...both("quadril",{flex:90,abd:8}),...both("ombro",{flex:-6,abd:62,rot:0}),...both("cotovelo",{flex:96})},b:{pelve:{pos:[0,0,0],flex:-2},...both("quadril",{flex:90,abd:8}),...both("ombro",{flex:56,abd:16,rot:0}),...both("cotovelo",{flex:8})}}},
    a:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:14,abd:62,rot:0}),...both("cotovelo",{flex:96}),...both("antebraco",{pron:10})},
    b:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:8}),...both("joelho",{flex:96}),...both("tornozelo",{flex:4}),...both("ombro",{flex:82,abd:14,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:10})},
    t:[[0.5,0],[0.9,1],[0.4,1],[1.4,0]],cam:[55,1.0,1.6,0.1],con:1,err:{a:{...both("cla",{elev:22}),...both("ombro",{flex:10,abd:85,rot:0})},b:{...both("cla",{elev:22}),...both("ombro",{flex:80,abd:30,rot:0})}}},
    extensora:{setup:"maquina",seat:0.5,hands:"fk",eq:["extensora"],pegada:0.85,
      vars:{"p.rc":{a:{pelve:{pos:[0,0,0],flex:-38},...both("quadril",{flex:58,abd:6})},b:{pelve:{pos:[0,0,0],flex:-38},...both("quadril",{flex:58,abd:6})}},"l.un":{lSide:"leg",umPe:"d"}},
      a:{pelve:{pos:[0,0,0],flex:-12},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:6}),...both("joelho",{flex:92}),...both("tornozelo",{flex:4}),...both("ombro",{flex:22,abd:22}),...both("cotovelo",{flex:30}),...both("antebraco",{pron:30})},
      b:{pelve:{pos:[0,0,0],flex:-12},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:84,abd:6}),...both("joelho",{flex:2}),...both("tornozelo",{flex:4}),...both("ombro",{flex:22,abd:22}),...both("cotovelo",{flex:30}),...both("antebraco",{pron:30})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.5,0]],cam:[62,0.6,1.2,0.25],con:1,err:{b:{...both("joelho",{flex:40})}}},
    /* seated leg curl: legs out straight, the roller behind the ankles, the thighs under a pad; the knees bend back */
    flexora:{setup:"maquina",seat:0.5,hands:"fk",eq:["flexora"],pegada:0.85,
      vars:{"p.de":{setup:"brucos",chaoY:0.62,eq:[],pegada:0.4,cam:[80,0.9,1.6,0.2],fp:[{j:["quadril_d","quadril_e"],off:[0,-0.16,0.12],s:[0.34,0.06,1.05]},{j:["joelho_d","joelho_e"],off:[0,-0.11,-0.12],s:[0.34,0.06,0.3]},{j:["tornozelo_d","tornozelo_e"],sh:[0.86,-0.075],s:[0.4,0.1],cyl:true,arm:[-0.25,0.25],pv:[0,0,0],pj:"joelho",post:true}],a:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},cervical:{flex:-30},...both("quadril",{flex:-6,abd:6}),...both("joelho",{flex:4}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:150,abd:30,rot:0}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:60})},b:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},cervical:{flex:-30},...both("quadril",{flex:-6,abd:6}),...both("joelho",{flex:105}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:150,abd:30,rot:0}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:60})},err:{b:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},cervical:{flex:-30},...both("quadril",{flex:22,abd:6}),...both("joelho",{flex:105}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:150,abd:30,rot:0}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:60})}}},"p.pe":{setup:"pe",feet:{giro:6},umPe:"e",holds:"caneleira",perna:"d",eq:["polia_chao","poste"],pd:0.65,pegada:1,cam:[75,0.65,1.35,0.1],a:{...STAND({pelve:{pos:[0,0,0],flex:4}}),quadril_d:{flex:24,abd:4,rot:0},joelho_d:{flex:36},tornozelo_d:{flex:8},quadril_e:{flex:0,abd:4,rot:-4},joelho_e:{flex:4},tornozelo_e:{flex:0},ombro_d:{flex:6,abd:10,rot:0},cotovelo_d:{flex:15},ombro_e:{flex:42,abd:10,rot:0},cotovelo_e:{flex:45},antebraco_e:{pron:0}},b:{...STAND({pelve:{pos:[0,0,0],flex:4}}),quadril_d:{flex:-8,abd:4,rot:0},joelho_d:{flex:110},tornozelo_d:{flex:-10},quadril_e:{flex:0,abd:4,rot:-4},joelho_e:{flex:4},tornozelo_e:{flex:0},ombro_d:{flex:6,abd:10,rot:0},cotovelo_d:{flex:15},ombro_e:{flex:42,abd:10,rot:0},cotovelo_e:{flex:45},antebraco_e:{pron:0}},err:{b:{pelve:{pos:[0,0,0],flex:14},quadril_d:{flex:22,abd:4,rot:0},joelho_d:{flex:80},tornozelo_d:{flex:0}}}},"p.pe,l.un":{lSide:null,umPe:"e"},"l.un":{lSide:"leg",umPe:"d"}},
      a:{pelve:{pos:[0,0,0],flex:-12},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:6}),...both("joelho",{flex:4}),...both("tornozelo",{flex:8}),...both("ombro",{flex:22,abd:22}),...both("cotovelo",{flex:30}),...both("antebraco",{pron:30})},
      b:{pelve:{pos:[0,0,0],flex:-12},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:6}),...both("joelho",{flex:100}),...both("tornozelo",{flex:8}),...both("ombro",{flex:22,abd:22}),...both("cotovelo",{flex:30}),...both("antebraco",{pron:30})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.5,0]],cam:[62,0.6,1.2,0.25],con:1,err:{b:{...both("joelho",{flex:50})}}},
    /* 45° leg press: back on the reclined pad, feet flat on the sled; the sled runs down its rails toward the chest */
    legpress:{setup:"legpress",hands:"fk",eq:["legpress"],pegada:0.85,
      vars:{"e.ho":{railV:[0,0,1],cam:[100,0.85,1.5,0.3],a:{pelve:{pos:[0,0,0],flex:-22},...both("quadril",{flex:80,abd:10}),...both("joelho",{flex:10})},b:{pelve:{pos:[0,0,0],flex:-22},...both("quadril",{flex:122,abd:14}),...both("joelho",{flex:104})}},"pe.al":{peS:0.12,travK:0.9},"pe.bx":{peS:-0.12,travK:0.92},"pe.ab":{a:{...both("quadril",{flex:74,abd:24,rot:-12}),...both("joelho",{flex:10})},b:{...both("quadril",{flex:118,abd:30,rot:-16}),...both("joelho",{flex:100})}},"l.un":{lSide:"leg",umPe:"d",restE:{quadril_e:{flex:48,abd:16,rot:0},joelho_e:{flex:112},tornozelo_e:{flex:-15}}}},
      a:{pelve:{pos:[0,0,0],flex:-58},coluna:{flex:0},cervical:{flex:10},...both("quadril",{flex:74,abd:10}),...both("joelho",{flex:10}),...both("ombro",{flex:30,abd:30}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:30})},
      b:{pelve:{pos:[0,0,0],flex:-58},coluna:{flex:0},cervical:{flex:10},...both("quadril",{flex:118,abd:14}),...both("joelho",{flex:100}),...both("ombro",{flex:30,abd:30}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:30})},
      t:[[0.5,0],[1.4,1],[0.3,1],[1.1,0]],cam:[112,0.8,1.45,0.3],errCam:[205,0.85,1.15,0.35,1.25],con:0,err:{joelho:22}},
    /* 0.98: face pull — rope at face height, pulled to the face with the elbows high and the upper arms turning out */
    facepull:{setup:"pe",feet:{giro:6},hands:"fk",holds:"corda",rope:"frente",eq:["polia_face"],pegada:1,
      vars:{"e.el":{holds:null,rope:null,eq:["elastico"],el:"poste",pz:0.85},"p.se":{setup:"inclinado",seat:0.47,eq:["assento","polia_face"],cam:[125,0.95,1.55,0.35],a:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:16}),...both("joelho",{flex:88})},b:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:16}),...both("joelho",{flex:88})}},"e.el,p.se":{eq:["assento","elastico"]}},
      a:{...STAND({pelve:{pos:[0,-0.012,0.02],flex:-4}}),cervical:{flex:-4},...both("ombro",{flex:84,abd:12,rot:0}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,-0.012,0.02],flex:-4}}),cervical:{flex:-4},...both("ombro",{flex:22,abd:84,rot:-62}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.4,0]],cam:[125,1.25,1.6,0.5],con:1,err:{b:{...both("ombro",{flex:-10,abd:30,rot:0}),...both("cotovelo",{flex:110})}}},
    /* cable crossover from the high pulleys: arms open wide, then the hands meet in front of the lower chest (elbows stay soft) */
    crossover:{setup:"pe",feet:{giro:6,wide:0.04},hands:"fk",holds:"alcas",eq:["polia_dupla"],pegada:1,
      vars:{"h.me":{py:1.32,px:1.05,pz:-0.25,a:{pelve:{pos:[0,-0.015,0],flex:8},coluna:{flex:2},cervical:{flex:-4},...both("ombro",{flex:10,abd:82,rot:0}),...both("antebraco",{pron:0})},b:{pelve:{pos:[0,-0.015,0],flex:8},coluna:{flex:2},cervical:{flex:-4},...both("ombro",{flex:78,abd:-4,rot:12}),...both("antebraco",{pron:0})},err:{b:{...both("ombro",{flex:48,abd:24,rot:12}),...both("cotovelo",{flex:92})}}},"h.ba":{py:0.28,px:1.05,pz:-0.2,a:{pelve:{pos:[0,-0.015,0],flex:6},coluna:{flex:2},cervical:{flex:-4},...both("ombro",{flex:-8,abd:34,rot:0}),...both("cotovelo",{flex:18}),...both("antebraco",{pron:-30})},b:{pelve:{pos:[0,-0.015,0],flex:6},coluna:{flex:2},cervical:{flex:-4},...both("ombro",{flex:104,abd:-6,rot:16}),...both("cotovelo",{flex:22}),...both("antebraco",{pron:-30})},err:{b:{...both("ombro",{flex:66,abd:24,rot:16}),...both("cotovelo",{flex:92})}}},"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{...STAND({pelve:{pos:[0,-0.02,0],flex:16}}),coluna:{flex:4},cervical:{flex:-12},...both("ombro",{flex:22,abd:84,rot:10}),...both("cotovelo",{flex:22}),...both("antebraco",{pron:20})},
      b:{...STAND({pelve:{pos:[0,-0.02,0],flex:16}}),coluna:{flex:4},cervical:{flex:-12},...both("ombro",{flex:52,abd:-6,rot:22}),...both("cotovelo",{flex:22}),...both("antebraco",{pron:20})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.4,0]],cam:[24,1.15,1.35,0],con:1,err:{b:{...both("ombro",{flex:20,abd:24,rot:22}),...both("cotovelo",{flex:92})}}},
    /* dips on parallel bars, upright: from straight arms down until the upper arms are about level, and back up */
    mergulho:{vars:{"e.ma":{setup:"maquina",seat:0.5,hands:"fk",bar:null,eq:["maq"],gx:null,pegada:1,maq:{kind:"mergulho",pv:[0.12,-0.1,0.4],stack:-0.7,back:0.85},cam:[60,1.0,1.6,0.1],a:SEATM({...both("ombro",{flex:-6,abd:14,rot:10}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})}),b:SEATM({...both("ombro",{flex:-40,abd:18,rot:10}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:0})})},"p.fr":{a:{pelve:{pos:[0,0,0],flex:22},...both("quadril",{flex:30,abd:4}),...both("joelho",{flex:85})},b:{pelve:{pos:[0,0,0],flex:30},...both("quadril",{flex:32,abd:4}),...both("joelho",{flex:86}),...both("ombro",{flex:-44,abd:22,rot:10})}},"e.bc":{setup:"mergulho_bc",hands:"chao",bar:null,gx:[0,0],eq:["banco_bc"],cam:[65,0.48,1.35,0.2],a:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:50,abd:6}),...both("joelho",{flex:4}),...both("tornozelo",{flex:0}),...both("ombro",{flex:-22,abd:18,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:70})},b:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:50,abd:6}),...both("joelho",{flex:4}),...both("tornozelo",{flex:0}),...both("ombro",{flex:-54,abd:22,rot:0}),...both("cotovelo",{flex:96}),...both("antebraco",{pron:70})},err:{b:{...both("ombro",{flex:-38,abd:34,rot:-10}),...both("cotovelo",{flex:60})}}}},setup:"paralelas",hands:"bar",bar:"paralela",gx:[0.25,0.23],eq:["paralelas"],
      a:{pelve:{pos:[0,0,0],flex:4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:12,abd:4}),...both("joelho",{flex:75}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:-6,abd:14,rot:10}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:14},coluna:{flex:2},cervical:{flex:-6},...both("quadril",{flex:16,abd:4}),...both("joelho",{flex:78}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:-40,abd:18,rot:10}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.3,1],[0.25,1],[1.0,0]],cam:[62,1.2,1.35,0],con:0,err:{half:0.55}},
    /* preacher (Scott) curl: seated, the back of the upper arms on a 45° pad; only the elbows move */
    scott:{setup:"inclinado",seat:0.52,hands:"fk",holds:"bar",barra:"curta",eq:["scott"],
      vars:{"e.ma":{holds:null,barra:null,eq:["scott","maq"],pegada:1,maq:{kind:"scott",pv:[0.09,-0.21,-0.22],stack:0.95,seat:false}},"e.ma,l.un":{holds:null,barra:null},"e.ma,g.ne":{holds:null,barra:null},"e.ha":{holds:"db",barra:null,a:{...both("ombro",{flex:48,abd:16,rot:0})},b:{...both("ombro",{flex:48,abd:16,rot:0})}},"e.po":{barra:"cabo",eq:["scott","polia_chao"],pd:0.85},"e.po,g.ne":{holds:"corda",barra:null,pegada:1},"e.po,l.un":{lSide:"arm",um:"d",holds:"alcas",barra:null,pegada:1,eq:["scott","polia_chao"],pd:0.85,restE:REST_E_SEAT},"g.pr":{a:{...both("antebraco",{pron:72})},b:{...both("antebraco",{pron:72})}},"g.ne":{holds:"db",barra:null,a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}},"w.fe":{a:{...both("ombro",{flex:48,abd:3,rot:0})},b:{...both("ombro",{flex:48,abd:3,rot:0})}},"w.ab":{a:{...both("ombro",{flex:48,abd:18,rot:0})},b:{...both("ombro",{flex:48,abd:18,rot:0})}},"l.un":{lSide:"arm",um:"d",restE:REST_E_SEAT},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,0,0],flex:14},coluna:{flex:8},cervical:{flex:-14},...both("quadril",{flex:80,abd:10}),...both("joelho",{flex:85}),...both("ombro",{flex:48,abd:10,rot:0}),...both("cotovelo",{flex:16}),...both("antebraco",{pron:-72})},
      b:{pelve:{pos:[0,0,0],flex:14},coluna:{flex:8},cervical:{flex:-14},...both("quadril",{flex:80,abd:10}),...both("joelho",{flex:85}),...both("ombro",{flex:48,abd:10,rot:0}),...both("cotovelo",{flex:122}),...both("antebraco",{pron:-72})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.8,0]],cam:[64,1.0,1.1,0.15],con:1,err:{a:{...both("cotovelo",{flex:62})}}},
    /* 1.07: shrug — standing with the bar hanging at the thighs, arms straight; only the shoulder girdle rises (clavicle
       elevation). Mistake: bending the elbows (it turns into an upright row) */
    encolh:{setup:"pe",feet:{giro:8},hands:"fk",holds:"bar",
      vars:{"e.ma":{holds:null,eq:["maq"],pegada:1,maq:{kind:"encolh",pv:[0.13,-0.72,0.38],stack:-0.62,seat:false},a:{...both("ombro",{flex:4,abd:14}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:4,abd:14}),...both("antebraco",{pron:0})}},"e.ha":{holds:"db",a:{...both("ombro",{flex:10,abd:20}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:10,abd:20}),...both("antebraco",{pron:0})}},"e.hx":{holds:"hx",hands:"bar",bar:"pend",gd:"Z",gx:[0.31,0.29],a:{...both("ombro",{flex:4,abd:14}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:4,abd:14}),...both("antebraco",{pron:0})}},"e.sm":{eq:["smith"]},"e.po":{barra:"cabo",eq:["polia_chao"],pd:0.55}},
      a:{...STAND(),...both("cla",{elev:0}),...both("ombro",{flex:14,abd:5}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:72})},
      b:{...STAND(),...both("cla",{elev:30}),...both("ombro",{flex:14,abd:5}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:72})},
      t:[[0.5,0],[0.7,1],[0.6,1],[1.0,0]],cam:[20,1.32,0.75,0],con:1,err:{b:{...both("cotovelo",{flex:45}),...both("ombro",{flex:6,abd:22})}}},
    /* 1.07: overhead cable triceps extension, standing with the back to a low pulley, rope behind the head; the upper
       arms stay up beside the head and only the elbows open. Mistake: elbows flaring out */
    frances:{setup:"pe",feet:{giro:6},hands:"fk",holds:"corda",rope:"tras",eq:["polia_tras"],pegada:1,
      vars:{"e.ha":{holds:"db",dbCen:"Y",rope:null,eq:[],a:{...both("ombro",{flex:158,abd:12,rot:0}),...both("cotovelo",{flex:132}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:160,abd:10,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})}},"e.ha,l.al":{lSide:"arm",dbCen:null,holds:"db",rope:null,eq:[],a:{...both("ombro",{flex:158,abd:12,rot:0}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:160,abd:10,rot:0}),...both("antebraco",{pron:0})}},"e.ha,l.al,p.se":{eq:["assento"]},"e.ha,l.un":{lSide:"arm",um:"d",dbCen:null,holds:"db",rope:null,eq:[],restE:REST_E_HANG,a:{ombro_d:{flex:158,abd:12,rot:0},antebraco_d:{pron:0}},b:{ombro_d:{flex:160,abd:10,rot:0},antebraco_d:{pron:0}}},"e.bw":{holds:"bar",barra:"curta",rope:null,pegada:null,eq:[],a:{...both("ombro",{flex:156,abd:12,rot:0}),...both("cotovelo",{flex:130}),...both("antebraco",{pron:72})},b:{...both("ombro",{flex:160,abd:12,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:72})}},"p.se":{setup:"inclinado",seat:0.47,eq:["assento","polia_tras"],py:0.75,pz:-0.85,cam:[72,0.95,1.55,-0.05],a:{pelve:{pos:[0,0,0],flex:2},coluna:{flex:0},cervical:{flex:6},...both("quadril",{flex:88,abd:16}),...both("joelho",{flex:88})},b:{pelve:{pos:[0,0,0],flex:2},coluna:{flex:0},cervical:{flex:6},...both("quadril",{flex:88,abd:16}),...both("joelho",{flex:88})}},"e.ha,p.se":{eq:["assento"]},"e.bw,p.se":{eq:["assento"]},"l.un":{lSide:"arm",holds:"alcas",rope:null,pegada:1,um:"d",restE:REST_E_HANG,a:{ombro_d:{flex:158,abd:14,rot:12},antebraco_d:{pron:0}},b:{ombro_d:{flex:160,abd:12,rot:12},antebraco_d:{pron:0}}},"l.al":{lSide:"arm",holds:"alcas",rope:null,eq:["polia_dupla"],px:0.75,py:0.95,pz:-0.85,pegada:1},"l.al,p.se":{eq:["assento","polia_dupla"],py:0.75}},
      a:{...STAND({pelve:{pos:[0,-0.012,0.01],flex:12}}),coluna:{flex:4},cervical:{flex:8},...both("ombro",{flex:158,abd:14,rot:12}),...both("cotovelo",{flex:132}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,-0.012,0.01],flex:12}}),coluna:{flex:4},cervical:{flex:8},...both("ombro",{flex:160,abd:12,rot:12}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[0.9,1],[0.5,1],[1.5,0]],cam:[72,1.35,1.4,0],con:1,err:{a:{...both("ombro",{flex:150,abd:46,rot:12})},b:{...both("ombro",{flex:152,abd:44,rot:12})}}},
    /* 1.07: concentration curl — seated at the end of a flat bench, legs apart, leaning forward; the right elbow rests on
       the inside of the right thigh, the upper arm hangs straight down and only the forearm moves. Mistake: the shoulder
       swings and lifts the elbow off the thigh */
    concentrada:{setup:"inclinado",seat:0.445,hands:"fk",holds:"db",um:"d",dbS:0.8,eq:["assento"],
      vars:{"e.po":{holds:"alcas",dbS:null,eq:["assento","polia_chao"],pd:0.75,pegada:1}},
      a:{pelve:{pos:[0,0,0],flex:36},coluna:{flex:46},cervical:{flex:-18},...both("quadril",{flex:122,abd:38}),...both("joelho",{flex:85}),cla_d:{elev:-10},cla_e:{elev:0},ombro_d:{flex:40,abd:-4,rot:20},cotovelo_d:{flex:45},antebraco_d:{pron:-80},ombro_e:{flex:62,abd:12,rot:0},cotovelo_e:{flex:30},antebraco_e:{pron:20}},
      b:{pelve:{pos:[0,0,0],flex:36},coluna:{flex:46},cervical:{flex:-18},...both("quadril",{flex:122,abd:38}),...both("joelho",{flex:85}),cla_d:{elev:-10},cla_e:{elev:0},ombro_d:{flex:40,abd:-4,rot:20},cotovelo_d:{flex:135},antebraco_d:{pron:-80},ombro_e:{flex:62,abd:12,rot:0},cotovelo_e:{flex:30},antebraco_e:{pron:20}},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.8,0]],cam:[40,0.8,1.1,0.1],con:1,err:{b:{ombro_d:{flex:58,abd:-4,rot:20},cotovelo_d:{flex:112},pelve:{pos:[0,0,0],flex:26}}}},
    /* 1.08: good morning — bar on the back as in the squat, knees soft; the hips go back and the trunk tips forward
       with a straight back to near parallel. Mistake: rounding the back */
    bomdia:{setup:"pe",feet:{giro:8},hands:"bar",bar:"costas",gx:[0.34,0.31],
      vars:{"e.sm":{eq:["smith"]},"e.el":{hands:"fk",bar:null,eq:["elastico"],el:"pe",pegada:1,a:{...both("ombro",{flex:52,abd:14,rot:20}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:52,abd:14,rot:20}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:0})}}},
      a:{pelve:{pos:[0,-0.03,-0.01],flex:2},coluna:{flex:-3},cervical:{flex:0},...both("quadril",{abd:8,rot:-8}),...ARMS_SQ},
      b:{pelve:{pos:[0,-0.07,-0.19],flex:76},coluna:{flex:-2},cervical:{flex:-22},...both("quadril",{abd:8,rot:-8}),...ARMS_SQ},
      ease:{"pelve.pos":u=>[u,Math.pow(u,0.8),Math.pow(u,0.85)]},
      t:[[0.7,0],[2.2,1],[0.3,1],[1.3,0]],cam:[40,0.8,1.25,0],con:0,err:{b:{coluna:{flex:34},cervical:{flex:-30}}}},
    /* 1.08: triceps kickback, both arms — trunk leaning forward with no support, upper arms held back beside the trunk
       (a bit above it); only the elbows open. Mistake: the elbows drop and the arm swings */
    coice:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      vars:{"e.po":{holds:"alcas",eq:["polia_dupla"],px:1.2,py:0.75,pz:0.85,pegada:1},"e.po,l.un":{lSide:"arm",um:"d",holds:"alcas",eq:["polia_chao"],pd:0.75,px:null,py:null,pz:null,pegada:1,restE:{ombro_e:{flex:64,abd:12,rot:0},cotovelo_e:{flex:12},antebraco_e:{pron:0}}},"l.un":{lSide:"arm",um:"d",restE:{ombro_e:{flex:64,abd:12,rot:0},cotovelo_e:{flex:12},antebraco_e:{pron:0}}},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,-0.06,-0.16],flex:66},coluna:{flex:2},cervical:{flex:-22},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:-34,abd:23,rot:0}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,-0.06,-0.16],flex:66},coluna:{flex:2},cervical:{flex:-22},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:-36,abd:22,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[0.8,1],[0.7,1],[1.4,0]],cam:[72,0.85,1.15,0],con:1,err:{a:{...both("ombro",{flex:30,abd:20,rot:0})}}},
    /* 1.08: incline curl — reclined on a 45° bench, arms hanging straight down behind the trunk, palms forward; the
       upper arms stay vertical and only the forearms move. Mistake: the elbows come forward */
    rinclinada:{setup:"inclinado",inc:45,hands:"fk",holds:"db",eq:["banco_inc"],
      vars:{"e.po":{setup:"pe",feet:{giro:6},holds:"alcas",eq:["polia_dupla"],px:1.15,py:0.18,pz:-0.65,pegada:1,a:{...STAND(),...both("ombro",{flex:-24,abd:16,rot:-10}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:-75})},b:{...STAND(),...both("ombro",{flex:-22,abd:22,rot:-12}),...both("cotovelo",{flex:122}),...both("antebraco",{pron:-65})},err:{b:{...both("ombro",{flex:16,abd:22,rot:-12})}}},"e.po,l.un":{lSide:"arm",um:"d",eq:["polia_chao"],pd:-0.75,px:null,py:null,pz:null,restE:REST_E_HANG},"l.un":{lSide:"arm",um:"d",restE:{ombro_e:{flex:-40,abd:22,rot:-10},cotovelo_e:{flex:8},antebraco_e:{pron:-75}}},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,0,0],flex:-45},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:50,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:-42,abd:22,rot:-10}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:-75})},
      b:{pelve:{pos:[0,0,0],flex:-45},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:50,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:-38,abd:30,rot:-12}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-62})},
      t:[[0.5,0],[1.0,1],[0.4,1],[2.2,0]],cam:[70,0.85,1.25,-0.1],con:1,err:{b:{...both("ombro",{flex:20,abd:30,rot:-12})}}},
    /* 1.09: Pendlay row — trunk parallel to the floor, the bar starts dead on the floor every rep and is pulled to the
       lower belly; the trunk does not rise. Mistake: the trunk comes up to help (it turns into a bent-over row) */
    pendlay:{setup:"pe",feet:{giro:8},hands:"bar",bar:"remo",floor:true,legs:true,gx:[0.27,0.24],
      a:{pelve:{pos:[0,-0.13,-0.22],flex:84},coluna:{flex:2},cervical:{flex:-30},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:88,abd:8}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:70})},
      b:{pelve:{pos:[0,-0.13,-0.22],flex:84},coluna:{flex:0},cervical:{flex:-30},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:-10,abd:30,rot:10}),...both("cotovelo",{flex:105}),...both("antebraco",{pron:70})},
      t:[[0.5,0],[0.7,1],[0.25,1],[1.0,0]],cam:[65,0.7,1.12,0],con:1,err:{b:{pelve:{pos:[0,-0.08,-0.13],flex:50},coluna:{flex:-4}}}},
    /* 1.09: rack pull — a deadlift from blocks: the bar starts just below the knees, hips and shoulders rise together to
       standing. Mistake: leaning back at the top */
    rackpull:{setup:"pe",feet:{giro:8},hands:"bar",bar:"pend",legs:true,gx:[0.24,0.22],eq:["blocos"],
      vars:{"e.hx":{holds:"hx",gd:"Z",gx:[0.31,0.29],a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}}},
      a:{pelve:{pos:[0,-0.07,-0.2],flex:52},coluna:{flex:0},cervical:{flex:-16},...both("quadril",{abd:8,rot:-8}),...both("ombro",{flex:46,abd:4}),...both("cotovelo",{flex:0}),...both("antebraco",{pron:70})},
      b:{pelve:{pos:[0,-0.012,0],flex:-2},coluna:{flex:-2},cervical:{flex:0},...both("quadril",{abd:8,rot:-8}),...both("ombro",{flex:4,abd:4}),...both("cotovelo",{flex:0}),...both("antebraco",{pron:70})},
      t:[[0.6,0],[1.1,1],[0.5,1],[1.5,0]],cam:[60,0.75,1.15,0],con:1,err:{b:{pelve:{pos:[0,-0.012,0.03],flex:-14},coluna:{flex:-18},cervical:{flex:8}}}},
    /* 1.09: drag curl — the elbows go back as the bar comes up, so the bar slides up the front of the body.
       Mistake: the elbows come forward (it turns into a normal curl) */
    drag:{setup:"pe",feet:{giro:6},hands:"fk",holds:"bar",
      vars:{"e.bw":{barra:"curta"}},
      a:{...STAND(),...both("ombro",{flex:3,abd:8}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:-72})},
      b:{...STAND(),...both("ombro",{flex:-34,abd:16}),...both("cotovelo",{flex:112}),...both("antebraco",{pron:-72})},
      t:[[0.5,0],[1.0,1],[0.4,1],[2.0,0]],cam:[45,0.95,1.05,0],con:1,err:{b:{...both("ombro",{flex:20,abd:8}),...both("cotovelo",{flex:136})}}},
    /* 1.11: 21s — the barbell curl in three parts shown once each: bottom half (straight arms → 90°), top half (90° → top),
       full range. Same poses as the curl, only the timeline changes */
    r21:{setup:"pe",feet:{giro:6},hands:"fk",holds:"bar",
      vars:{"e.bw":{barra:"curta"},"e.ha":{holds:"db",a:{...both("ombro",{flex:4,abd:18,rot:-6}),...both("antebraco",{pron:-75})},b:{...both("ombro",{flex:14,abd:16,rot:-6}),...both("antebraco",{pron:-75})}}},
      a:{...STAND(),...both("ombro",{flex:4,abd:8}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:-72})},
      b:{...STAND(),...both("ombro",{flex:16,abd:8}),...both("cotovelo",{flex:138}),...both("antebraco",{pron:-72})},
      t:[[0.4,0],[0.7,0.5],[0.6,0],[0.6,0.5],[0.6,1],[0.6,0.5],[0.7,0],[1.0,1],[1.6,0]],cam:[40,0.95,1.05,0],con:[0.5,1],err:{b:{pelve:{pos:[0,-0.012,0],flex:-8},coluna:{flex:-14},...both("ombro",{flex:42,abd:8})}}},
    /* 1.11: dumbbell side bend — one dumbbell in the right hand, the left hand on the waist; the trunk bends down to the
       dumbbell side and comes back a little past the middle (the other side's obliques). Mistake: leaning forward */
    sidebend:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",um:"d",
      vars:{"e.po":{holds:"alcas",pegada:1,eq:["polia_lado"],lado:-1,ph:0.15}},
      a:{...STAND(),toracica:{incl:SB*0.6},lombar:{incl:SB*0.4},cervical:{flex:0,incl:-SB*0.45},ombro_d:{flex:0,abd:42},cotovelo_d:{flex:4},antebraco_d:{pron:0},ombro_e:{flex:-15,abd:33,rot:60},cotovelo_e:{flex:100},antebraco_e:{pron:0}},
      b:{...STAND(),toracica:{incl:-SB/2*0.6},lombar:{incl:-SB/2*0.4},cervical:{flex:0,incl:SB/2*0.45},ombro_d:{flex:0,abd:14},cotovelo_d:{flex:4},antebraco_d:{pron:0},ombro_e:{flex:-15,abd:43,rot:60},cotovelo_e:{flex:100},antebraco_e:{pron:0}},
      t:[[0.5,0],[1.2,1],[0.4,1],[1.5,0]],cam:[0,0.95,1.1,0],errCam:[60,0.95,1.1,0],con:1,err:{a:{toracica:{incl:SB*0.6},lombar:{incl:SB*0.4},coluna:{flex:26}},b:{toracica:{incl:-SB/2*0.6},lombar:{incl:-SB/2*0.4},coluna:{flex:26}}}},
    /* 1.13: straight-arm pulldown at the high pulley, standing, trunk leaning ~25°: the arms go in an arc from overhead
       to the thighs with the elbows a little bent and still. pulldown = straight bar, pullover = rope (same move).
       Mistake: bending the elbows (it turns into a row/pulldown) */
    pulldown:{setup:"pe",feet:{giro:6},hands:"fk",holds:"bar",barra:"lat",gx:[0.3,0.28],eq:["polia_alta"],pz:0.3,
      vars:{"e.el":{holds:null,barra:null,pegada:1,eq:["elastico"],el:"poste",py:2.05,pz:0.55},"e.el,g.co":{holds:null,barra:null},"e.el,l.un":{holds:null,barra:null},"g.co":{holds:"corda",barra:null,pegada:1,a:{...both("ombro",{flex:115,abd:10,rot:0}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:14,abd:12,rot:0}),...both("antebraco",{pron:0})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}},"w.fe":{a:{...both("ombro",{flex:115,abd:4,rot:0})},b:{...both("ombro",{flex:14,abd:4,rot:0})}},"w.ab":{a:{...both("ombro",{flex:112,abd:22,rot:0})},b:{...both("ombro",{flex:12,abd:22,rot:0})}},"l.un":{lSide:"arm",holds:"alcas",barra:null,pegada:1,um:"d",restE:REST_E_HANG,a:{ombro_d:{flex:115,abd:12,rot:0},antebraco_d:{pron:0}},b:{ombro_d:{flex:14,abd:12,rot:0},antebraco_d:{pron:0}}}},
      a:{...STAND({pelve:{pos:[0,-0.03,-0.04],flex:24}}),coluna:{flex:6},cervical:{flex:-14},...both("ombro",{flex:115,abd:12,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:60})},
      b:{...STAND({pelve:{pos:[0,-0.03,-0.04],flex:24}}),coluna:{flex:6},cervical:{flex:-14},...both("ombro",{flex:14,abd:12,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:60})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.5,0]],cam:[62,1.15,1.3,0.15],con:1,err:{b:{...both("ombro",{flex:24,abd:30,rot:0}),...both("cotovelo",{flex:95})}}},
    pullover:{setup:"pe",feet:{giro:6},hands:"fk",holds:"corda",eq:["polia_alta"],pegada:1,pz:0.3,
      vars:{"e.ma":{setup:"maquina",seat:0.5,holds:null,eq:["maq"],pz:null,maq:{kind:"pullover",pv:[0.1,0.0,0.0],stack:-0.7,back:0.85},cam:[62,1.1,1.6,0.1],a:SEATM({...both("ombro",{flex:165,abd:12,rot:0}),...both("cotovelo",{flex:80}),...both("antebraco",{pron:0})}),b:SEATM({...both("ombro",{flex:30,abd:14,rot:0}),...both("cotovelo",{flex:80}),...both("antebraco",{pron:0})}),err:{b:SEATM({lombar:{flex:-16},...both("ombro",{flex:30,abd:14,rot:0}),...both("cotovelo",{flex:125}),...both("antebraco",{pron:0})})}},"e.ha":{setup:"deitado",holds:"db",dbCen:"Y",eq:["banco"],pz:null,pegada:null,a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:160,abd:10,rot:0}),...both("cotovelo",{flex:16}),...both("antebraco",{pron:0})},b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:80,abd:10,rot:0}),...both("cotovelo",{flex:16}),...both("antebraco",{pron:0})},cam:[68,0.68,1.4,-0.3]},"g.ba":{holds:"bar",barra:"lat",pegada:null,a:{...both("antebraco",{pron:60})},b:{...both("ombro",{flex:34,abd:12,rot:0}),...both("cotovelo",{flex:18}),...both("antebraco",{pron:60})}}},
      a:{...STAND({pelve:{pos:[0,-0.03,-0.04],flex:24}}),coluna:{flex:6},cervical:{flex:-14},...both("ombro",{flex:140,abd:12,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,-0.03,-0.04],flex:24}}),coluna:{flex:6},cervical:{flex:-14},...both("ombro",{flex:14,abd:14,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.5,0]],cam:[62,1.15,1.3,0.15],con:1,err:{b:{...both("ombro",{flex:24,abd:30,rot:0}),...both("cotovelo",{flex:95})}}},
    /* 1.13: high-cable curl (double biceps) between two high pulleys — arms out at shoulder height, palms up; only the
       elbows bend, the hands come toward the ears. Mistake: the elbows drop */
    roscaalta:{setup:"pe",feet:{giro:6,wide:0.04},hands:"fk",holds:"alcas",eq:["polia_dupla"],pegada:1,
      vars:{"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{...STAND(),cervical:{flex:-4},...both("ombro",{flex:4,abd:88,rot:-75}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:-80})},
      b:{...STAND(),cervical:{flex:-4},...both("ombro",{flex:4,abd:88,rot:-75}),...both("cotovelo",{flex:125}),...both("antebraco",{pron:-80})},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.4,0]],cam:[10,1.25,1.4,0],con:1,err:{b:{...both("ombro",{flex:10,abd:55,rot:-75})}}},
    /* 1.14: farmer walk — a heavy dumbbell in each hand at the sides, upright, short steps (walking in place: one foot steps,
       the other comes through). Mistake: the shoulders rounding forward */
    farmer:{setup:"andando",hands:"db",db:"hang",passo:0.5,D:0.04,sw:0.9,pmax:25,
      vars:{"e.kb":{holds:"kb",kbs:true},"e.hx":{hands:"bar",bar:"pend",db:null,holds:"hx",gd:"Z",gx:[0.31,0.29]},"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG}},
      a:{...STAND(),coluna:{flex:0},cervical:{flex:0},...both("cla",{elev:-4}),...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      b:{...STAND(),coluna:{flex:0},cervical:{flex:0},...both("cla",{elev:-4}),...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      t:[[0,0],[0.6,0.25],[0.6,0.5],[0.6,0.75],[0.6,1]],cam:[60,0.95,1.25,0],con:0,err:{a:{toracica:{flex:24},cervical:{flex:-14},...both("cla",{prot:25})},b:{toracica:{flex:24},cervical:{flex:-14},...both("cla",{prot:25})}}},
    /* 1.15: push-up plus — high plank, arms straight the whole time; the shoulder blades squeeze together (chest sinks a little)
       then push apart (upper back rounds up). Mistake: the hips sag */
    pushplus:{setup:"flexao",hands:"chao",fixo:true,gx:[0,0],
      a:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:84,abd:24,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:30}),...both("cla",{prot:-15}),toracica:{flex:-4}},
      b:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:84,abd:24,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:30}),...both("cla",{prot:28}),toracica:{flex:10}},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.0,0]],cam:[62,0.4,1.2,0.22],con:1,err:{a:{lombar:{flex:-15},...both("quadril",{flex:-7,abd:4})},b:{lombar:{flex:-15},...both("quadril",{flex:-7,abd:4})}}},
    /* 1.15: plank with protraction — forearm plank, the shoulder blades push apart and come back. Mistake: the hips sag */
    prancprot:{setup:"flexao",hands:"chao",antebraco:true,gx:[0,0],
      a:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:88}),...both("antebraco",{pron:40}),...both("cla",{prot:-12}),toracica:{flex:-3}},
      b:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:88}),...both("antebraco",{pron:40}),...both("cla",{prot:26}),toracica:{flex:9}},
      t:[[0.5,0],[0.9,1],[0.6,1],[1.0,0]],cam:[62,0.3,1.15,0.2],con:1,err:{a:{lombar:{flex:-15},...both("quadril",{flex:-7,abd:4})},b:{lombar:{flex:-15},...both("quadril",{flex:-7,abd:4})}}},
    /* 1.15: scaption above 120° — light dumbbells, thumbs up, the arms rise in the scapular plane (~30° forward) to ~150°.
       Mistake: shrugging */
    scaption:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",dbS:0.8,
      a:{...STAND(),...both("ombro",{flex:8,abd:22,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{...STAND(),...both("ombro",{flex:160,abd:38,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      /* abduction bulges in the middle so the arm stays ~30° forward of the side (scapular plane) all the way up: elevation 65°, 91°, 111°, 142° at u = ¼, ½, ¾, 1 */
      ease:{"ombro_d.abd":u=>u+2*Math.sin(Math.PI*u),"ombro_e.abd":u=>u+2*Math.sin(Math.PI*u)},
      t:[[0.5,0],[1.2,1],[0.4,1],[1.6,0]],cam:[30,1.15,1.45,0],con:1,err:{b:{...both("cla",{elev:30}),...both("ombro",{flex:160,abd:38,rot:0})}}},
    /* 1.15: serratus punch — lying on a flat bench, one dumbbell straight up over the shoulder; only the shoulder blade moves:
       the dumbbell goes up a few cm (protraction) and back. Mistake: bending the elbow */
    socoserr:{setup:"deitado",hands:"fk",holds:"db",um:"d",eq:["banco"],
      vars:{"e.po":{setup:"pe",feet:{giro:6},um:"d",holds:"alcas",eq:["polia_tras"],py:1.3,pz:-0.75,pegada:1,a:{...STAND(),ombro_d:{flex:84,abd:4,rot:0},cotovelo_d:{flex:4},antebraco_d:{pron:60},cla_d:{prot:-12},ombro_e:{flex:0,abd:10,rot:0},cotovelo_e:{flex:8},antebraco_e:{pron:0}},b:{...STAND(),ombro_d:{flex:84,abd:4,rot:0},cotovelo_d:{flex:4},antebraco_d:{pron:60},cla_d:{prot:30},ombro_e:{flex:0,abd:10,rot:0},cotovelo_e:{flex:8},antebraco_e:{pron:0}},cam:[60,1.1,1.3,0]}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,ombro_d:{flex:90,abd:4,rot:0},cotovelo_d:{flex:3},antebraco_d:{pron:60},cla_d:{prot:-12},ombro_e:{flex:0,abd:12,rot:0},cotovelo_e:{flex:8},antebraco_e:{pron:0}},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,ombro_d:{flex:90,abd:4,rot:0},cotovelo_d:{flex:3},antebraco_d:{pron:60},cla_d:{prot:30},ombro_e:{flex:0,abd:12,rot:0},cotovelo_e:{flex:8},antebraco_e:{pron:0}},
      t:[[0.5,0],[0.8,1],[0.6,1],[1.0,0]],cam:[80,0.7,1.2,-0.2],con:1,err:{b:{cotovelo_d:{flex:45},ombro_d:{flex:70,abd:4,rot:0}}}},
    /* 1.15: hanging leg raise — straight legs from the hang up to hip height, the lower back curls a little at the top.
       Mistake: swinging the body */
    elevpernas:{vars:{"e.ca":{setup:"paralelas",hands:"bar",bar:"paralela",cap:1.34,gx:[0.24,0.22],eq:["capitao"],rise:null,cam:[62,1.05,1.9,0],a:{pelve:{pos:[0,0,0],flex:0},coluna:{flex:0},cervical:{flex:0},...both("ombro",{flex:8,abd:10,rot:0}),...both("cotovelo",{flex:92}),...both("antebraco",{pron:0}),...both("cla",{elev:0}),...both("quadril",{flex:4,abd:3}),...both("joelho",{flex:6}),...both("tornozelo",{flex:-25})},b:{pelve:{pos:[0,0,0],flex:-6},coluna:{flex:0},lombar:{flex:10},cervical:{flex:0},...both("ombro",{flex:8,abd:10,rot:0}),...both("cotovelo",{flex:92}),...both("antebraco",{pron:0}),...both("cla",{elev:0}),...both("quadril",{flex:95,abd:3}),...both("joelho",{flex:4}),...both("tornozelo",{flex:-25})},err:{a:{pelve:{pos:[0,0,0],flex:-14},...both("quadril",{flex:-12,abd:3})},b:{pelve:{pos:[0,0,0],flex:-16},...both("quadril",{flex:60,abd:3}),...both("joelho",{flex:40})}}},"e.ch":{setup:"chao",hands:"fk",soltos:true,pegada:0.2,bar:null,gx:null,eq:[],rise:null,a:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:0},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("cla",{elev:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:2,abd:12,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80}),...both("quadril",{flex:4,abd:3}),...both("joelho",{flex:2})},b:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:0},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("cla",{elev:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:2,abd:12,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80}),...both("quadril",{flex:88,abd:3}),...both("joelho",{flex:2})},cam:[75,0.3,1.2,0],err:{a:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:0},lombar:{flex:-16},toracica:{flex:0},cervical:{flex:6},...both("cla",{elev:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:2,abd:12,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80}),...both("quadril",{flex:4,abd:3}),...both("joelho",{flex:2})},b:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:0},lombar:{flex:-16},toracica:{flex:0},cervical:{flex:6},...both("cla",{elev:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:2,abd:12,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80}),...both("quadril",{flex:88,abd:3}),...both("joelho",{flex:2})}}},"j.fl":{a:{...both("quadril",{flex:10,abd:3}),...both("joelho",{flex:30})},b:{...both("quadril",{flex:105,abd:3}),...both("joelho",{flex:100})}},"j.tb":{b:{pelve:{pos:[0,0,0],flex:-34},lombar:{flex:36},toracica:{flex:14},...both("quadril",{flex:150,abd:3}),...both("joelho",{flex:6}),...both("tornozelo",{flex:0})}}},setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.31,0.28],eq:["barra_fixa"],rise:0,
      a:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:0},...both("tornozelo",{flex:-25}),...both("cla",{elev:0}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60}),...both("quadril",{flex:2,abd:3}),...both("joelho",{flex:2})},
      b:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:0},...both("tornozelo",{flex:-25}),...both("cla",{elev:0}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60}),lombar:{flex:16},...both("quadril",{flex:92,abd:3}),...both("joelho",{flex:2})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.6,0]],cam:[62,1.3,1.45,0],con:1,err:{a:{pelve:{pos:[0,0,0],flex:-18},...both("quadril",{flex:-10,abd:3})}}},
    /* 1.15: L-sit on the parallel bars — straight arms, shoulders down, legs straight out at hip height; a hold.
       Mistake: the shoulders rise to the ears and the knees bend */
    /* 1.40: e.ba = hanging L-sit on the pull-up bar (the hanging leg raise's setup), legs held at hip height */
    lsit:{vars:{"e.ch":{parH:0.16,parado:true,eq:["paraletes"],cam:[62,0.45,1.5,0],err:{a:{...both("cla",{elev:24}),...both("quadril",{flex:81,abd:3}),...both("joelho",{flex:4})},b:{...both("cla",{elev:24}),...both("quadril",{flex:81,abd:3}),...both("joelho",{flex:4})}}},"e.ba":{setup:"pendurado",bar:"fixa",gx:[0.31,0.28],eq:["barra_fixa"],rise:0,cam:[62,1.3,1.45,0],a:{cervical:{flex:0},...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60}),...both("cla",{elev:0})},b:{cervical:{flex:0},...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60}),...both("cla",{elev:0})},err:{a:{...both("cla",{elev:0}),...both("quadril",{flex:55,abd:3}),...both("joelho",{flex:70})},b:{...both("cla",{elev:0}),...both("quadril",{flex:55,abd:3}),...both("joelho",{flex:70})}}}},
      setup:"paralelas",hands:"bar",bar:"paralela",gx:[0.25,0.23],eq:["paralelas"],
      a:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:4},cervical:{flex:-4},...both("tornozelo",{flex:-25}),...both("ombro",{flex:-6,abd:14,rot:10}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0}),...both("cla",{elev:-8}),...both("quadril",{flex:90,abd:3}),...both("joelho",{flex:0})},
      b:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:4},cervical:{flex:-4},...both("tornozelo",{flex:-25}),...both("ombro",{flex:-6,abd:14,rot:10}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0}),...both("cla",{elev:-8}),...both("quadril",{flex:90,abd:3}),...both("joelho",{flex:0})},
      t:[[3,0]],cam:[62,1.1,1.35,0],con:0,err:{a:{...both("cla",{elev:24}),...both("quadril",{flex:70,abd:3}),...both("joelho",{flex:60})},b:{...both("cla",{elev:24}),...both("quadril",{flex:70,abd:3}),...both("joelho",{flex:60})}}},
    /* 1.15: hollow hold — on the back, low back pressed down, shoulders and straight legs off the floor, arms overhead; a hold.
       Mistake: the low back arching off the floor */
    hollow:{vars:{"v.jo":{a:{...both("quadril",{flex:80,abd:2}),...both("joelho",{flex:95})},b:{...both("quadril",{flex:80,abd:2}),...both("joelho",{flex:95})}},"v.ba":{a:{pelve:{pos:[0,0.01,0],flex:-102}},b:{pelve:{pos:[0,0.01,0],flex:-76}},t:[[0.55,0],[0.55,1]],con:1}},setup:"chao",hands:"fk",soltos:true,pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:6},toracica:{flex:22},cervical:{flex:12},...both("quadril",{flex:28,abd:2}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:165,abd:8,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:6},toracica:{flex:22},cervical:{flex:12},...both("quadril",{flex:28,abd:2}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:165,abd:8,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      t:[[3,0]],cam:[75,0.3,1.2,0],con:0,err:{a:{lombar:{flex:-14}},b:{lombar:{flex:-14}}}},
    /* 1.15: dead bug — on the back, arms to the ceiling, hips and knees at 90°; the right leg and the left arm reach out
       (just above the floor) and come back. Mistake: the low back arching */
    deadbug:{vars:{"v.pe":{b:{ombro_e:{flex:90,abd:6,rot:0}}},"v.cg":{holds:"db",dbCen:true,b:{ombro_e:{flex:90,abd:6,rot:0}}}},setup:"chao",hands:"fk",soltos:true,pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:4},toracica:{flex:4},cervical:{flex:6},...both("quadril",{flex:90,abd:6}),...both("joelho",{flex:90}),...both("ombro",{flex:90,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:4},toracica:{flex:4},cervical:{flex:6},quadril_d:{flex:12,abd:6},joelho_d:{flex:6},quadril_e:{flex:90,abd:6},joelho_e:{flex:90},ombro_d:{flex:90,abd:6,rot:0},ombro_e:{flex:172,abd:6,rot:0},...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.4,1],[0.4,1],[1.2,0]],cam:[75,0.3,1.2,0],con:1,err:{b:{pelve:{pos:[0,0.02,0],flex:-76},lombar:{flex:-14},quadril_d:{flex:24,abd:6}}}},
    /* 1.15: reverse crunch — on the back, arms by the sides, knees bent over the hips; the hips roll up off the floor
       (knees toward the chest). Mistake: swinging the legs down and up */
    /* 1.40: e.dc = on the decline bench with the head up, hands on a handle behind the head */
    reverso:{vars:{"e.dc":{setup:"declinado",dec:18,eq:["banco_dec"],alca:true,costasFixas:true,cam:[75,0.75,1.8,0],a:{pelve:{pos:[0,0,0],flex:-72},...both("ombro",{flex:158,abd:16,rot:0}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:80})},b:{pelve:{pos:[0,0,0],flex:-102},lombar:{flex:14},toracica:{flex:8},...both("quadril",{flex:112,abd:6}),...both("joelho",{flex:100}),...both("ombro",{flex:158,abd:16,rot:0}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:80})},err:{a:{pelve:{pos:[0,0,0],flex:-72},...both("quadril",{flex:35,abd:6}),...both("joelho",{flex:50}),...both("ombro",{flex:158,abd:16,rot:0}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:80})}}}},setup:"chao",hands:"fk",soltos:true,pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:90,abd:6}),...both("joelho",{flex:95}),...both("ombro",{flex:0,abd:14,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      b:{pelve:{pos:[0,0.085,0],flex:-72},lombar:{flex:20},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:115,abd:6}),...both("joelho",{flex:100}),...both("ombro",{flex:0,abd:14,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      t:[[0.5,0],[0.9,1],[0.4,1],[1.5,0]],cam:[75,0.3,1.2,0],con:1,err:{a:{...both("quadril",{flex:35,abd:6}),...both("joelho",{flex:50})}}},
    /* 1.15: V-up — from lying flat with the arms overhead, the trunk and the straight legs rise together and the hands reach
       the shins; balance on the glutes. Mistake: bending the knees to swing up */
    vup:{vars:{"j.fl":{a:{...both("quadril",{flex:20,abd:2}),...both("joelho",{flex:25})},b:{...both("quadril",{flex:115,abd:2}),...both("joelho",{flex:105})}}},setup:"chao",hands:"fk",soltos:true,pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:4},...both("quadril",{flex:2,abd:2}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:170,abd:8,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0.04,0],flex:-48},lombar:{flex:18},toracica:{flex:28},cervical:{flex:14},...both("quadril",{flex:70,abd:2}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:110,abd:8,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.4,0]],cam:[75,0.35,1.25,0],con:1,err:{b:{...both("quadril",{flex:95,abd:2}),...both("joelho",{flex:70})}}},
    /* 1.16: flutter kicks — on the back, legs straight just off the floor, one goes up while the other goes down. Mistake: the low back arching */
    tesoura:{setup:"chao",hands:"fk",soltos:true,pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:4},toracica:{flex:10},cervical:{flex:10},quadril_d:{flex:24,abd:3},quadril_e:{flex:7,abd:3},...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:4,abd:12,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:4},toracica:{flex:10},cervical:{flex:10},quadril_d:{flex:7,abd:3},quadril_e:{flex:24,abd:3},...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:4,abd:12,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:60})},
      t:[[0.2,0],[0.45,1],[0.1,1],[0.45,0]],cam:[75,0.3,1.2,0],con:1,err:{a:{lombar:{flex:-14}},b:{lombar:{flex:-14}}}},
    /* 1.16: bicycle crunch — hands behind the head, the trunk turns so one elbow goes to the opposite knee while the other leg
       stretches out. Mistake: pulling the neck */
    bicicleta:{setup:"chao",hands:"fk",soltos:true,pegada:0.2,
      a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:6},toracica:{flex:26,rot:30},cervical:{flex:12},quadril_d:{flex:30,abd:4},joelho_d:{flex:10},quadril_e:{flex:100,abd:4},joelho_e:{flex:110},...both("tornozelo",{flex:-15}),...both("ombro",{flex:60,abd:92,rot:40}),...both("cotovelo",{flex:148}),...both("antebraco",{pron:-20})},
      b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:6},toracica:{flex:26,rot:-30},cervical:{flex:12},quadril_d:{flex:100,abd:4},joelho_d:{flex:110},quadril_e:{flex:30,abd:4},joelho_e:{flex:10},...both("tornozelo",{flex:-15}),...both("ombro",{flex:60,abd:92,rot:40}),...both("cotovelo",{flex:148}),...both("antebraco",{pron:-20})},
      t:[[0.3,0],[0.8,1],[0.3,1],[0.8,0]],cam:[60,0.3,1.2,0],con:1,err:{a:{cervical:{flex:40}},b:{cervical:{flex:40}}}},
    /* 1.16: Russian twist — seated, trunk leaning back ~45° with a straight back, feet off the floor; the trunk turns side to
       side with the hands together in front. Mistake: rounding the back */
    twist:{setup:"chao",hands:"fk",soltos:true,pegada:0.6,
      vars:{"e.an":{holds:"anilha",pegada:0.9},"e.bo":{holds:"bola2",pegada:0.9}},
      a:{pelve:{pos:[0,0.04,0],flex:-45},lombar:{flex:0,rot:-10},toracica:{flex:4,rot:-30},cervical:{flex:-4},...both("quadril",{flex:82,abd:8}),...both("joelho",{flex:62}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:25,abd:6,rot:55}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0.04,0],flex:-45},lombar:{flex:0,rot:10},toracica:{flex:4,rot:30},cervical:{flex:-4},...both("quadril",{flex:82,abd:8}),...both("joelho",{flex:62}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:25,abd:6,rot:55}),...both("cotovelo",{flex:85}),...both("antebraco",{pron:0})},
      t:[[0.3,0],[0.9,1],[0.3,1],[0.9,0]],cam:[20,0.4,1.3,0],con:1,err:{a:{lombar:{flex:22,rot:-10},toracica:{flex:30,rot:-30}},b:{lombar:{flex:22,rot:10},toracica:{flex:30,rot:30}}}},
    /* 1.16: lateral lunge (bodyweight) — feet wide; the hips go back and to the right over the bent right knee, the left leg
       straight. Mistake: the knee caving in */
    aflateral:{setup:"pe",feet:{wide:0.28,giro:15},hands:"fk",pegada:0.6,
      vars:{"v.co":{feet:{wide:0.36,giro:20},b:{...STAND({pelve:{pos:[-0.42,-0.47,-0.14],flex:32}}),coluna:{flex:-3},cervical:{flex:-12},quadril_d:{abd:6,rot:-14},quadril_e:{abd:26,rot:-30},tornozelo_e:{flex:22}}},"e.ha":{holds:"db",pegada:1,a:{...both("ombro",{flex:16,abd:22,rot:0}),...both("cotovelo",{flex:10})},b:{...both("ombro",{flex:38,abd:28,rot:0}),...both("cotovelo",{flex:14})}}},
      a:{...STAND({pelve:{pos:[0,-0.05,0],flex:2}}),...both("quadril",{abd:14,rot:-10}),...both("ombro",{flex:40,abd:14,rot:55}),...both("cotovelo",{flex:105}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[-0.33,-0.29,-0.12],flex:35}}),coluna:{flex:-3},cervical:{flex:-12},quadril_d:{abd:10,rot:-10},quadril_e:{abd:20,rot:-10},...both("ombro",{flex:40,abd:14,rot:55}),...both("cotovelo",{flex:105}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.3,1],[0.4,1],[1.1,0]],cam:[10,0.7,1.4,0],con:0,err:{joelho:22}},
    /* 1.16: Cuban press — light dumbbells: an upright row to the elbows at shoulder height (forearms down), then the forearms
       turn up without the elbows dropping (rot ease goes the other way first). Mistake: the elbows dropping in the turn */
    cuban:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",dbS:0.8,
      vars:{"e.bw":{holds:"bar",barra:"curta",dbS:null}},
      a:{...STAND(),...both("ombro",{flex:6,abd:14,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:80})},
      b:{...STAND(),...both("ombro",{flex:8,abd:85,rot:-70}),...both("cotovelo",{flex:92}),...both("antebraco",{pron:80})},
      ease:{"ombro_d.abd":u=>sm(Math.min(1,u*2)),"ombro_e.abd":u=>sm(Math.min(1,u*2)),"cotovelo_d.flex":u=>sm(Math.min(1,u*2)),"cotovelo_e.flex":u=>sm(Math.min(1,u*2)),"ombro_d.rot":u=>u<0.5?-Math.sin(Math.PI*u):-1+2*(1-Math.cos(Math.PI*(u-0.5)*2))/2,"ombro_e.rot":u=>u<0.5?-Math.sin(Math.PI*u):-1+2*(1-Math.cos(Math.PI*(u-0.5)*2))/2},
      t:[[0.5,0],[1.6,1],[0.4,1],[1.8,0]],cam:[20,1.2,1.3,0],con:1,err:{b:{...both("ombro",{flex:8,abd:62,rot:-70})}}},
    /* 1.16: mountain climber — push-up position on straight arms; the right knee comes to the chest and goes back. Mistake: the
       hips going up */
    escalador:{vars:{"v.cr":{b:{quadril_d:{flex:108,abd:-22,rot:-12},lombar:{rot:-10},toracica:{rot:-6}}}},setup:"flexao",hands:"chao",fixo:true,apoioPe:"e",gx:[0,0],
      a:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      b:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:2},cervical:{flex:-4},quadril_d:{flex:116,abd:4},joelho_d:{flex:140},quadril_e:{flex:0,abd:4},joelho_e:{flex:0},tornozelo_d:{flex:-40},tornozelo_e:{flex:-25},...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      ease:{"joelho_d.flex":u=>1-Math.pow(1-u,3.5)}/* T63: was min(1,u*1.7), a corner at u=0.59 that flicked the foot */,t:[[0.2,0],[0.5,1],[0.15,1],[0.5,0]],cam:[62,0.35,1.25,0.1],con:1,err:{a:{quadril_e:{flex:30,abd:4},quadril_d:{flex:30,abd:4},lombar:{flex:10}},b:{quadril_e:{flex:30,abd:4},lombar:{flex:12}}}},
    /* 1.16: bird dog — on hands and knees, the left arm reaches forward and the right leg back, both in line with the trunk.
       (quatro: quadril/ombro flex from the vertical.) Mistake: the leg going above the line and the back arching */
    birddog:{setup:"quatro",hands:"chao",gx:[0,0],
      a:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:0,abd:2}),...both("joelho",{flex:100}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_d:{flex:-88,abd:2},joelho_d:{flex:4},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),ombro_d:{flex:0,abd:6,rot:0},ombro_e:{flex:85,abd:6,rot:0},...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      joelhos:["e"],maoLivre:{sd:"e",fim:[0,0.5,0.5]},t:[[0.4,0],[1.1,1],[1.5,1],[1.1,0]],cam:[70,0.45,1.3,0],con:1,err:{b:{quadril_d:{flex:-118,abd:2},lombar:{flex:-16}}}},
    /* 1.16: fire hydrant — on hands and knees, the right knee stays at 90° and the thigh opens to the side. Mistake: leaning the trunk
       to the other side */
    hidrante:{setup:"quatro",hands:"chao",gx:[0,0],
      a:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:0,abd:2}),...both("joelho",{flex:100}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_d:{flex:0,abd:45,rot:0}/* T63: 60 was past the hip limit (45): the thigh stopped dead at u≈0.75 */,quadril_e:{flex:0,abd:2},...both("joelho",{flex:100}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      joelhos:["e"],t:[[0.4,0],[1.0,1],[0.6,1],[1.2,0]],cam:[160,0.45,1.3,0],con:1,err:{b:{toracica:{incl:12},lombar:{incl:10},quadril_d:{flex:0,abd:45,rot:0}}}},
    /* 1.16: Pallof press — side-on to a pulley at chest height on the right; the hands push out from the chest and come back,
       the trunk does not turn. Mistake: turning toward the pulley */
    pallof:{setup:"pe",feet:{giro:6,wide:0.04},hands:"fk",holds:"corda",eq:["polia_lado"],lado:-1,pegada:1,
      vars:{"e.el":{holds:null,eq:["elastico"],el:"poste",lado:-1,pegada:1}},
      a:{...STAND(),...both("ombro",{flex:35,abd:22,rot:45}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:0})},
      b:{...STAND(),...both("ombro",{flex:85,abd:4,rot:10}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[0.9,1],[1.2,1],[0.9,0]],cam:[35,1.15,1.4,0],con:1,err:{b:{toracica:{rot:-22},lombar:{rot:-8},...both("ombro",{flex:85,abd:4,rot:10}),...both("cotovelo",{flex:6})}}},
    /* 1.16: standing external rotation on a cable — the pulley on the left at elbow height; the right elbow stays at the side,
       bent 90°, and the hand turns out ~45°. Mistake: the elbow leaving the side */
    rotext:{setup:"pe",feet:{giro:6},hands:"fk",holds:"alcas",um:"d",eq:["polia_lado"],lado:1,pegada:1,
      vars:{"p.90":{a:{ombro_d:{flex:0,abd:88,rot:40},cotovelo_d:{flex:90},antebraco_d:{pron:0}},b:{ombro_d:{flex:0,abd:88,rot:-75},cotovelo_d:{flex:90},antebraco_d:{pron:0}},ph:1.0,err:{b:{ombro_d:{flex:0,abd:60,rot:-60},cla_d:{elev:25}}}},"p.ld":{setup:"lado",eq:["polia_chao"],pd:0.7,cam:[-55,0.35,1.55,0.25],a:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:4,abd:8,rot:38},cotovelo_d:{flex:90},antebraco_d:{pron:0},...both("quadril",{flex:40,abd:0,rot:0}),...both("joelho",{flex:80})},b:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:4,abd:8,rot:-45},cotovelo_d:{flex:90},antebraco_d:{pron:0},...both("quadril",{flex:40,abd:0,rot:0}),...both("joelho",{flex:80})}},"e.el":{holds:null,eq:["elastico"],el:"poste",lado:1,pegada:1},"e.el,p.ld":{eq:["elastico"],el:"poste",pd:0.7},"e.ha":{setup:"lado",eq:[],holds:"db",dbS:0.7,cam:[0,0.3,1.35,0],a:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:4,abd:8,rot:38},cotovelo_d:{flex:90},antebraco_d:{pron:0},...both("quadril",{flex:40,abd:0,rot:0}),...both("joelho",{flex:80})},b:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:4,abd:8,rot:-45},cotovelo_d:{flex:90},antebraco_d:{pron:0},...both("quadril",{flex:40,abd:0,rot:0}),...both("joelho",{flex:80})}}},
      a:{...STAND(),ombro_d:{flex:4,abd:6,rot:45},cotovelo_d:{flex:90},antebraco_d:{pron:0},ombro_e:{flex:0,abd:8,rot:0},cotovelo_e:{flex:10}},
      b:{...STAND(),ombro_d:{flex:4,abd:6,rot:-40},cotovelo_d:{flex:90},antebraco_d:{pron:0},ombro_e:{flex:0,abd:8,rot:0},cotovelo_e:{flex:10}},
      t:[[0.5,0],[0.9,1],[0.4,1],[1.2,0]],cam:[-20,1.05,1.2,0],con:1,err:{b:{ombro_d:{flex:4,abd:38,rot:-40}}}},
    /* 1.17: prone on an incline bench (setup brucos, 40°): T raise — arms from hanging to straight out to the sides, thumbs up,
       shoulder blades together. Mistake: shrugging */
    tbrucos:{setup:"brucos",hands:"fk",holds:"db",dbS:0.7,eq:["banco_brucos"],
      vars:{"e.co":{holds:null,dbS:null,pegada:0.4}},
      a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:5}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-18}),...both("ombro",{flex:4,abd:88,rot:-40}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.8,1],[1.4,0]],cam:[150,0.9,1.5,0],con:1,err:{b:{...both("cla",{prot:-10,elev:28})}}},
    /* 1.17: Kelso shrug — prone, arms straight down: only the shoulder blades come together (and a little down). Mistake: the elbows bending into a row */
    kelso:{setup:"brucos",hands:"fk",holds:"db",eq:["banco_brucos"],
      vars:{"e.ma":{setup:"maquina",seat:0.5,holds:null,eq:["maq"],pegada:1,maq:{kind:"rembaixa",pv:[0.06,-0.55,-0.75],stack:0.95,back:0,seat:true},cam:[60,1.0,1.7,0.1],a:{pelve:{pos:[0,0,0],flex:4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:8}),...both("joelho",{flex:70}),...both("tornozelo",{flex:10}),...both("cla",{prot:16,elev:0}),...both("ombro",{flex:80,abd:12,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},b:{pelve:{pos:[0,0,0],flex:4},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:88,abd:8}),...both("joelho",{flex:70}),...both("tornozelo",{flex:10}),...both("cla",{prot:-22,elev:-6}),...both("ombro",{flex:80,abd:12,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},err:{b:{...both("cla",{prot:-15,elev:-4}),...both("ombro",{flex:20,abd:16,rot:0}),...both("cotovelo",{flex:90})}}},"e.ba":{holds:"bar",posteTras:true,gx:[0.27,0.24],a:{...both("ombro",{flex:50,abd:16,rot:0}),...both("antebraco",{pron:80})},b:{...both("ombro",{flex:50,abd:16,rot:0}),...both("antebraco",{pron:80})}}},
      a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:16,elev:0}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-22,elev:-6}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      t:[[0.5,0],[0.8,1],[1.2,1],[1.2,0]],cam:[150,0.9,1.4,0],con:1,err:{b:{...both("cla",{prot:-15,elev:-4}),...both("ombro",{flex:15,abd:20,rot:0}),...both("cotovelo",{flex:80})}}},
    /* 1.17: spider curl — prone, upper arms straight down and still, only the elbows bend. Mistake: the arms swinging forward */
    spider:{setup:"brucos",hands:"fk",holds:"db",eq:["banco_brucos"],
      vars:{"e.bw":{holds:"bar",barra:"curta",a:{...both("ombro",{flex:50,abd:10,rot:0}),...both("antebraco",{pron:-72})},b:{...both("ombro",{flex:50,abd:10,rot:0}),...both("antebraco",{pron:-72})}}},
      a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:5}),...both("antebraco",{pron:-80})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:132}),...both("antebraco",{pron:-80})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.6,0]],cam:[75,0.75,1.3,0.1],con:1,err:{b:{...both("ombro",{flex:88,abd:6,rot:0}),...both("cotovelo",{flex:120})}}},
    /* 1.17: chest-supported dumbbell row, elbows close — the elbows go back past the trunk, shoulder blades together. Mistake: the chest leaving the pad */
    remapoiada:{setup:"brucos",hands:"fk",holds:"db",eq:["banco_brucos"],
      vars:{"e.ha":{},"e.ba":{holds:"bar",barra:"vpega",gd:"Z",gx:[0.045,0.042],eq:["banco_brucos","tbar"],a:{...both("ombro",{flex:52,abd:2,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:-4,abd:10,rot:0}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:0})}},"e.ba,g.pr":{barra:"cabo",gd:"X",gx:[0.25,0.23],a:{...both("ombro",{flex:52,abd:10,rot:0})},b:{...both("ombro",{flex:-4,abd:18,rot:0})}},"e.ba,g.su":{barra:"cabo",gd:"X",gx:[0.25,0.23],a:{...both("ombro",{flex:52,abd:10,rot:0})},b:{...both("ombro",{flex:-4,abd:18,rot:0})}},"e.ba,c.ab":{barra:"cabo",gd:"X",gx:[0.26,0.24],a:{...both("ombro",{flex:52,abd:14,rot:0})},b:{...both("ombro",{flex:2,abd:58,rot:0})}},"e.sb":{chaoY:0.88,eq:["banco_seal"],dbS:0.9,cam:[75,0.65,1.45,0.05],a:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},cervical:{flex:-18},...both("quadril",{flex:4,abd:4}),...both("joelho",{flex:6}),...both("tornozelo",{flex:-20}),...both("cla",{prot:10}),...both("ombro",{flex:90,abd:12,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},b:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},cervical:{flex:-18},...both("quadril",{flex:4,abd:4}),...both("joelho",{flex:6}),...both("tornozelo",{flex:-20}),...both("cla",{prot:-15}),...both("ombro",{flex:24,abd:20,rot:0}),...both("cotovelo",{flex:96}),...both("antebraco",{pron:0})}},"e.sb,c.ab":{a:{...both("ombro",{flex:90,abd:16,rot:0}),...both("antebraco",{pron:75})},b:{...both("ombro",{flex:18,abd:62,rot:0}),...both("cotovelo",{flex:92}),...both("antebraco",{pron:75})}},"e.sb,l.un":{restE:{ombro_e:{flex:84,abd:12,rot:0},cotovelo_e:{flex:14},antebraco_e:{pron:0}}},"c.ab":{a:{...both("ombro",{flex:50,abd:14,rot:0}),...both("antebraco",{pron:75})},b:{...both("ombro",{flex:0,abd:62,rot:0}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:75})}},"g.pr":{a:{...both("antebraco",{pron:75})},b:{...both("antebraco",{pron:75})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}},"l.un":{lSide:"arm",um:"d",restE:{ombro_e:{flex:42,abd:12,rot:0},cotovelo_e:{flex:14},antebraco_e:{pron:0}}},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:10}),...both("ombro",{flex:50,abd:8,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-15}),...both("ombro",{flex:-12,abd:14,rot:0}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[0.9,1],[0.4,1],[1.4,0]],cam:[75,0.8,1.35,0.05],con:1,err:{b:{toracica:{flex:-14},lombar:{flex:-10},cervical:{flex:-14}}}},
    /* 1.17: clamshell — on the left side, hips 45°, knees 90°, feet together; the top knee opens. Mistake: the pelvis rolling back */
    ostra:{setup:"lado",hands:"fk",pegada:0.3,
      a:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:60,abd:0,rot:30},cotovelo_d:{flex:70},...both("quadril",{flex:45,abd:0,rot:0}),...both("joelho",{flex:90})},
      b:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:60,abd:0,rot:30},cotovelo_d:{flex:70},quadril_d:{flex:45,abd:35,rot:-25},quadril_e:{flex:45,abd:0,rot:0},...both("joelho",{flex:90})},
      t:[[0.4,0],[0.9,1],[0.6,1],[1.1,0]],cam:[0,0.3,1.2,0],con:1,err:{b:{lombar:{rot:-14},toracica:{rot:-10},quadril_d:{flex:45,abd:40,rot:-25}}}},
    /* 1.17: side-lying leg raise (abduction lying down) — legs straight, the top leg goes up to ~40°. Mistake: rolling the trunk back */
    abducao:{setup:"lado",hands:"fk",pegada:0.3,
      vars:{"e.co":{},"e.po":{setup:"pe",feet:{giro:6},umPe:"e",holds:"caneleira",perna:"d",eq:["polia_lado"],lado:1,ph:0.12,pz:0.42,pegada:0.4,cam:[0,0.75,1.5,0],a:{...STAND({pelve:{pos:[0.06,-0.01,0],flex:2,incl:0}}),cervical:{flex:0,incl:0},quadril_d:{flex:24,abd:-4,rot:0},joelho_d:{flex:10},tornozelo_d:{flex:-10},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},ombro_e:{flex:10,abd:40,rot:0},cotovelo_e:{flex:20},ombro_d:{flex:0,abd:10,rot:0},cotovelo_d:{flex:10}},b:{...STAND({pelve:{pos:[0.06,-0.01,0],flex:2,incl:0}}),cervical:{flex:0,incl:0},quadril_d:{flex:22,abd:44,rot:0},joelho_d:{flex:10},tornozelo_d:{flex:-10},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},ombro_e:{flex:10,abd:40,rot:0},cotovelo_e:{flex:20},ombro_d:{flex:0,abd:10,rot:0},cotovelo_d:{flex:10}},err:{b:{pelve:{pos:[0.06,-0.01,0],flex:2,incl:-12},lombar:{rot:0,incl:-10},toracica:{rot:0},quadril_d:{flex:22,abd:48,rot:0}}}},"e.el":{setup:"pe",feet:{giro:6},umPe:"e",eq:["elastico_joelhos"],pegada:0.4,cam:[0,0.75,1.5,0],a:{...STAND({pelve:{pos:[0.04,-0.01,0],flex:6,incl:0}}),cervical:{flex:0,incl:0},quadril_d:{flex:20,abd:4,rot:0},joelho_d:{flex:16},tornozelo_d:{flex:-14},quadril_e:{flex:0,abd:4,rot:-6},joelho_e:{flex:4},...both("ombro",{flex:20,abd:12,rot:0}),...both("cotovelo",{flex:60})},b:{...STAND({pelve:{pos:[0.04,-0.01,0],flex:6,incl:0}}),cervical:{flex:0,incl:0},quadril_d:{flex:20,abd:38,rot:0},joelho_d:{flex:16},tornozelo_d:{flex:-14},quadril_e:{flex:0,abd:4,rot:-6},joelho_e:{flex:4},...both("ombro",{flex:20,abd:12,rot:0}),...both("cotovelo",{flex:60})},err:{b:{pelve:{pos:[0.04,-0.01,0],flex:6,incl:-12},lombar:{rot:0,incl:-10},toracica:{rot:0},quadril_d:{flex:20,abd:42,rot:0}}}},"p.fr":{a:{pelve:{flex:22,incl:0},coluna:{flex:6},cervical:{flex:-12,incl:0},quadril_d:{flex:-2}},b:{pelve:{flex:22,incl:0},coluna:{flex:6},cervical:{flex:-12,incl:0},quadril_d:{flex:-4}},err:{b:{pelve:{flex:22,incl:-12}}}}},
      a:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:60,abd:0,rot:30},cotovelo_d:{flex:70},...both("quadril",{flex:0,abd:0,rot:0}),joelho_e:{flex:15},joelho_d:{flex:2}},
      b:{pelve:{pos:[0,0,0],incl:90},coluna:{flex:0},cervical:{incl:-10},ombro_e:{flex:165,abd:10,rot:0},cotovelo_e:{flex:120},ombro_d:{flex:60,abd:0,rot:30},cotovelo_d:{flex:70},quadril_d:{flex:0,abd:42,rot:0},quadril_e:{flex:0,abd:0,rot:0},joelho_e:{flex:15},joelho_d:{flex:2}},
      t:[[0.4,0],[0.9,1],[0.5,1],[1.1,0]],cam:[0,0.3,1.4,0],con:1,err:{b:{lombar:{rot:-14},toracica:{rot:-12},quadril_d:{flex:-10,abd:45,rot:0}}}},
    /* 1.17: side plank on the left forearm — a straight line from head to feet (a hold). Mistake: the hips dropping */
    pranchalat:{vars:{"v.ab":{b:{quadril_d:{flex:0,abd:35}},t:[[0.5,0],[0.9,1],[0.4,1],[1.0,0]],con:1}},setup:"lado",hands:"fk",pegada:0.2,
      a:{pelve:{pos:[0,0,0],incl:77},coluna:{flex:0},cervical:{incl:-8},ombro_e:{flex:0,abd:77,rot:0},cotovelo_e:{flex:90},antebraco_e:{pron:0},ombro_d:{flex:0,abd:8,rot:0},cotovelo_d:{flex:90},...both("quadril",{flex:0,abd:0}),...both("joelho",{flex:0})},
      b:{pelve:{pos:[0,0,0],incl:77},coluna:{flex:0},cervical:{incl:-8},ombro_e:{flex:0,abd:77,rot:0},cotovelo_e:{flex:90},antebraco_e:{pron:0},ombro_d:{flex:0,abd:8,rot:0},cotovelo_d:{flex:90},...both("quadril",{flex:0,abd:0}),...both("joelho",{flex:0})},
      t:[[3,0]],cam:[0,0.3,1.4,0],con:0,err:{a:{lombar:{incl:-12},toracica:{incl:-6}},b:{lombar:{incl:-12},toracica:{incl:-6}}}},
    /* 1.17: pike push-up — hips high (inverted V), the head goes down a little in front of the hands. Mistake: the hips dropping */
    pike:{setup:"flexao",hands:"chao",hBot:0.3,gx:[0,0],
      vars:{"b.pe":{toeY:0.464,eq:["banco_pes"],hBot:0.28,cam:[75,0.62,1.45,0.1],a:{pelve:{pos:[0,0,0],flex:150},...both("quadril",{flex:78,abd:4})},b:{pelve:{pos:[0,0,0],flex:150},...both("quadril",{flex:78,abd:4})}}},
      a:{pelve:{pos:[0,0,0],flex:135},coluna:{flex:0},cervical:{flex:10},...both("quadril",{flex:95,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:0}),...both("ombro",{flex:160,abd:10,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      b:{pelve:{pos:[0,0,0],flex:135},coluna:{flex:0},cervical:{flex:10},...both("quadril",{flex:95,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:0}),...both("ombro",{flex:150,abd:20,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      t:[[0.5,0],[1.1,1],[0.3,1],[1.0,0]],cam:[75,0.5,1.4,0.1],con:1,err:{a:{...both("quadril",{flex:45,abd:4})},b:{...both("quadril",{flex:45,abd:4})}}},
    /* 1.17: Tate press — flat bench, dumbbells over the chest, elbows out; only the elbows bend, the dumbbells come down to the chest. Mistake: the shoulders moving (a press) */
    tate:{setup:"deitado",hands:"fk",holds:"db",eq:["banco"],
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:84,abd:22,rot:70}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:90})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:84,abd:22,rot:70}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:90})},
      t:[[0.6,0],[1.3,1],[0.3,1],[1.1,0]],cam:[30,0.75,1.3,-0.3],con:1,err:{b:{...both("ombro",{flex:45,abd:55,rot:20}),...both("cotovelo",{flex:95})}}},
    /* 1.17: pistol squat — on the right leg, the left straight in front; the hips go down and back. Mistake: the knee caving in */
    pistol:{setup:"pe",feet:{giro:6},umPe:"d",hands:"fk",pegada:0.4,
      a:{...STAND({pelve:{pos:[-0.06,-0.015,0],flex:4}}),quadril_e:{flex:25,abd:4},joelho_e:{flex:4},...both("ombro",{flex:80,abd:10,rot:0}),...both("cotovelo",{flex:6})},
      b:{...STAND({pelve:{pos:[-0.06,-0.44,-0.16],flex:30}}),coluna:{flex:24},cervical:{flex:-20},quadril_e:{flex:118,abd:4},joelho_e:{flex:4},...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:6})},
      t:[[0.5,0],[1.8,1],[0.3,1],[1.4,0]],cam:[60,0.6,1.4,0.1],errCam:[15,0.6,1.3,0,0.3],con:0,err:{joelho:22}},
    /* 1.17b: Y raise lying face down on the incline bench — the arms go from hanging to overhead in a Y, thumbs up. Mistake: shrugging */
    yraise:{vars:{"e.po":{setup:"pe",feet:{giro:6},holds:"alcas",dbS:null,eq:["polia_dupla"],px:1.25,py:0.15,pz:0.05,pegada:1,a:{...STAND({pelve:{pos:[0,-0.02,0],flex:8}}),...both("cla",{prot:0}),...both("ombro",{flex:30,abd:-14,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:20})},b:{...STAND({pelve:{pos:[0,-0.02,0],flex:8}}),...both("cla",{prot:-8,elev:8}),...both("ombro",{flex:150,abd:40,rot:-20}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:20})},cam:[0,1.1,1.6,0],err:{b:{...STAND({pelve:{pos:[0,-0.02,0],flex:8}}),...both("cla",{prot:-8,elev:30})}}}},setup:"brucos",hands:"fk",holds:"db",dbS:0.65,eq:["banco_brucos"],
      a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:5}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-12,elev:8}),...both("ombro",{flex:160,abd:32,rot:-30}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.8,1],[1.4,0]],cam:[120,0.9,1.5,0.1],con:1,err:{b:{...both("cla",{prot:-8,elev:30})}}},
    /* 1.17b: standing cable kickback — facing a low pulley, strap on the right ankle; the straight leg goes back. Mistake: arching the low back */
    coicegl:{vars:{"e.ma":{setup:"quatro",hands:"chao",holds:null,perna:null,umPe:null,eq:[],pd:null,pegada:null,gx:[0,0],joelhos:["e"],ease:null,fp:[{j:["tornozelo_d"],cx:true,sh:[1.0,-0.09],s:[0.16,0.08],cyl:true,arm:[0.13],pv:[0,0.02,0],pj:"quadril",post:true}],a:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),quadril_d:{flex:0,abd:2},joelho_d:{flex:100}},b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),quadril_d:{flex:-66,abd:2},joelho_d:{flex:30}},cam:[80,0.45,1.4,0],err:{b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),lombar:{flex:-18},quadril_d:{flex:-76,abd:2},joelho_d:{flex:30}}}},"e.4w":{holds:null,eq:["poste"],pd:null,fp:[{j:["joelho_d"],cx:true,sh:[-0.12,-0.075],s:[0.18,0.09],cyl:true,arm:[0.16],pv:[0,0,0],pj:"quadril",post:true}]},"e.co":{setup:"quatro",hands:"chao",holds:null,perna:null,umPe:null,eq:[],pd:null,pegada:null,gx:[0,0],joelhos:["e"],ease:{"quadril_d.flex":u=>1-Math.pow(1-u,1.8),"joelho_d.flex":u=>Math.pow(u,2.2)},a:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),quadril_d:{flex:0,abd:2},joelho_d:{flex:100}},b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),quadril_d:{flex:-70,abd:2},joelho_d:{flex:8}},cam:[80,0.45,1.4,0],err:{b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),lombar:{flex:-18},quadril_d:{flex:-75,abd:2},joelho_d:{flex:8}}}},"e.cn":{setup:"quatro",hands:"chao",holds:"caneleira",perna:"d",umPe:null,eq:[],pd:null,pegada:null,gx:[0,0],joelhos:["e"],ease:{"quadril_d.flex":u=>1-Math.pow(1-u,2.5),"joelho_d.flex":u=>Math.pow(u,2.3)},a:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),quadril_d:{flex:0,abd:2},joelho_d:{flex:100}},b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),quadril_d:{flex:-76,abd:2},joelho_d:{flex:8}},cam:[80,0.45,1.4,0],err:{b:{pelve:{pos:[0,0,0],flex:75},coluna:{flex:0},cervical:{flex:-10},quadril_e:{flex:0,abd:2},joelho_e:{flex:100},...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40}),lombar:{flex:-18},quadril_d:{flex:-88,abd:2},joelho_d:{flex:8}}}},"j.fl":{b:{quadril_d:{flex:-26,abd:4},joelho_d:{flex:88}}},"e.co,j.fl":{b:{quadril_d:{flex:-45,abd:2},joelho_d:{flex:92}}},"e.cn,j.fl":{b:{quadril_d:{flex:-45,abd:2},joelho_d:{flex:92}}}},setup:"pe",feet:{giro:6},umPe:"e",hands:"fk",holds:"caneleira",perna:"d",eq:["polia_chao"],pd:0.55,pegada:0.4,
      a:{...STAND({pelve:{pos:[0.05,-0.015,0],flex:14}}),coluna:{flex:4},quadril_d:{flex:30,abd:4},joelho_d:{flex:60},tornozelo_d:{flex:15},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},...both("ombro",{flex:62,abd:12,rot:0}),...both("cotovelo",{flex:20})},
      b:{...STAND({pelve:{pos:[0.05,-0.015,0],flex:14}}),coluna:{flex:4},quadril_d:{flex:-28,abd:4},joelho_d:{flex:10},tornozelo_d:{flex:15},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},...both("ombro",{flex:62,abd:12,rot:0}),...both("cotovelo",{flex:20})},
      ease:{"joelho_d.flex":u=>{const x=Math.max(0,(u-0.35)/0.65);return x*x*(2-x)}},t:[[0.5,0],[0.9,1],[0.5,1],[1.2,0]],cam:[80,0.8,1.5,0],con:1,err:{b:{lombar:{flex:-16},toracica:{flex:-6},quadril_d:{flex:-30,abd:4}}}},
    /* 1.17b: standing cable knee drive — back to a low pulley, strap on the right ankle; the knee comes up past the hip. Mistake: leaning back */
    joelhopolia:{setup:"pe",feet:{giro:6},umPe:"e",hands:"fk",holds:"caneleira",perna:"d",eq:["polia_chao"],pd:-0.55,pegada:0.4,
      a:{...STAND({pelve:{pos:[0.05,-0.015,0],flex:2}}),quadril_d:{flex:2,abd:4},joelho_d:{flex:58},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},ombro_e:{flex:50,abd:14,rot:0},cotovelo_e:{flex:20},ombro_d:{flex:0,abd:10},cotovelo_d:{flex:10}},
      b:{...STAND({pelve:{pos:[0.05,-0.015,0],flex:2}}),quadril_d:{flex:105,abd:4},joelho_d:{flex:95},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},ombro_e:{flex:50,abd:14,rot:0},cotovelo_e:{flex:20},ombro_d:{flex:0,abd:10},cotovelo_d:{flex:10}},
      t:[[0.5,0],[0.8,1],[0.6,1],[1.2,0]],cam:[75,0.8,1.5,0],con:1,err:{b:{pelve:{pos:[0.05,-0.015,-0.02],flex:-8},coluna:{flex:-8}}}},
    /* 1.17b: standing cable adduction — a low pulley on the right, strap on the right ankle; the leg sweeps in, a little in front
       of the left. Mistake: opening further than is comfortable */
    aducao:{setup:"pe",feet:{giro:6},umPe:"e",hands:"fk",holds:"caneleira",perna:"d",eq:["polia_lado"],lado:-1,ph:0.12,pegada:0.4,
      vars:{"e.bo":{setup:"chao",umPe:null,perna:null,eq:[],holds:"bola_j",soltos:true,pegada:0.2,cam:[22,0.56,1.25,0.16],a:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:0},cervical:{flex:6},...both("quadril",{flex:48,abd:16,rot:0}),...both("joelho",{flex:108}),...both("tornozelo",{flex:-8}),...both("ombro",{flex:0,abd:14,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:80})},b:{pelve:{pos:[0,0,0],flex:-90},coluna:{flex:0},cervical:{flex:6},...both("quadril",{flex:48,abd:0,rot:0}),...both("joelho",{flex:108}),...both("tornozelo",{flex:-8}),...both("ombro",{flex:0,abd:14,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:80})},err:{a:{quadril_d:{flex:48,abd:16,rot:0},lombar:{incl:0}},b:{lombar:{flex:-16},...both("quadril",{flex:48,abd:14,rot:0})}}}},
      a:{...STAND({pelve:{pos:[0.06,-0.015,0],flex:2}}),quadril_d:{flex:24,abd:30,rot:0},joelho_d:{flex:45},tornozelo_d:{flex:15},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},ombro_e:{flex:10,abd:40,rot:0},cotovelo_e:{flex:20},ombro_d:{flex:0,abd:10},cotovelo_d:{flex:10}},
      b:{...STAND({pelve:{pos:[0.06,-0.015,0],flex:2}}),quadril_d:{flex:26,abd:-14,rot:0},joelho_d:{flex:45},tornozelo_d:{flex:15},quadril_e:{flex:0,abd:3,rot:-6},joelho_e:{flex:4},ombro_e:{flex:10,abd:40,rot:0},cotovelo_e:{flex:20},ombro_d:{flex:0,abd:10},cotovelo_d:{flex:10}},
      t:[[0.5,0],[0.9,1],[0.5,1],[1.2,0]],cam:[0,0.75,1.5,0],con:1,err:{a:{quadril_d:{flex:24,abd:45,rot:0},lombar:{incl:8}}}},
    /* 1.17b: Nordic curl — kneeling, ankles under a pad; the straight body leans forward from the knees. Mistake: bending at the hips */
    nordica:{setup:"joelhos",hands:"fk",eq:["rolo_tornozelo"],pegada:0.5,
      a:{pelve:{pos:[0,0,0],flex:0},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:102}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:30,abd:10,rot:60}),...both("cotovelo",{flex:120})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:52}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:60,abd:12,rot:30}),...both("cotovelo",{flex:100})},
      t:[[0.5,0],[2.2,1],[0.3,1],[1.4,0]],cam:[80,0.55,1.5,0.2],con:0,err:{b:{pelve:{pos:[0,0,0],flex:62},...both("quadril",{flex:45,abd:4}),...both("joelho",{flex:84})}}},
    /* 1.17b: renegade row — high plank with the hands on two dumbbells; the right one is rowed to the side of the body. Mistake: turning the hips */
    renegade:{setup:"flexao",hands:"chao",fixo:true,holds:"db",dbS:0.8,maoY:0.1,pegar:true,maoLivre:{sd:"d",fim:[0.03,0.27,-0.16]},gx:[0,0],
      vars:{"e.kb":{holds:"kb",kbs:true,dbS:0.65,maoY:0.18}},
      a:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:9}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:9}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:0})},
      t:[[0.4,0],[0.9,1],[0.4,1],[1.0,0]],cam:[50,0.4,1.3,0.1],con:1,err:{b:{pelve:{pos:[0,0,0],flex:80,rot:-16},lombar:{rot:-8}}}},
    /* 1.17b: Svend press — a plate squeezed between the palms at the chest, pushed out until the arms are almost straight. Mistake: shrugging */
    svend:{setup:"pe",feet:{giro:6},hands:"fk",holds:"anilha",pegada:0.15,
      vars:{"e.ha":{holds:"db",dbCen:true}},
      a:{...STAND(),...both("ombro",{flex:35,abd:22,rot:45}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:0})},
      b:{...STAND(),...both("ombro",{flex:85,abd:4,rot:10}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.6,1],[1.2,0]],cam:[50,1.2,1.3,0.1],con:1,err:{b:{...both("cla",{elev:28})}}},
    /* 1.17b: Swiss ball hamstring curl — on the back, heels on the ball, hips up; the knees bend and roll the ball in, the hips stay up. Mistake: the hips dropping */
    flexbola:{setup:"chao",hands:"fk",soltos:true,costas:true,holds:"bola",pegada:0.2,
      vars:{"l.un":{lSide:"leg",umPe:"d",restE:{quadril_e:{flex:65,abd:6,rot:0},joelho_e:{flex:8},tornozelo_e:{flex:-10}}}},
      a:{pelve:{pos:[0,0.2,0],flex:-104},lombar:{flex:0},toracica:{flex:6},cervical:{flex:10},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:5}),...both("ombro",{flex:6,abd:20,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      b:{pelve:{pos:[0,0.24,0],flex:-125},lombar:{flex:-4},toracica:{flex:6},cervical:{flex:10},...both("quadril",{flex:-5,abd:4}),...both("joelho",{flex:100}),...both("tornozelo",{flex:5}),...both("ombro",{flex:6,abd:20,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.3,0]],cam:[80,0.35,1.5,0],con:1,err:{b:{pelve:{pos:[0,0.12,0],flex:-110},...both("quadril",{flex:40,abd:4})}}},
    /* 1.17b: Copenhagen plank — side plank on the left forearm with the top (right) foot on a bench, the bottom leg hanging. Mistake: the hips dropping */
    copenhagen:{setup:"lado",hands:"fk",pegada:0.2,eq:["banco_lado"],chaoK:["antebraco_extensores","antebraco_flexores","antebraco_braquiorradial"],
      a:{pelve:{pos:[0,0,0],incl:84},coluna:{flex:0},cervical:{incl:-8},ombro_e:{flex:0,abd:84,rot:0},cotovelo_e:{flex:90},antebraco_e:{pron:0},ombro_d:{flex:0,abd:8,rot:0},cotovelo_d:{flex:90},quadril_d:{flex:0,abd:6},joelho_d:{flex:0},quadril_e:{flex:8,abd:-18},joelho_e:{flex:10}},
      b:{pelve:{pos:[0,0,0],incl:84},coluna:{flex:0},cervical:{incl:-8},ombro_e:{flex:0,abd:84,rot:0},cotovelo_e:{flex:90},antebraco_e:{pron:0},ombro_d:{flex:0,abd:8,rot:0},cotovelo_d:{flex:90},quadril_d:{flex:0,abd:6},joelho_d:{flex:0},quadril_e:{flex:8,abd:-18},joelho_e:{flex:10}},
      t:[[3,0]],cam:[0,0.4,1.5,0],con:0,err:{a:{lombar:{incl:-12},toracica:{incl:-6}},b:{lombar:{incl:-12},toracica:{incl:-6}}}},
    /* 1.17b: ab wheel from the knees — the wheel rolls forward under straight arms while the body lengthens, then comes back. Mistake: the low back sagging */
    roda:{setup:"quatro",hands:"chao",maoY:0.09,pegar:true,roda:{hFim:0.32},gx:[0,0],
      vars:{"p.pe":{emPe:true,kneeY:0.035,roda:{hFim:0.3},cam:[78,0.45,2.0,0.2],a:{...both("quadril",{flex:0,abd:2}),...both("joelho",{flex:4}),...both("tornozelo",{flex:0})},b:{...both("quadril",{flex:-58,abd:2}),...both("joelho",{flex:2}),...both("tornozelo",{flex:-25})}},"e.ba":{roda:null,maoY:0.225,holds:"bar",gx:[0.24,0.22],a:{...both("ombro",{abd:12})},b:{...both("ombro",{abd:12})}}},
      a:{pelve:{pos:[0,0,0],flex:70},coluna:{flex:4},cervical:{flex:-10},...both("quadril",{flex:0,abd:2}),...both("joelho",{flex:100}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      b:{pelve:{pos:[0,0,0],flex:70},coluna:{flex:0},cervical:{flex:-14},...both("quadril",{flex:-45,abd:2}),...both("joelho",{flex:100}),...both("tornozelo",{flex:-50}),...both("ombro",{flex:0,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      t:[[0.5,0],[1.6,1],[0.3,1],[1.4,0]],cam:[75,0.4,1.5,0.3],con:1,err:{b:{lombar:{flex:-18},toracica:{flex:-6}}}},
    /* 1.19: JM press — flat bench, close grip; the bar comes down toward the chin/top of the chest with the elbows going a little forward, then back up. Mistake: the elbows flaring */
    jm:{setup:"deitado",hands:"fk",holds:"bar",eq:["banco"],
      vars:{"e.sm":{eq:["banco","smith"]}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:88,abd:5,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:80})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:44,abd:6,rot:0}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:80})},
      t:[[0.6,0],[1.4,1],[0.3,1],[1.1,0]],cam:[62,0.68,1.3,-0.35],con:0,err:{b:{...both("ombro",{flex:70,abd:42,rot:0}),...both("cotovelo",{flex:100})}}},
    /* 1.19: kettlebell swing — hinge with the bell back between the legs, then the hips snap forward and the bell floats to chest height. Mistake: squatting instead of hinging */
    swing:{setup:"pe",feet:{wide:0.08,giro:12},hands:"fk",holds:"kb",pegada:1,
      vars:{"e.ha":{holds:"db",dbCen:true}},
      a:{...STAND({pelve:{pos:[0,-0.09,-0.14],flex:58}}),coluna:{flex:2},cervical:{flex:-20},...both("quadril",{abd:12,rot:-10}),...both("ombro",{flex:22,abd:-2,rot:20}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      b:{...STAND({pelve:{pos:[0,-0.012,0],flex:-2}}),...both("quadril",{abd:10,rot:-8}),...both("ombro",{flex:88,abd:-2,rot:20}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      t:[[0.3,0],[0.7,1],[0.15,1],[0.7,0]],cam:[80,0.85,1.6,0.1],con:1,err:{a:{...STAND({pelve:{pos:[0,-0.32,-0.08],flex:30}}),coluna:{flex:6},cervical:{flex:-10},...both("quadril",{abd:14,rot:-12}),...both("ombro",{flex:40,abd:-2,rot:20}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})}}},
    /* 1.19: cable woodchop, high to low — side-on to a high pulley on the left; the hands go from above the left shoulder across to outside the right knee, trunk turning. Mistake: pulling only with the arms */
    lenhador:{setup:"pe",feet:{wide:0.12,giro:15},hands:"fk",holds:"corda",eq:["polia_lado"],lado:1,ph:1.95,pegada:1,
      vars:{"e.el":{holds:null,eq:["elastico"],el:"poste",lado:1,ph:1.95,pegada:1},"e.ha":{holds:"db",dbCen:true,eq:[]},"v.bc":{ph:0.35,a:{...STAND({pelve:{pos:[0,-0.1,-0.03],flex:12}}),toracica:{rot:32,flex:12},lombar:{rot:10,flex:6},...both("ombro",{flex:35,abd:8,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})},b:{...STAND({pelve:{pos:[0,-0.03,0],flex:2}}),toracica:{rot:-32,incl:-6},lombar:{rot:-10},...both("ombro",{flex:150,abd:8,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})}}},
      a:{...STAND({pelve:{pos:[0,-0.03,0],flex:2}}),toracica:{rot:32,incl:6},lombar:{rot:10},...both("ombro",{flex:150,abd:8,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,-0.1,-0.03],flex:12}}),toracica:{rot:-32,flex:12},lombar:{rot:-10,flex:6},...both("ombro",{flex:35,abd:8,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.4,0]],cam:[0,1.1,1.6,0],con:1,err:{b:{...STAND({pelve:{pos:[0,-0.03,0],flex:2}}),toracica:{rot:20,incl:6},lombar:{rot:6},...both("ombro",{flex:40,abd:8,rot:0}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:0})}}},
    /* 1.19: cable pull-through — back to a low pulley, the rope between the legs; hips back, then forward to standing. Mistake: leaning back at the top */
    pullthrough:{setup:"pe",feet:{wide:0.1,giro:12},hands:"fk",holds:"corda",eq:["polia_chao"],pd:-0.75,pegada:1,
      vars:{"e.el":{holds:null,eq:["elastico"],el:"poste",pd:-0.75,py:0.25,pegada:1}},
      a:{...STAND({pelve:{pos:[0,-0.08,-0.16],flex:62}}),coluna:{flex:4},cervical:{flex:-24},...both("quadril",{abd:12,rot:-10}),...both("ombro",{flex:52,abd:-4,rot:10}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,-0.015,0],flex:0}}),...both("quadril",{abd:10,rot:-8}),...both("ombro",{flex:8,abd:-4,rot:10}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.5,1],[1.3,0]],cam:[80,0.75,1.6,0],con:1,err:{b:{...STAND({pelve:{pos:[0,-0.015,0.02],flex:-10}}),coluna:{flex:-10},...both("quadril",{abd:10,rot:-8}),...both("ombro",{flex:8,abd:-4,rot:10}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})}}},
    /* 1.19: Spanish squat — a band behind the knees anchored in front holds them back; the trunk stays upright and the shins vertical. Mistake: folding at the hips */
    espanhol:{setup:"pe",feet:{wide:0.05,giro:10},hands:"fk",eq:["faixa"],pegada:0.5,
      a:{...STAND({pelve:{pos:[0,-0.02,-0.01],flex:-3}}),...both("quadril",{abd:8,rot:-8}),...both("ombro",{flex:70,abd:10,rot:0}),...both("cotovelo",{flex:20})},
      b:{...STAND({pelve:{pos:[0,-0.38,-0.24],flex:8}}),coluna:{flex:-4},...both("quadril",{abd:12,rot:-10}),...both("ombro",{flex:80,abd:10,rot:0}),...both("cotovelo",{flex:20})},
      t:[[0.5,0],[1.6,1],[0.4,1],[1.3,0]],cam:[75,0.7,1.6,0.3],con:0,err:{b:{...STAND({pelve:{pos:[0,-0.36,-0.2],flex:45}}),coluna:{flex:4},...both("quadril",{abd:12,rot:-10}),...both("ombro",{flex:80,abd:10,rot:0}),...both("cotovelo",{flex:20})}}},
    /* 1.19: landmine press with both hands — the end of a bar pivoting on the floor, from the chest up and forward along its arc. Mistake: arching the low back */
    landmine:{setup:"pe",feet:{wide:0.05,giro:8},hands:"fk",holds:"landmine",eq:["pivo"],pegada:1,
      vars:{"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm",umAlt:true}},
      a:{...STAND({pelve:{pos:[0,-0.02,0],flex:8}}),coluna:{flex:2},...both("ombro",{flex:30,abd:20,rot:48}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:10})},
      b:{...STAND({pelve:{pos:[0,-0.02,0],flex:8}}),coluna:{flex:2},...both("cla",{prot:15}),...both("ombro",{flex:118,abd:8,rot:10}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:10})},
      t:[[0.5,0],[0.9,1],[0.4,1],[1.3,0]],cam:[70,1.15,1.9,0.5],con:1,err:{b:{pelve:{pos:[0,-0.02,0.02],flex:-4},lombar:{flex:-16},...both("cla",{prot:15}),...both("ombro",{flex:118,abd:8,rot:10}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:10})}}},
    /* 1.19: step-up with dumbbells — right foot on a 40 cm box; the body rises over it and the left foot comes up beside. Mistake: the knee caving in */
    stepup:{setup:"pe",feet:{giro:6},caixa:0.4,peLivre:{sd:"e",fim:[-0.04,0.4,0.36]},hands:"fk",holds:"db",eq:["caixa"],
      vars:{"e.ba":{hands:"bar",bar:"costas",gx:[0.34,0.31],holds:null,a:{...ARMS_SQ},b:{...ARMS_SQ}},"e.co":{holds:null,pegada:0.4}},
      a:{...STAND({pelve:{pos:[0,-0.06,0.1],flex:14}}),coluna:{flex:4},...both("quadril",{abd:5,rot:-6}),...both("ombro",{flex:4,abd:15,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,0.388,0.36],flex:2}}),...both("quadril",{abd:5,rot:-6}),...both("ombro",{flex:2,abd:15,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.4,1],[0.4,1],[1.5,0]],cam:[70,0.95,1.7,0.2],con:0,err:{joelho:20}},
    /* 1.19: inverted row — under a bar at waist height, heels on the floor, body straight; the chest comes up to the bar. Mistake: the hips sagging */
    reminv:{setup:"invertido",hands:"chao",pegar:true,gx:[0.3,0.27],eq:["barra_baixa"],
      vars:{"e.tr":{eq:[],holds:"alcas",trx:{to:"maos",y:2.3,dz:0,one:true,top:true},a:{...both("antebraco",{pron:0})},b:{...both("ombro",{flex:38,abd:12,rot:0}),...both("antebraco",{pron:0})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}},"g.ne":{a:{...both("ombro",{flex:90,abd:6,rot:0}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:38,abd:12,rot:0}),...both("antebraco",{pron:0})}},"w.fe":{gx:[0.19,0.17],a:{...both("ombro",{flex:90,abd:2,rot:0})},b:{...both("ombro",{flex:40,abd:10,rot:0})}},"w.ab":{gx:[0.4,0.36],a:{...both("ombro",{flex:88,abd:20,rot:0})},b:{...both("ombro",{flex:34,abd:34,rot:0})}}},
      a:{pelve:{pos:[0,0,0],flex:-60},coluna:{flex:0},cervical:{flex:4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:0}),...both("ombro",{flex:90,abd:10,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80})},
      b:{pelve:{pos:[0,0,0],flex:-60},coluna:{flex:0},cervical:{flex:4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:0}),...both("ombro",{flex:40,abd:20,rot:0}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:80})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.4,0]],cam:[75,0.55,1.6,0],con:1,err:{a:{...both("quadril",{flex:30,abd:4})},b:{...both("quadril",{flex:30,abd:4})}}},
    /* 1.19: wall slide with a foam roller — forearms on the roller against the wall, the arms slide up overhead. Mistake: shrugging */
    wallslide:{setup:"pe",feet:{giro:6},hands:"fk",eq:["parede"],pegada:0.3,
      a:{...STAND(),...both("ombro",{flex:88,abd:22,rot:0}),...both("cotovelo",{flex:92}),...both("antebraco",{pron:0})},
      b:{...STAND(),...both("ombro",{flex:145,abd:24,rot:0}),...both("cotovelo",{flex:30}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.2,1],[0.4,1],[1.4,0]],cam:[140,1.35,1.8,0.1],con:1,err:{b:{...both("cla",{elev:30})}}},
    /* 1.19: wrist curl — seated, forearms on the thighs, palms up; only the wrists move the bar. Mistake: moving the forearms */
    punho:{setup:"inclinado",seat:0.445,hands:"fk",holds:"bar",barra:"curta",eq:["assento"],
      vars:{"e.ha":{holds:"db",barra:null,dbS:0.55},"e.po":{barra:"cabo",eq:["assento","polia_chao"],pd:0.65},"g.pr":{a:{...both("antebraco",{pron:80})},b:{...both("antebraco",{pron:80})}}},
      a:{pelve:{pos:[0,0,0],flex:24},coluna:{flex:30},cervical:{flex:-16},...both("quadril",{flex:110,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:28,abd:-6,rot:0}),...both("cotovelo",{flex:88}),...both("antebraco",{pron:-80}),...both("punho",{flex:-55})},
      b:{pelve:{pos:[0,0,0],flex:24},coluna:{flex:30},cervical:{flex:-16},...both("quadril",{flex:110,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:28,abd:-6,rot:0}),...both("cotovelo",{flex:88}),...both("antebraco",{pron:-80}),...both("punho",{flex:60})},
      t:[[0.5,0],[0.8,1],[0.4,1],[1.2,0]],cam:[70,0.75,1.0,0.25],con:1,err:{b:{...both("ombro",{flex:42,abd:-6,rot:0}),...both("cotovelo",{flex:110}),...both("punho",{flex:40})}}},
    /* 1.20: hanging windshield wiper — hanging from the bar with the legs up, the hips turn the legs to one side, back
       through the middle and to the other (u −1…1: b is the right side, a the middle); the chest stays square. Mistake: the knees bending and the legs dropping */
    wiper:{setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.31,0.28],eq:["barra_fixa"],rise:0,
      a:{pelve:{pos:[0,0,0],flex:-2,rot:0},lombar:{flex:18,rot:0},toracica:{flex:0,rot:0},cervical:{flex:0},...both("tornozelo",{flex:-25}),...both("cla",{elev:0}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60}),...both("quadril",{flex:100,abd:2}),...both("joelho",{flex:4})},
      b:{pelve:{pos:[0,0,0],flex:-2,rot:-50},lombar:{flex:18,rot:5}/* T63: the lumbar spine turns ~5° (L1–L5 ±1° each); 45 sat on the limit and stopped dead */,toracica:{flex:0,rot:45},cervical:{flex:0},...both("tornozelo",{flex:-25}),...both("cla",{elev:0}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:60}),...both("quadril",{flex:100,abd:2}),...both("joelho",{flex:4})},
      t:[[0.5,0],[1.1,1],[0.4,1],[1.1,0],[1.1,-1],[0.4,-1],[1.1,0]],cam:[8,1.3,1.6,0],con:[1,-1],err:{a:{...both("quadril",{flex:62,abd:2}),...both("joelho",{flex:60})},b:{...both("quadril",{flex:62,abd:2}),...both("joelho",{flex:60})}}},
    /* 1.20: sissy squat — standing, the knees travel far forward while the trunk leans back: a straight line from the knees
       to the shoulders (the hips stay open), arms forward for balance. Mistake: bending at the hips (a normal squat) */
    sissy:{setup:"pe",feet:{wide:0.02,giro:6},hands:"fk",pegada:0.5,
      vars:{"e.ma":{fp:[{j:["tornozelo_d","tornozelo_e"],sh:[0.85,0.07],s:[0.34,0.08],cyl:true,arm:[-0.22,0.22],pv:[0,0,0],abs:false,post:true},{j:["joelho_d","joelho_e"],sh:[0.22,-0.08],s:[0.34,0.09],cyl:true}]}},
      a:{...STAND(),...both("ombro",{flex:20,abd:8,rot:0}),...both("cotovelo",{flex:20})},
      b:{...STAND({pelve:{pos:[0,-0.27,0.14],flex:-32}}),cervical:{flex:22},...both("quadril",{abd:8,rot:-6}),...both("ombro",{flex:55,abd:8,rot:0}),...both("cotovelo",{flex:10})},
      t:[[0.5,0],[1.8,1],[0.3,1],[1.3,0]],cam:[80,0.8,1.7,0.1],con:1,err:{b:{...STAND({pelve:{pos:[0,-0.34,-0.12],flex:35}}),...both("quadril",{abd:10,rot:-8}),...both("ombro",{flex:80,abd:8,rot:0}),...both("cotovelo",{flex:10})}}},
    /* 1.20: glute-ham raise — knees just behind the pad of the machine, feet against the plate; from the body straight and
       level the knees bend and pull it up to vertical (pelve flex + joelho flex stays 95, so the shins stay put). Mistake: bending at the hips */
    ghr:{setup:"joelhos",kY:0.95,hands:"fk",eq:["ghr"],pegada:0.5,
      a:{pelve:{pos:[0,0,0],flex:85},coluna:{flex:0},cervical:{flex:-12},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:10}),...both("tornozelo",{flex:-40}),...both("ombro",{flex:30,abd:10,rot:60}),...both("cotovelo",{flex:120})},
      b:{pelve:{pos:[0,0,0],flex:0},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:95}),...both("tornozelo",{flex:-40}),...both("ombro",{flex:30,abd:10,rot:60}),...both("cotovelo",{flex:120})},
      t:[[0.5,0],[1.6,1],[0.4,1],[2.0,0]],cam:[80,0.95,1.9,0.1],con:1,err:{a:{pelve:{pos:[0,0,0],flex:85},...both("quadril",{flex:60,abd:4}),...both("joelho",{flex:70})},b:{pelve:{pos:[0,0,0],flex:45},...both("quadril",{flex:45,abd:4}),...both("joelho",{flex:95})}}},
    /* 1.20: 45° back extension — thighs on the pad, feet under the roller (the knees stay put: setup joelhos with kY), arms
       crossed on the chest; the trunk bends down at the hips and comes back up to a straight line. Mistake: going past the line, arching the low back */
    extlombar:{setup:"joelhos",kY:0.5,hands:"fk",eq:["hiper45"],pegada:0.5,
      /* 1.40: p.90 = Roman chair (the same pad, built along the legs, ends up level when the legs are); p.ch = superman on the floor */
      vars:{"p.90":{kY:1.12,a:{pelve:{pos:[0,0,0],flex:90},...both("quadril",{flex:0,abd:4})},b:{pelve:{pos:[0,0,0],flex:162},...both("quadril",{flex:72,abd:4})},cam:[80,0.85,2.3,0.1],err:{a:{pelve:{pos:[0,0,0],flex:70},...both("quadril",{flex:-20,abd:4}),lombar:{flex:-22},cervical:{flex:-18}}}},"p.ch":{setup:"lado",kY:null,eq:[],pegada:0.2,soltos:true,a:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},lombar:{flex:0},toracica:{flex:0},cervical:{flex:0},...both("quadril",{flex:0,abd:6}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-75}),...both("ombro",{flex:178,abd:22,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:80})},b:{pelve:{pos:[0,0,0],flex:90},coluna:{flex:0},lombar:{flex:-14},toracica:{flex:-10},cervical:{flex:-4},...both("quadril",{flex:-16,abd:6}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-75}),...both("ombro",{flex:180,abd:22,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:80})},t:[[0.5,0],[1.0,1],[1.2,1],[1.4,0]],cam:[70,0.3,3.0,0],con:1,err:{a:{pelve:{pos:[0,0,0],flex:90},lombar:{flex:0},cervical:{flex:0},...both("quadril",{flex:0,abd:6})},b:{cervical:{flex:-34}}}},"e.an":{holds:"anilha",pegada:0.9,a:{...both("ombro",{flex:30,abd:8,rot:25}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:30,abd:8,rot:25}),...both("cotovelo",{flex:115}),...both("antebraco",{pron:0})}}},
      a:{pelve:{pos:[0,0,0],flex:45},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:0}),...both("ombro",{flex:30,abd:10,rot:60}),...both("cotovelo",{flex:120})},
      b:{pelve:{pos:[0,0,0],flex:125},coluna:{flex:8},cervical:{flex:0},...both("quadril",{flex:80,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:0}),...both("ombro",{flex:30,abd:10,rot:60}),...both("cotovelo",{flex:120})},
      t:[[0.5,0],[1.8,1],[0.3,1],[1.6,0]],cam:[80,0.85,1.9,0.1],con:0,err:{a:{pelve:{pos:[0,0,0],flex:25},...both("quadril",{flex:-20,abd:4}),lombar:{flex:-22},cervical:{flex:-18}}}},
    /* 1.20: reverse hyperextension — prone on the machine's pad with the hips at its end, hands on the pad's legs; the
       straight legs swing up from hanging to level with the body, pushing the roller. Mistake: going past level, arching the low back */
    revhyper:{vars:{"e.bc":{eq:["banco_brucos"]}},setup:"brucos",chaoY:0.03,hands:"fk",eq:["banco_brucos","revhyper"],pegada:0.7,
      a:{pelve:{pos:[0,0,0],flex:88},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:88,abd:4}),...both("joelho",{flex:4}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:45,abd:12,rot:0}),...both("cotovelo",{flex:40}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:88},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:2,abd:4}),...both("joelho",{flex:4}),...both("tornozelo",{flex:-10}),...both("ombro",{flex:45,abd:12,rot:0}),...both("cotovelo",{flex:40}),...both("antebraco",{pron:60})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.5,0]],cam:[80,0.85,2.0,0],con:1,err:{b:{...both("quadril",{flex:-22,abd:4}),lombar:{flex:-20}}}},
    /* 1.20: dragon flag — on the back, hands holding a bench behind the head; only the upper back stays down and the body,
       straight from the shoulders to the feet, lowers slowly to just off the floor. Mistake: bending at the hips */
    dragon:{setup:"chao",hands:"fk",maosFixas:true,soltos:true,costas:"fixo",pegada:1,eq:["banco_cabeca"],
      a:{pelve:{pos:[0,0,0],flex:-150},coluna:{flex:0},cervical:{flex:30},...both("quadril",{flex:0,abd:2}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:55,abd:16,rot:0}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:-102},coluna:{flex:0},cervical:{flex:20},...both("quadril",{flex:0,abd:2}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-20}),...both("ombro",{flex:150,abd:16,rot:0}),...both("cotovelo",{flex:40}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[2.4,1],[0.3,1],[1.3,0]],cam:[80,0.55,2.0,0],con:1,err:{b:{pelve:{pos:[0,0,0],flex:-145},...both("quadril",{flex:55,abd:2}),...both("joelho",{flex:20})}}},
    /* 1.20: wrist roller — standing, arms straight out at shoulder height; the wrists take turns rolling the handle and the
       plate climbs (u 0 → 1, three turns of each wrist), then unrolls back down. Mistake: letting the arms drop */
    roller:{setup:"pe",feet:{giro:6},hands:"fk",holds:"rolo",pegada:1,
      a:{...STAND(),...both("ombro",{flex:88,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80}),punho_d:{flex:-35},punho_e:{flex:35}},
      b:{...STAND(),...both("ombro",{flex:88,abd:6,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:80}),punho_d:{flex:35},punho_e:{flex:-35}},
      ease:{"punho_d.flex":u=>0.5-0.5*Math.cos(6*Math.PI*u),"punho_e.flex":u=>0.5-0.5*Math.cos(6*Math.PI*u)},
      t:[[0.5,0],[3.0,1],[0.4,1],[3.0,0]],cam:[60,1.15,1.6,0.3],con:[0,1],err:{a:{...both("ombro",{flex:40,abd:6,rot:0}),...both("cotovelo",{flex:30})},b:{...both("ombro",{flex:40,abd:6,rot:0}),...both("cotovelo",{flex:30})}}},
    /* 1.20: seated triceps machine — upper arms on the sloped pad, elbows at the machine's pivot, neutral handles; only
       the elbows straighten. Mistake: cutting the return short (the elbows never bend far) */
    tmaq:{setup:"inclinado",seat:0.52,hands:"fk",holds:"alcas",eq:["scott","tmaq"],
      a:{pelve:{pos:[0,0,0],flex:8},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:80,abd:10}),...both("joelho",{flex:85}),...both("ombro",{flex:55,abd:10,rot:0}),...both("cotovelo",{flex:125}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:8},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:80,abd:10}),...both("joelho",{flex:85}),...both("ombro",{flex:55,abd:10,rot:0}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.8,0]],cam:[64,1.0,1.2,0.15],con:1,err:{a:{...both("cotovelo",{flex:60})}}},
    /* 1.20: handstand push-up — upside down with the heels on the wall, hands a little wider than the shoulders; the elbows
       bend (a little forward) until the head nears the floor, then press back up. Mistake: flaring the elbows all the way out */
    hspu:{setup:"parada",hands:"chao",gx:[0.27,0.24],eq:["parede_hs"],
      vars:{"v.dp":{maoY:0.186,eq:["parede_hs","deficit_hs"],b:{pelve:{pos:[0,0,0],flex:170,rot:180},...both("ombro",{flex:106,abd:32,rot:0}),...both("cotovelo",{flex:126})},err:{b:{...both("ombro",{flex:96,abd:74,rot:0}),...both("cotovelo",{flex:126})}}}},
      a:{pelve:{pos:[0,0,0],flex:178,rot:180},coluna:{flex:0},cervical:{flex:-10},...both("quadril",{flex:0,abd:3}),...both("joelho",{flex:0}),...both("tornozelo",{flex:25}),...both("ombro",{flex:168,abd:14,rot:0}),...both("cotovelo",{flex:4}),...both("antebraco",{pron:40})},
      b:{pelve:{pos:[0,0,0],flex:170,rot:180},coluna:{flex:0},cervical:{flex:-14},...both("quadril",{flex:0,abd:3}),...both("joelho",{flex:0}),...both("tornozelo",{flex:25}),...both("ombro",{flex:125,abd:26,rot:0}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:40})},
      t:[[0.5,0],[1.6,1],[0.3,1],[1.2,0]],cam:[60,0.75,1.9,0],con:0,err:{b:{...both("ombro",{flex:110,abd:70,rot:0}),...both("cotovelo",{flex:100})}}},
    /* 1.21: Zottman curl — up with the palms up, turn them down at the top, lower slowly palms down, turn back at the
       bottom (volta). Mistake: the elbows drifting forward */
    zottman:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      a:{...STAND(),...both("ombro",{flex:6,abd:22,rot:-8}),...both("cotovelo",{flex:24}),...both("antebraco",{pron:-75})},
      b:{...STAND(),...both("ombro",{flex:22,abd:18,rot:-8}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-75})},
      volta:{antebraco_d:{pron:80},antebraco_e:{pron:80}},
      t:[[0.6,0],[1.0,1],[0.6,1],[2.4,0]],cam:[40,0.95,1.05,0],con:1,err:{b:{...both("ombro",{flex:45,abd:16,rot:-8})}}},
    /* 1.21: prone I-Y-T — face down on the incline bench, light dumbbells; each cycle raises the arms into the next letter
       (bs: I overhead, Y, T out to the sides). Mistake: shrugging */
    iyt:{setup:"brucos",hands:"fk",holds:"db",dbS:0.6,eq:["banco_brucos"],
      vars:{"e.co":{holds:null,dbS:null,pegada:0.4}},
      a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:5,elev:0}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-10,elev:10}),...both("ombro",{flex:165,abd:6,rot:-20}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      bs:[null,
        {pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-12,elev:8}),...both("ombro",{flex:160,abd:32,rot:-30}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
        {pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("cla",{prot:-18,elev:0}),...both("ombro",{flex:4,abd:88,rot:-40}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:0})}],
      t:[[0.5,0],[1.0,1],[0.8,1],[1.4,0]],cam:[120,0.9,1.5,0.1],con:1,err:{b:{...both("cla",{elev:30})}}},
    /* 1.21: banded lateral walk — half squat, band above the knees; right foot steps out, left follows, then the left leads
       back and the right follows (u 0…4, the first step lasts 0 s so 4 → 0 is the same pose). Mistake: the knees caving in */
    lateralwalk:{setup:"pe",feet:{wide:0.04,giro:8},hands:"fk",pegada:0.6,eq:["elastico_joelhos"],
      a:{...STAND({pelve:{pos:[0,-0.11,-0.06],flex:22}}),coluna:{flex:4},cervical:{flex:-14},...both("quadril",{abd:10,rot:-8}),...both("ombro",{flex:30,abd:8,rot:0}),...both("cotovelo",{flex:80})},
      b:{...STAND({pelve:{pos:[0,-0.11,-0.06],flex:22}}),coluna:{flex:4},cervical:{flex:-14},...both("quadril",{abd:10,rot:-8}),...both("ombro",{flex:30,abd:8,rot:0}),...both("cotovelo",{flex:80})},
      pes:u=>{const S=0.32,L=0.06,i=Math.min(3,Math.max(0,Math.floor(u))),f=Math.min(1,Math.max(0,u-i)),up=L*Math.sin(Math.PI*f);
        const D=[[0,-S,-S,-S,0],[0,0,-S,0,0]];/* x of the right / left foot at u = 0…4 (right = −x) */
        const xd=D[0][i]+(D[0][i+1]-D[0][i])*f,xe=D[1][i]+(D[1][i+1]-D[1][i])*f,md=D[0][i]!==D[0][i+1],me=D[1][i]!==D[1][i+1];
        return {d:[xd,md?up:0,0],e:[xe,me?up:0,0],px:(xd+xe)/2}},
      t:[[0,0],[0.8,1],[0.8,2],[0.8,3],[0.8,4]],cam:[15,0.7,2.0,0],con:[1,2,3,4],err:{joelho:24}},
    /* 1.21: jump rope — low hops on the balls of the feet, hands by the hips turning the rope; one turn per hop, the rope
       under the feet at the top of the hop (u 0 → 1, the first step lasts 0 s). Mistake: jumping too high */
    corda:{setup:"pe",feet:{wide:0.0,giro:6},hands:"fk",holds:"pular",pegada:1,
      a:{...STAND({pelve:{pos:[0,-0.03,0],flex:4}}),...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:-4,abd:28,rot:0}),...both("cotovelo",{flex:35}),...both("antebraco",{pron:20})},
      b:{...STAND({pelve:{pos:[0,0.03,0],flex:4}}),...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:-4,abd:28,rot:0}),...both("cotovelo",{flex:35}),...both("antebraco",{pron:20})},
      ease:{"pelve.pos":u=>[0,Math.sin(Math.PI*u),0]},pes:(u,err)=>{const h=(err?0.25:0.06)*Math.sin(Math.PI*u);return {d:[0,h,0],e:[0,h,0]}},
      t:[[0,0],[0.5,1]],cam:[70,0.95,2.4,0],con:[1],err:{b:{pelve:{pos:[0,0.2,0],flex:4}}}},
    /* 1.21: muscle-up — from a straight-arm hang a fast pull brings the chest to the bar, the trunk leans over it and the
       arms press to straight-arm support on top (keys + via); back down the same way. Mistake: one arm going over first */
    muscleup:{setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.26,0.24],eq:["barra_fixa"],
      vars:{"e.ar":{eq:[],trx:{to:"maos",y:3.1,ring:true,top:true}}},
      a:{pelve:{pos:[0,0,0],flex:-4,incl:0},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:10,abd:4}),...both("joelho",{flex:20}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:8,incl:0},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:15,abd:4}),...both("joelho",{flex:20}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:-12,abd:14,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:60})},
      keys:[[0,{pelve:{pos:[0,0,0],flex:-4,incl:0},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:10,abd:4}),...both("joelho",{flex:20}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:12,abd:162,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:60})}],[1,{pelve:{pos:[0,0,0],flex:-12,incl:0},coluna:{flex:-6},cervical:{flex:-10},...both("quadril",{flex:20,abd:4}),...both("joelho",{flex:25}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:5,abd:40,rot:0}),...both("cotovelo",{flex:135}),...both("antebraco",{pron:60})}],[1.4,{pelve:{pos:[0,0,0],flex:30,incl:0},coluna:{flex:10},cervical:{flex:-20},...both("quadril",{flex:40,abd:4}),...both("joelho",{flex:30}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:-35,abd:20,rot:0}),...both("cotovelo",{flex:140}),...both("antebraco",{pron:60})}],[2,{pelve:{pos:[0,0,0],flex:8,incl:0},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:15,abd:4}),...both("joelho",{flex:20}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:-12,abd:14,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:60})}]],
      via:[[0,"b",-0.04],[1,-0.11,-0.17],[1.2,0.03,-0.2],[1.4,0.15,-0.16],[2,"s",-0.15]],
      t:[[0.6,0],[0.9,1],[0.5,1.4],[0.6,2],[0.5,2],[2.2,0]],cam:[35,1.6,2.3,0],con:[1,1.4,2],err:{b:{pelve:{pos:[0,0,0],incl:10}}}},
    /* forearm plank: a straight line from the head to the heels, elbows under the shoulders — a hold */
    prancha:{vars:{"v.ma":{antebraco:false,a:{...both("cotovelo",{flex:4}),...both("ombro",{flex:82,abd:10,rot:0})},b:{...both("cotovelo",{flex:4}),...both("ombro",{flex:82,abd:10,rot:0})}}},setup:"flexao",hands:"chao",antebraco:true,gx:[0,0],
      a:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:88}),...both("antebraco",{pron:40})},
      b:{pelve:{pos:[0,0,0],flex:80},coluna:{flex:0},cervical:{flex:-4},...both("quadril",{flex:0,abd:4}),...both("joelho",{flex:0}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:85,abd:10,rot:0}),...both("cotovelo",{flex:88}),...both("antebraco",{pron:40})},
      t:[[3,0]],cam:[62,0.3,1.15,0.2],con:0,err:{a:{lombar:{flex:-16},...both("quadril",{flex:-8,abd:4})},b:{lombar:{flex:-16},...both("quadril",{flex:-8,abd:4})}}},
    /* 0.99: dumbbell fly on a flat bench — arms open in an arc with the elbows a little bent, then close over the chest */
    crucifixo:{setup:"deitado",hands:"fk",holds:"db",eq:["banco"],
      vars:{"e.po":{holds:"alcas",eq:["banco","polia_dupla"],px:1.25,py:0.35,pz:-0.05,pegada:1},"b.in":{setup:"inclinado",inc:35,eq:["banco_inc"],cam:[55,0.85,1.35,-0.15],a:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:54,abd:6,rot:0}),...both("cotovelo",{flex:14})},b:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:8,abd:72,rot:4}),...both("cotovelo",{flex:24})},err:{b:{...both("ombro",{flex:12,abd:58,rot:10}),...both("cotovelo",{flex:85})}}},"b.de":{setup:"declinado",dec:18,eq:["banco_dec"],cam:[66,0.62,1.45,-0.2],a:{pelve:{pos:[0,0,0],flex:-108},coluna:{flex:-4},cervical:{flex:10},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10}),...both("ombro",{flex:96,abd:6,rot:0}),...both("cotovelo",{flex:14})},b:{pelve:{pos:[0,0,0],flex:-108},coluna:{flex:-4},cervical:{flex:10},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10}),...both("ombro",{flex:18,abd:74,rot:4}),...both("cotovelo",{flex:24})},err:{b:{...both("ombro",{flex:24,abd:60,rot:10}),...both("cotovelo",{flex:85})}}},"b.in,e.po":{eq:["banco_inc","polia_dupla"],py:0.45,pz:-0.1},"b.de,e.po":{eq:["banco_dec","polia_dupla"],py:0.3,pz:-0.1},"l.un":{lSide:"arm",um:"d",restE:{ombro_e:{flex:10,abd:16,rot:30},cotovelo_e:{flex:95},antebraco_e:{pron:0}}},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:86,abd:6,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:14,abd:76,rot:4}),...both("cotovelo",{flex:24}),...both("antebraco",{pron:0})},
      t:[[0.6,0],[1.6,1],[0.3,1],[1.2,0]],cam:[42,0.68,1.38,-0.3],con:0,err:{b:{...both("ombro",{flex:20,abd:60,rot:10}),...both("cotovelo",{flex:85})}}},
    /* dumbbell front raise, palms down: straight arms up to shoulder height */
    elevfront:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      vars:{"e.ba":{holds:"bar",a:{...both("ombro",{flex:17,abd:8}),...both("antebraco",{pron:72})},b:{...both("ombro",{flex:88,abd:8}),...both("antebraco",{pron:72})}},"e.an":{holds:"anilha",pegada:0.9,a:{...both("ombro",{flex:18,abd:12}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:88,abd:12}),...both("antebraco",{pron:0})}},"e.po":{holds:"bar",barra:"cabo",eq:["polia_chao"],pd:-0.55},"e.po,l.un":{lSide:"arm",um:"d",holds:"alcas",barra:null,pegada:1,eq:["polia_chao"],pd:-0.55,restE:REST_E_HANG},"g.ne":{a:{...both("ombro",{flex:24,abd:18}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:88,abd:12}),...both("antebraco",{pron:0})}},"g.su":{a:{...both("antebraco",{pron:-70})},b:{...both("antebraco",{pron:-70})}},"l.un":{lSide:"arm",um:"d",restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{...STAND(),...both("ombro",{flex:17,abd:12}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:78})},
      b:{...STAND(),...both("ombro",{flex:88,abd:10}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:78})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.6,0]],cam:[50,1.0,1.15,0.1],con:1,err:{b:{pelve:{pos:[0,-0.012,0],flex:-8},coluna:{flex:-14},...both("ombro",{flex:118,abd:10})}}},
    /* lying triceps extension (skull crusher) with the curl bar: the upper arms stay still, the bar comes to the forehead */
    testa:{setup:"deitado",hands:"fk",holds:"bar",barra:"curta",eq:["banco"],
      vars:{"e.ba":{barra:null},"e.ha":{holds:"db",barra:null,a:{...both("ombro",{flex:84,abd:16,rot:0}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:100,abd:16,rot:0}),...both("antebraco",{pron:0})}},"e.po":{barra:"cabo",eq:["banco","polia_tras"],py:0.42,pz:"head"},"b.in":{setup:"inclinado",inc:35,eq:["banco_inc"],cam:[55,0.85,1.35,-0.15],a:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:58,abd:9,rot:0})},b:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:76,abd:9,rot:0}),...both("cotovelo",{flex:116})},err:{b:{...both("ombro",{flex:26,abd:22,rot:0}),...both("cotovelo",{flex:110})}}},"b.de":{setup:"declinado",dec:18,eq:["banco_dec"],cam:[66,0.62,1.45,-0.2],a:{pelve:{pos:[0,0,0],flex:-108},coluna:{flex:-4},cervical:{flex:10},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10}),...both("ombro",{flex:90,abd:9,rot:0})},b:{pelve:{pos:[0,0,0],flex:-108},coluna:{flex:-4},cervical:{flex:10},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10}),...both("ombro",{flex:104,abd:9,rot:0}),...both("cotovelo",{flex:112})},err:{b:{...both("ombro",{flex:66,abd:22,rot:0}),...both("cotovelo",{flex:110})}}},"b.in,e.po":{eq:["banco_inc","polia_tras"],py:0.85},"b.de,e.po":{eq:["banco_dec","polia_tras"],py:0.32}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:84,abd:9,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:62})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:100,abd:9,rot:0}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:62})},
      t:[[0.6,0],[1.4,1],[0.3,1],[1.1,0]],cam:[62,0.68,1.3,-0.35],con:0,err:{b:{...both("ombro",{flex:58,abd:22,rot:0}),...both("cotovelo",{flex:110})}}},
    /* barbell upright row: the bar goes up close to the body to the chest, elbows lead and end at shoulder height */
    remalta:{setup:"pe",feet:{giro:6},hands:"fk",holds:"bar",
      vars:{"e.bw":{barra:"curta"},"e.ha":{holds:"db",a:{...both("ombro",{flex:9,abd:8,rot:0})},b:{...both("ombro",{flex:14,abd:84,rot:-8})}},"e.po":{barra:"cabo",eq:["polia_chao"],pd:0.65},"e.sm":{eq:["smith"]},"w.fe":{a:{...both("ombro",{flex:9,abd:-6,rot:0})},b:{...both("ombro",{flex:14,abd:74,rot:-6}),...both("cotovelo",{flex:132})}},"w.ab":{a:{...both("ombro",{flex:11,abd:10,rot:0})},b:{...both("ombro",{flex:12,abd:92,rot:-10}),...both("cotovelo",{flex:116})}},"w.tr":{a:{...both("ombro",{flex:11,abd:10,rot:0})},b:{...both("cla",{prot:-10}),...both("ombro",{flex:12,abd:96,rot:-10}),...both("cotovelo",{flex:114})}}},
      a:{...STAND(),...both("ombro",{flex:9,abd:-2,rot:0}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:70})},
      b:{...STAND(),...both("ombro",{flex:14,abd:84,rot:-8}),...both("cotovelo",{flex:128}),...both("antebraco",{pron:70})},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.6,0]],cam:[38,1.0,1.15,0.1],con:1,err:{b:{...both("ombro",{flex:14,abd:112,rot:-8}),...both("cotovelo",{flex:132})}}},
    /* bent-over dumbbell reverse fly: trunk leaning forward, arms open out to the sides (rear deltoid) */
    crucinv:{setup:"pe",feet:{giro:6},hands:"fk",holds:"db",
      vars:{"e.po":{holds:"alcas",eq:["polia_dupla"],px:1.2,py:0.85,pz:0.65,pegada:1},"e.po,l.un":{lSide:"arm",um:"d",eq:["polia_lado"],lado:1,ph:0.85,px:null,py:null,pz:null,holds:"alcas",pegada:1,restE:{ombro_e:{flex:62,abd:8,rot:0},cotovelo_e:{flex:10},antebraco_e:{pron:0}}},"e.el":{holds:null,eq:["elastico"],el:"poste",py:0.85,pz:0.65,pegada:1},"p.se":{setup:"inclinado",seat:0.47,eq:["assento"],cam:[35,0.82,1.3,0.1],a:{pelve:{pos:[0,0,0],flex:48},coluna:{flex:4},cervical:{flex:-20},...both("quadril",{flex:114,abd:42}),...both("joelho",{flex:86}),...both("ombro",{flex:64,abd:18,rot:0})},b:{pelve:{pos:[0,0,0],flex:48},coluna:{flex:4},cervical:{flex:-20},...both("quadril",{flex:114,abd:42}),...both("joelho",{flex:86}),...both("ombro",{flex:50,abd:82,rot:0})},err:{b:{pelve:{pos:[0,0,0],flex:28},...both("ombro",{flex:20,abd:50,rot:0}),...both("cotovelo",{flex:90})}}},"p.in":{setup:"brucos",eq:["banco_brucos"],cam:[140,0.9,1.45,0],a:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:50,abd:6,rot:0}),...both("cotovelo",{flex:10})},b:{pelve:{pos:[0,0,0],flex:50},coluna:{flex:0},cervical:{flex:-6},...both("quadril",{flex:6,abd:4}),...both("joelho",{flex:8}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:6,abd:84,rot:-10}),...both("cotovelo",{flex:16})},err:{b:{pelve:{pos:[0,0,0],flex:50},...both("ombro",{flex:20,abd:64,rot:-10}),...both("cotovelo",{flex:88})}}},"p.cr":{cabCruz:true,px:1.25,py:1.52,pz:0.8,cam:[8,1.15,1.58,0],a:{...STAND({pelve:{pos:[0,-0.015,0],flex:8}}),coluna:{flex:2},cervical:{flex:-4},ombro_d:{flex:88,abd:-24,rot:8},ombro_e:{flex:82,abd:-24,rot:8},...both("cotovelo",{flex:16}),...both("antebraco",{pron:0})},b:{...STAND({pelve:{pos:[0,-0.015,0],flex:8}}),coluna:{flex:2},cervical:{flex:-4},...both("ombro",{flex:78,abd:84,rot:0}),...both("cotovelo",{flex:18}),...both("antebraco",{pron:0})},err:{b:{...STAND({pelve:{pos:[0,-0.015,0],flex:-10}}),coluna:{flex:-4},...both("ombro",{flex:25,abd:68,rot:-10}),...both("cotovelo",{flex:95})}}},"e.po,p.se":{eq:["assento","polia_dupla"],px:1.2,py:0.65,pz:0.65},"e.el,p.se":{eq:["assento","elastico"],el:"poste",py:0.65,pz:0.65},"e.po,p.in":{eq:["banco_brucos","polia_dupla"],px:1.2,py:0.65,pz:0.65},"e.el,p.in":{eq:["banco_brucos","elastico"],el:"poste",py:0.65,pz:0.65},"l.un":{lSide:"arm",um:"d",restE:{ombro_e:{flex:62,abd:8,rot:0},cotovelo_e:{flex:10},antebraco_e:{pron:0}}},"l.un,p.se":{restE:{ombro_e:{flex:52,abd:8,rot:0},cotovelo_e:{flex:10},antebraco_e:{pron:0}}},"l.un,p.in":{restE:{ombro_e:{flex:50,abd:6,rot:0},cotovelo_e:{flex:10},antebraco_e:{pron:0}}},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,-0.05,-0.15],flex:62},coluna:{flex:2},cervical:{flex:-22},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:62,abd:6,rot:0}),...both("cotovelo",{flex:14}),...both("antebraco",{pron:0})},
      b:{pelve:{pos:[0,-0.05,-0.15],flex:62},coluna:{flex:2},cervical:{flex:-22},...both("quadril",{abd:6,rot:-6}),...both("ombro",{flex:60,abd:82,rot:0}),...both("cotovelo",{flex:18}),...both("antebraco",{pron:0})},
      t:[[0.5,0],[1.0,1],[0.5,1],[1.5,0]],cam:[30,0.8,1.15,0],con:1,err:{b:{pelve:{pos:[0,-0.03,-0.1],flex:38},...both("ombro",{flex:20,abd:50,rot:0}),...both("cotovelo",{flex:90})}}},
    /* 1.00: one-arm dumbbell row (serrote) — right knee and right hand on a flat bench, left foot on the floor, the left
       arm rows one dumbbell (neutral grip) from hanging straight to beside the ribs, elbow close to the body */
    serrote:{setup:"serrote",hands:"apoio",holds:"db",um:"e",eq:["banco_serrote"],
      vars:{"e.po":{holds:"alcas",eq:["banco_serrote","polia_chao"],pd:0.75,pegada:1},"e.lm":{setup:"pe",feet:{wide:0.06,giro:10},hands:"fk",um:"d",holds:"landmine",eq:["pivo"],pegada:1,lmSide:[-1.25,0.35],cam:[45,0.75,1.6,0.05],a:{...STAND({pelve:{pos:[0,-0.08,-0.15],flex:56}}),coluna:{flex:2,rot:0},cervical:{flex:-20},quadril_e:{flex:16,abd:10,rot:-10},quadril_d:{flex:0,abd:8,rot:-6},ombro_e:{flex:50,abd:6,rot:-18},cotovelo_e:{flex:64},antebraco_e:{pron:70},ombro_d:{flex:58,abd:14,rot:0},cotovelo_d:{flex:6},antebraco_d:{pron:80}},b:{...STAND({pelve:{pos:[0,-0.08,-0.15],flex:56}}),coluna:{flex:2,rot:0},cervical:{flex:-20},quadril_e:{flex:16,abd:10,rot:-10},quadril_d:{flex:0,abd:8,rot:-6},ombro_e:{flex:50,abd:6,rot:-18},cotovelo_e:{flex:64},antebraco_e:{pron:70},ombro_d:{flex:-10,abd:52,rot:0},cotovelo_d:{flex:98},antebraco_d:{pron:80}},err:{b:{pelve:{pos:[0,-0.05,-0.12],flex:34},coluna:{rot:-26},cervical:{flex:-18}}}}},
      a:{pelve:{pos:[0,0,0],flex:72},coluna:{flex:0,rot:0},cervical:{flex:-26},quadril_d:{flex:98,abd:4},joelho_d:{flex:128},tornozelo_d:{flex:-30},quadril_e:{abd:10,rot:-8},ombro_e:{flex:74,abd:6,rot:0},cotovelo_e:{flex:6},antebraco_e:{pron:0}},
      b:{pelve:{pos:[0,0,0],flex:72},coluna:{flex:0,rot:0},cervical:{flex:-26},quadril_d:{flex:98,abd:4},joelho_d:{flex:128},tornozelo_d:{flex:-30},quadril_e:{abd:10,rot:-8},ombro_e:{flex:-8,abd:18,rot:0},cotovelo_e:{flex:102},antebraco_e:{pron:0}},
      t:[[0.5,0],[1.0,1],[0.4,1],[1.6,0]],cam:[62,0.8,1.2,0],con:1,err:{b:{coluna:{rot:-28},cervical:{flex:-20}}}},
    /* 1.00: hack squat machine — back on the sled pad (rails at `inc`° from upright), shoulders under the pads, feet on a
       platform tilted `tilt`° (toes up); the body slides down the rails `travel` m and the knees bend (solve() in the setup) */
    hack:{setup:"hack",inc:40,tilt:15,travel:0.44,hands:"fk",eq:["hack"],pegada:0.9,
      vars:{"e.pd":{inc:28,tilt:22,travel:0.5},"pe.al":{peU:0.10,travel:0.41},"pe.bx":{peU:-0.09,travel:0.44}},
      a:{pelve:{pos:[0,0,0],flex:-40},coluna:{flex:0},cervical:{flex:8},...both("quadril",{abd:8}),...both("ombro",{flex:22,abd:40,rot:-10}),...both("cotovelo",{flex:128}),...both("antebraco",{pron:20})},
      b:{pelve:{pos:[0,0,0],flex:-40},coluna:{flex:0},cervical:{flex:8},...both("quadril",{abd:8}),...both("ombro",{flex:22,abd:40,rot:-10}),...both("cotovelo",{flex:128}),...both("antebraco",{pron:20})},
      t:[[0.5,0],[1.6,1],[0.3,1],[1.1,0]],cam:[70,0.75,1.35,0.1],con:0,err:{half:0.45}},
    /* 1.00: walking lunge with dumbbells, in place (owner's choice): u 0→.25 the right foot steps out and the body goes down,
       .25→.5 up and the left foot comes through, .5→1 the same with the left leg; the planted foot slides back so the body
       stays in the middle (solve() in the setup). The first step lasts 0 s: the loop goes from u=1 straight to u=0 (same pose) */
    afundo_and:{setup:"andando",hands:"db",db:"hang",passo:0.78,sw:0.75,hu:1,
      vars:{"e.ba":{hands:"bar",bar:"costas",db:null,gx:[0.34,0.31],a:{...ARMS_SQ},b:{...ARMS_SQ}},"e.co":{hands:"fk",db:null,pegada:0.4,a:{...both("ombro",{flex:14,abd:10}),...both("cotovelo",{flex:70})},b:{...both("ombro",{flex:14,abd:10}),...both("cotovelo",{flex:70})}},"dir.fr":{modo:"fr",passo:0.8,t:[[0.5,0],[1.3,1],[0.3,1],[1.1,0]],con:1},"dir.tr":{modo:"tr",passo:0.78},"dir.cz":{modo:"cz",passo:0.76,cx:0.26,cam:[25,0.62,1.25,0],a:{...both("ombro",{flex:0,abd:14})},b:{...both("ombro",{flex:0,abd:14})}}},
      a:{...STAND({pelve:{pos:[0,0,0],flex:6}}),coluna:{flex:0},cervical:{flex:-4},...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      b:{...STAND({pelve:{pos:[0,0,0],flex:6}}),coluna:{flex:0},cervical:{flex:-4},...both("ombro",{flex:0,abd:8}),...both("cotovelo",{flex:6}),...both("antebraco",{pron:0})},
      t:[[0,0],[1.2,0.25],[0.25,0.25],[1.0,0.5],[0.2,0.5],[1.2,0.75],[0.25,0.75],[1.0,1],[0.2,1]],cam:[70,0.62,1.25,0],con:[0.5,1],err:{passo:0.5}},
    /* 1.01: variations that reuse the flat bench press and the squat — only the bench, the grip and where the bar sits change.
       Incline barbell press: bench at 35°, the bar touches the upper chest (toque "sup") and goes straight up over the shoulders */
    supino_inc:{setup:"inclinado",inc:35,hands:"bar",bar:"peito",toque:"sup",gx:[0.37,0.33],eq:["banco_inc","suportes"],
      vars:{"e.sm":{eq:["banco_inc","smith"]},"w.fe":{toque:null,gx:[0.2,0.18],a:{...both("ombro",{flex:85,abd:4,rot:0})},b:{...both("ombro",{flex:20,abd:22,rot:10}),...both("cotovelo",{flex:100})}},"w.ab":{gx:[0.45,0.41],a:{...both("ombro",{flex:80,abd:16,rot:0})},b:{...both("ombro",{flex:6,abd:68,rot:16}),...both("cotovelo",{flex:90})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}}},
      a:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:82,abd:10,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-55},coluna:{flex:-4},cervical:{flex:8},...both("quadril",{flex:40,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:8,abd:58,rot:16}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:60})},
      t:[[0.7,0],[2.0,1],[0.3,1],[1.15,0]],cam:[55,0.85,1.35,-0.15],con:0,err:{b:{...both("ombro",{flex:0,abd:88,rot:20})}}},
    /* decline press: head-down bench (`dec`°), knees hooked over the roller; the bar touches the lower chest */
    supino_dec:{setup:"declinado",dec:18,hands:"bar",bar:"peito",gx:[0.37,0.33],eq:["banco_dec","suportes"],
      vars:{"e.sm":{eq:["banco_dec","smith"]},"e.ha":{hands:"db",db:"press",bar:null,gx:[0.07,0.065],eq:["banco_dec"]},"e.ha,g.ne":{a:{...both("antebraco",{pron:0})},b:{...both("antebraco",{pron:0})}},"e.ha,g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}},"w.fe":{gx:[0.2,0.18],a:{...both("ombro",{flex:85,abd:4,rot:0})},b:{...both("ombro",{flex:20,abd:22,rot:10}),...both("cotovelo",{flex:100})}},"w.ab":{gx:[0.45,0.41],a:{...both("ombro",{flex:80,abd:16,rot:0})},b:{...both("ombro",{flex:6,abd:68,rot:16}),...both("cotovelo",{flex:90})}},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}}},
      a:{pelve:{pos:[0,0,0],flex:-108},coluna:{flex:-4},cervical:{flex:10},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10}),...both("ombro",{flex:82,abd:10,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,0,0],flex:-108},coluna:{flex:-4},cervical:{flex:10},...both("quadril",{flex:22,abd:8}),...both("joelho",{flex:112}),...both("tornozelo",{flex:10}),...both("ombro",{flex:8,abd:58,rot:16}),...both("cotovelo",{flex:95}),...both("antebraco",{pron:60})},
      t:[[0.7,0],[2.0,1],[0.3,1],[1.15,0]],cam:[66,0.62,1.45,-0.2],con:0,err:{alto:0.1}},
    /* close-grip bench press: hands about shoulder width, elbows close to the body */
    supino_fe:{setup:"deitado",hands:"bar",bar:"peito",gx:[0.2,0.18],eq:["banco","suportes"],
      vars:{"e.sm":{eq:["banco","smith"]},"b.ch":{setup:"chao",barAlto:0.08,eq:[],a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("tornozelo",{flex:0})},b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("tornozelo",{flex:0})}},"b.ch,e.sm":{eq:["smith"]},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:85,abd:4,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:20,abd:22,rot:10}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:60})},
      t:[[0.7,0],[2.0,1],[0.3,1],[1.15,0]],cam:[42,0.68,1.38,-0.3],con:0,err:{b:{...both("ombro",{flex:6,abd:80,rot:20})}}},
    /* wide-grip bench press: hands wider than shoulder width, elbows a little more flared at the bottom */
    supino_ab:{setup:"deitado",hands:"bar",bar:"peito",gx:[0.45,0.41],eq:["banco","suportes"],
      vars:{"e.sm":{eq:["banco","smith"]},"b.ch":{setup:"chao",barAlto:0.08,eq:[],a:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("tornozelo",{flex:0})},b:{pelve:{pos:[0,0,0],flex:-90},lombar:{flex:0},toracica:{flex:0},cervical:{flex:6},...both("quadril",{flex:55,abd:10}),...both("joelho",{flex:95}),...both("tornozelo",{flex:0})}},"b.ch,e.sm":{eq:["smith"]},"g.su":{a:{...both("antebraco",{pron:-75})},b:{...both("antebraco",{pron:-75})}}},
      a:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:80,abd:16,rot:0}),...both("cotovelo",{flex:2}),...both("antebraco",{pron:60})},
      b:{pelve:{pos:[0,-0.42,-0.05],flex:-90},coluna:{flex:-6},cervical:{flex:4},...SUP_LEGS,...both("ombro",{flex:6,abd:68,rot:16}),...both("cotovelo",{flex:90}),...both("antebraco",{pron:60})},
      t:[[0.7,0],[2.0,1],[0.3,1],[1.15,0]],cam:[42,0.68,1.38,-0.3],con:0,err:{b:{...both("ombro",{flex:0,abd:88,rot:20})},low:-0.14}},
    /* chin-up: supinated grip, hands narrower, elbows forward and close to the body at the top */
    /* T64: chin-up — the arms go up in front (shoulder flexion 165°) as in the real lift; raised out to the side the palm could face back only past the forearm limit, so the hand flipped round the bar mid-rep */
    barrafixa_su:{setup:"pendurado",hands:"bar",bar:"fixa",gx:[0.22,0.2],eq:["barra_fixa"],
      vars:{"e.ma":{fp:[{j:["joelho_d","joelho_e"],off:[0,-0.075,-0.1],s:[0.42,0.05,0.3],arm:[-0.27,0.27],pv:[0,-0.3,0.45],post:true}],a:{...both("quadril",{flex:2,abd:4}),...both("joelho",{flex:95}),...both("tornozelo",{flex:-40})},b:{...both("quadril",{flex:4,abd:4}),...both("joelho",{flex:95}),...both("tornozelo",{flex:-40})}},"w.fe":{gx:[0.18,0.16],a:{...both("ombro",{flex:168,abd:10,rot:0})},b:{...both("ombro",{flex:48,abd:14,rot:0})}},"w.ab":{gx:[0.38,0.34],a:{...both("ombro",{flex:150,abd:35,rot:0})},b:{...both("ombro",{flex:42,abd:40,rot:0})}}},
      a:{pelve:{pos:[0,0,0],flex:-4},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:18,abd:4}),...both("joelho",{flex:55}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:165,abd:15,rot:0}),...both("cotovelo",{flex:8}),...both("antebraco",{pron:-75})},
      b:{pelve:{pos:[0,0,0],flex:-8},coluna:{flex:-6},cervical:{flex:-12},...both("quadril",{flex:22,abd:4}),...both("joelho",{flex:60}),...both("tornozelo",{flex:-25}),...both("ombro",{flex:48,abd:22,rot:0}),...both("cotovelo",{flex:132}),...both("antebraco",{pron:-75})},
      t:[[0.6,0],[1.1,1],[0.4,1],[1.8,0]],cam:[28,1.55,1.3,0],con:1,err:{half:0.5}},
    /* front squat: the bar on the front of the shoulders (front rack, elbows high), trunk more upright */
    agach_fr:{setup:"pe",feet:{wide:0.07,giro:20},hands:"bar",bar:"frente",gx:[0.25,0.23],eq:["stands"],
      a:{pelve:{pos:[0,-0.035,0],flex:2},coluna:{flex:-3},cervical:{flex:-12},...both("quadril",{abd:12,rot:-12}),...both("ombro",{flex:118,abd:16,rot:0}),...both("cotovelo",{flex:150}),...both("antebraco",{pron:-20})},
      b:{pelve:{pos:[0,-0.42,-0.06],flex:22},coluna:{flex:-6},cervical:{flex:-14},...both("quadril",{abd:18,rot:-15}),...both("ombro",{flex:118,abd:16,rot:0}),...both("cotovelo",{flex:150}),...both("antebraco",{pron:-20})},
      t:[[0.7,0],[2.0,1],[0.35,1],[1.25,0]],cam:[60,0.86,1.22,0],con:0,err:{b:{pelve:{pos:[0,-0.38,-0.12],flex:42},coluna:{flex:4},...both("ombro",{flex:60,abd:18,rot:0})}}},
    /* sumo squat: feet wide and turned out, knees out over the toes, trunk a little more upright */
    agach_su:{setup:"pe",feet:{wide:0.2,giro:35},hands:"bar",bar:"costas",gx:[0.34,0.31],eq:["stands"],
      vars:{"e.sm":{eq:["smith"],feet:{wide:0.2,giro:35},a:{pelve:{pos:[0,-0.06,0],flex:4}},b:{pelve:{pos:[0,-0.38,-0.02],flex:28}}},"e.ha":{hands:"fk",bar:null,eq:[],holds:"db",dbCen:"Y",a:{...both("ombro",{flex:40,abd:14,rot:32}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:40,abd:14,rot:32}),...both("cotovelo",{flex:118}),...both("antebraco",{pron:0})}},"e.ze":{hands:"fk",bar:null,eq:[],holds:"bar",gx:[0.22,0.2],a:{...both("ombro",{flex:44,abd:12,rot:36}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-10})},b:{...both("ombro",{flex:44,abd:12,rot:36}),...both("cotovelo",{flex:120}),...both("antebraco",{pron:-10})}},"e.bf":{bar:"frente",gx:[0.25,0.23],a:{pelve:{pos:[0,-0.06,0],flex:2},coluna:{flex:-3},cervical:{flex:-12},...both("ombro",{flex:118,abd:16,rot:0}),...both("cotovelo",{flex:150}),...both("antebraco",{pron:-20})},b:{pelve:{pos:[0,-0.38,-0.05],flex:22},coluna:{flex:-6},cervical:{flex:-14},...both("ombro",{flex:118,abd:16,rot:0}),...both("cotovelo",{flex:150}),...both("antebraco",{pron:-20})}},"e.ct":{hands:"fk",bar:null,eq:[],pegada:0.3,fp:[{j:["quadril_d","quadril_e"],belt:true,off:[0,0.06,0.01],s:[0.19,0.022],chain:true,pv:[0,0.06,0.1],abs:true}],a:{...both("ombro",{flex:30,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:55,abd:10,rot:0}),...both("cotovelo",{flex:20}),...both("antebraco",{pron:0})}}},
      a:{pelve:{pos:[0,-0.06,-0.01],flex:4},coluna:{flex:-3},cervical:{flex:0},quadril_d:{abd:22,rot:-25},quadril_e:{abd:22,rot:-25},...ARMS_SQ},
      b:{pelve:{pos:[0,-0.38,-0.09],flex:30},coluna:{flex:-4},cervical:{flex:-8},quadril_d:{abd:32,rot:-30},quadril_e:{abd:32,rot:-30},...ARMS_SQ},
      t:[[0.7,0],[2.0,1],[0.35,1],[1.25,0]],cam:[0,0.86,1.3,0],con:0,err:{joelho:30}},
    /* seated dumbbell shoulder press, bench upright (~80°) */
    desenv_h:{setup:"inclinado",inc:80,hands:"db",db:"ohp",gx:[0.06,0.055],eq:["banco_inc"],
      /* 1.43: Arnold = starts with the dumbbells in front of the face, palms in, and turns out on the way up; Z press = seated
         on the floor, legs straight, no bench */
      vars:{"g.ar":{a:{...both("ombro",{flex:80,abd:8,rot:0}),...both("cotovelo",{flex:140}),...both("antebraco",{pron:-70})}},"p.pe":{setup:"pe",feet:{giro:6},eq:[],a:{...STAND()},b:{...STAND()}},"p.zp":{setup:"chao",soltos:true,eq:[],cam:[60,0.75,1.5,0],a:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:88,abd:10}),...both("joelho",{flex:2}),...both("tornozelo",{flex:-10})},b:{pelve:{pos:[0,0,0],flex:-2},coluna:{flex:0},cervical:{flex:0},...both("quadril",{flex:88,abd:10}),...both("joelho",{flex:2}),...both("tornozelo",{flex:-10})}},"e.ba":{hands:"bar",bar:"press",db:null,gx:[0.27,0.245],eq:["banco_inc"],a:{...both("ombro",{flex:55,abd:55,rot:-40}),...both("cotovelo",{flex:125}),...both("antebraco",{pron:40})},b:{...both("ombro",{flex:165,abd:18,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:40})}},"e.ba,p.zp":{eq:[]},"e.sm":{hands:"bar",bar:"press",db:null,gx:[0.27,0.245],eq:["banco_inc","smith"],a:{...both("ombro",{flex:55,abd:55,rot:-40}),...both("cotovelo",{flex:125}),...both("antebraco",{pron:40})},b:{...both("ombro",{flex:165,abd:18,rot:0}),...both("cotovelo",{flex:10}),...both("antebraco",{pron:40})}},"e.ba,g.su":{a:{...both("antebraco",{pron:-55})},b:{...both("antebraco",{pron:-55})}},"e.sm,g.su":{a:{...both("antebraco",{pron:-55})},b:{...both("antebraco",{pron:-55})}},"g.ne":{a:{...both("ombro",{flex:24,abd:66,rot:-10}),...both("antebraco",{pron:0})},b:{...both("ombro",{flex:20,abd:165,rot:0}),...both("antebraco",{pron:0})}},"g.su":{a:{...both("ombro",{flex:30,abd:58,rot:10}),...both("antebraco",{pron:-55})},b:{...both("ombro",{flex:24,abd:162,rot:10}),...both("antebraco",{pron:-55})}},"l.un":{lSide:"arm",um:"d",restE:REST_E_SEAT},"l.un,p.pe":{restE:REST_E_HANG},"l.al":{lSide:"arm"}},
      a:{pelve:{pos:[0,0,0],flex:-10},coluna:{flex:-2},cervical:{flex:0},...both("quadril",{flex:82,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:20,abd:80,rot:-60}),...both("cotovelo",{flex:100}),...both("antebraco",{pron:50})},
      b:{pelve:{pos:[0,0,0],flex:-10},coluna:{flex:-2},cervical:{flex:0},...both("quadril",{flex:82,abd:16}),...both("joelho",{flex:85}),...both("ombro",{flex:20,abd:165,rot:-10}),...both("cotovelo",{flex:12}),...both("antebraco",{pron:50})},
      t:[[0.6,0],[1.1,1],[0.3,1],[1.8,0]],cam:[35,1.0,1.2,-0.1],con:1,err:{b:{coluna:{flex:-16},cervical:{flex:-10}}}}};
  /* the dumbbell (≈ 20 kg, rubber hexagon heads) — the handle along x */
  function dumbbell(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),dk=eqMat(0x9ea3aa,.6,.42),ru=eqMat(0x2a2d32,0,.72);
    const cyl=(r,len,x,mat,seg=20,idk="bar")=>{const geo=new THREE.CylinderGeometry(r,r,len,seg);geo.rotateZ(Math.PI/2);const o=eqMesh(geo,mat,idk,g);o.position.x=x;return o};
    cyl(0.016,0.13,0,dk);for(const s of [-1,1]){cyl(0.024,0.012,s*0.071,st);const h=cyl(0.075,0.09,s*0.122,ru,6,"plate");h.rotation.x=Math.PI/6;cyl(0.03,0.006,s*0.17,st,20)}
    return g}
  /* adjustable bench: seat (flat) + back pad at `ang`° from horizontal, built to touch the body (seat under the glutes,
     back pad along the back) */
  function adjBench(g,seatTop,seatZ0,seatZ1,pivot,ang,backLen){const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),w=0.13,h=0.03,r=0.018,bs=0.009;
    const padGeo=len=>{const sh=new THREE.Shape();sh.moveTo(-w+r,-h);sh.lineTo(w-r,-h);sh.quadraticCurveTo(w,-h,w,-h+r);sh.lineTo(w,h-r);sh.quadraticCurveTo(w,h,w-r,h);sh.lineTo(-w+r,h);sh.quadraticCurveTo(-w,h,-w,h-r);sh.lineTo(-w,-h+r);sh.quadraticCurveTo(-w,-h,-w+r,-h);
      const geo=new THREE.ExtrudeGeometry(sh,{depth:len-2*bs,bevelEnabled:true,bevelThickness:bs,bevelSize:bs,bevelSegments:3,curveSegments:5});geo.translate(0,0,-(len-2*bs)/2);return geo};
    const sl=seatZ1-seatZ0,seat=eqMesh(padGeo(sl),pad,"pad",g);seat.position.set(0,seatTop-h-bs,(seatZ0+seatZ1)/2);
    /* back pad: its top face passes through pivot (y,z) and goes back/up at ang */
    const a=THREE.MathUtils.degToRad(ang),dir=new THREE.Vector3(0,Math.sin(a),-Math.cos(a)),nrm=new THREE.Vector3(0,Math.cos(a),Math.sin(a));
    const back=eqMesh(padGeo(backLen),pad,"pad",g);back.rotation.x=a;back.position.set(0,pivot.y,pivot.z).addScaledVector(dir,backLen/2+0.02).addScaledVector(nrm,-(h+bs));
    /* frame: seat post, a rail on the floor, a strut under the back pad */
    const sb=seatTop-2*(h+bs),zc=(seatZ0+seatZ1)/2;ebox(g,0.06,sb-0.03,0.06,0,(sb-0.03)/2,zc,fr,"frame");
    const zb=pivot.z-Math.cos(a)*backLen*0.55,yb=pivot.y+Math.sin(a)*backLen*0.55-(h+bs)*2;
    ebox(g,0.06,0.04,Math.abs(zb-zc)+0.5,0,0.02,(zb+zc)/2,fr,"frame");ebox(g,0.46,0.04,0.06,0,0.02,zc+0.2,fr,"frame");ebox(g,0.46,0.04,0.06,0,0.02,zb-0.15,fr,"frame");
    const sh2=new THREE.Vector3(0,Math.max(0.1,yb),zb),bot=new THREE.Vector3(0,0.04,zb-0.05),mid=sh2.clone().add(bot).multiplyScalar(0.5),L=sh2.distanceTo(bot);
    const st=ebox(g,0.05,L,0.05,0,mid.y,mid.z,fr,"frame");st.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),sh2.clone().sub(bot).normalize())}
  /* 0.84: a pull-up bar (32 mm) between two posts, at height H, x ±0.62 */
  function pullBar(g,H,gx){const fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x2a2d32,0,.8);
    if(gx){for(const s of [-1,1]){const sideL=Math.max(0.05,0.68-gx),side=eqMesh(new THREE.CylinderGeometry(0.016,0.016,sideL,20).rotateZ(Math.PI/2),st,"bar",g);side.position.set(s*(gx+sideL/2),H,0);
      const h=eqMesh(new THREE.CylinderGeometry(0.016,0.016,0.18,20).rotateX(Math.PI/2),ru,"bar",g);h.position.set(s*gx,H,0.03)}}
    else{const geo=new THREE.CylinderGeometry(0.016,0.016,1.36,24);geo.rotateZ(Math.PI/2);const b=eqMesh(geo,st,"bar",g);b.position.set(0,H,0)}
    for(const s of [-1,1]){ebox(g,0.06,H+0.1,0.06,s*0.68,(H+0.1)/2,0,fr,"frame");ebox(g,0.07,0.035,0.7,s*0.68,0.0175,0,fr,"frame")}ebox(g,1.42,0.06,0.06,0,H+0.12,0,fr,"frame")}
  function cabBar(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x2a2d32,0,.8);
    const c=(r,len,x,mat)=>{const geo=new THREE.CylinderGeometry(r,r,len,18);geo.rotateZ(Math.PI/2);const o=eqMesh(geo,mat,"bar",g);o.position.x=x;return o};
    c(0.0135,0.18,0,st);for(const s of [-1,1]){c(0.016,0.16,s*0.16,ru);c(0.02,0.015,s*0.245,st)}
    const ring=eqMesh(new THREE.TorusGeometry(0.016,0.004,8,16),st,"bar",g);ring.position.y=0.018;return g}
  /* 0.85: cable station pieces. setCyl puts a unit cylinder (along y) between two points */
  function fpC(f){const av=n=>f.j.reduce((a,j)=>a.add(jp(n?n+j.slice(-2):j)),new THREE.Vector3()).multiplyScalar(1/f.j.length);let c;
    if(f.sh){const kn=av("joelho"),an=av("tornozelo"),sh=an.clone().sub(kn),L=sh.length();sh.normalize();c=kn.addScaledVector(sh,L*f.sh[0]).addScaledVector(sh.clone().cross(X).normalize(),f.sh[1])}/* along the shin, f.sh = [part of the way to the ankle, out to the front (+) or back (-)] */
    else c=av();if(f.pf)c.add(new THREE.Vector3(0,0,1).applyQuaternion(wq(rig.G.pelve)).multiplyScalar(f.pf));if(f.off)c.add(new THREE.Vector3(...f.off));if(!f.cx)c.x=f.off?f.off[0]:0;return c}/* 1.42: where a riding pad sits */
  function setCyl(o,a,b){const v=b.clone().sub(a),L=v.length()||1e-4;o.position.copy(a).addScaledVector(v,0.5);o.quaternion.setFromUnitVectors(Y,v.multiplyScalar(1/L));o.scale.set(1,L,1)}
  function cableMesh(g){return eqMesh(new THREE.CylinderGeometry(0.0028,0.0028,1,8),eqMat(0x1b1d20,0.2,0.5),"bar",g)}
  /* a straight lat bar (1,2 m) with rubber grips, its ends bent a little down */
  function latBar(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x2a2d32,0,.8);
    const c=(r,len,x,mat)=>{const geo=new THREE.CylinderGeometry(r,r,len,20);geo.rotateZ(Math.PI/2);const o=eqMesh(geo,mat,"bar",g);o.position.x=x;return o};
    c(0.0135,0.62,0,st);for(const s of [-1,1]){c(0.0165,0.24,s*0.43,ru);const e=c(0.0135,0.12,s*0.6,st);e.rotation.z=s*0.35;e.position.y=-0.02}
    const ring=eqMesh(new THREE.TorusGeometry(0.018,0.004,8,16),st,"bar",g);ring.position.y=0.02;return g}
  /* the V handle for rows: two short vertical grips at ±4,5 cm joined in front, where the cable hooks */
  function vHandle(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x2a2d32,0,.8);
    for(const s of [-1,1]){const gr=eqMesh(new THREE.CylinderGeometry(0.016,0.016,0.12,18),ru,"bar",g);gr.position.x=s*0.045;
      const arm=eqMesh(new THREE.BoxGeometry(0.012,0.012,0.12),st,"bar",g);arm.position.set(s*0.024,0,0.05);arm.rotation.y=-s*0.37}
    const ring=eqMesh(new THREE.TorusGeometry(0.016,0.004,8,16),st,"bar",g);ring.position.set(0,0,0.11);ring.rotation.y=Math.PI/2;return g}
  /* the triceps rope: a knot (metal end) and two short ropes to the hands, with rubber ends */
  function rope(){const g=new THREE.Group(),rm=eqMat(0x2b2f36,0,.9),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x1e2023,0,.8);
    const k=eqMesh(new THREE.SphereGeometry(0.02,14,10),st,"bar",g),r1=eqMesh(new THREE.CylinderGeometry(0.012,0.012,1,12),rm,"bar",g),r2=eqMesh(new THREE.CylinderGeometry(0.012,0.012,1,12),rm,"bar",g);
    const e1=eqMesh(new THREE.SphereGeometry(0.022,12,10),ru,"bar",g),e2=eqMesh(new THREE.SphereGeometry(0.022,12,10),ru,"bar",g);
    g.userData.set=(kp,a,b,drop=0.06)=>{k.position.copy(kp);const lo=v=>v.clone().add(new THREE.Vector3(0,-drop,0));setCyl(r1,kp,lo(a));setCyl(r2,kp,lo(b));e1.position.copy(lo(a));e2.position.copy(lo(b))};return g}
  /* 0.98: a single D handle (rubber grip + steel loop) for crossovers */
  function dHandle(){const g=new THREE.Group(),st=eqMat(0xc9cdd3,.6,.3),ru=eqMat(0x2a2d32,0,.8);const gr=eqMesh(new THREE.CylinderGeometry(0.016,0.016,0.11,18).rotateZ(Math.PI/2),ru,"bar",g);
    const lp=eqMesh(new THREE.TorusGeometry(0.06,0.006,8,24,Math.PI),st,"bar",g);lp.rotation.x=Math.PI/2;lp.position.z=0;return g}
  /* parallel bars for dips: two 60 cm bars along z on posts */
  function parBars(g,H,gx){const fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3);for(const s of [-1,1]){const b=eqMesh(new THREE.CylinderGeometry(0.022,0.022,0.7,24).rotateX(Math.PI/2),st,"bar",g);b.position.set(s*gx,H,0);
    for(const z of [-0.3,0.3])ebox(g,0.05,H,0.05,s*gx,H/2,z,fr,"frame");ebox(g,0.06,0.04,0.8,s*gx,0.02,0,fr,"frame")}}
  /* a cable tower: a column with the weight stack, the pulley at (x, y, z) facing -z or +z (dir), optional top arm reaching back */
  function cableTower(g,pul,colZ,armBack){const fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3),wt=eqMat(0x24272b,.3,.55),H=Math.max(2.15,pul.y+0.12);
    for(const s of [-1,1])ebox(g,0.06,H,0.06,s*0.22,H/2,colZ,fr,"frame");ebox(g,0.5,0.06,0.06,0,H,colZ,fr,"frame");ebox(g,0.6,0.04,0.55,0,0.02,colZ,fr,"frame");
    for(let i=0;i<12;i++)ebox(g,0.3,0.045,0.11,0,0.08+i*0.05,colZ,wt,"frame");ebox(g,0.012,0.9,0.012,0,0.5,colZ,st,"frame");
    if(armBack){const L=Math.abs(colZ-pul.z);ebox(g,0.08,0.08,L+0.06,0,pul.y+0.08,(colZ+pul.z)/2,fr,"frame")}
    else ebox(g,0.06,0.06,Math.abs(colZ-pul.z)+0.04,0,pul.y,(colZ+pul.z)/2,fr,"frame");
    const w=eqMesh(new THREE.CylinderGeometry(0.045,0.045,0.025,24),st,"bar",g);w.rotation.z=Math.PI/2;w.position.copy(pul);
    for(const s of [-1,1])ebox(g,0.006,0.1,0.1,s*0.02,pul.y,pul.z,fr,"frame")}
  /* 1.50/1.51: architectural weight-stack tower + tubular floor rails & side-assembly helpers for dedicated machines */
  function buildMaqTower(g,pz,zb,H,seatFrZ,zs,fr,st,wt,sh,openFeet){
    if(openFeet){for(const s of [-1,1]){const z0=Math.min(zb-0.08,seatFrZ),z1=Math.max(zb+0.08,seatFrZ);ebox(g,0.06,0.04,z1-z0,s*0.36,0.02,(z0+z1)/2,fr,"frame")}
    } else {
      const zMin=Math.min(zb-0.08,seatFrZ),zMax=Math.max(zb+0.08,seatFrZ);
      ebox(g,0.06,0.04,zMax-zMin,0,0.02,(zMin+zMax)/2,fr,"frame");
      ebox(g,0.52,0.04,0.06,0,0.02,seatFrZ,fr,"frame");
    }
    ebox(g,0.68,0.04,0.06,0,0.02,zb,fr,"frame");
    for(const s of [-1,1]){ebox(g,0.06,0.04,0.42,s*0.31,0.02,zb,fr,"frame");ebox(g,0.055,H,0.065,s*0.22,H/2,zb,fr,"frame");ebox(g,0.012,H-0.12,0.012,s*0.095,H/2,zb,st,"frame")}
    ebox(g,0.52,0.065,0.10,0,H,zb,fr,"frame");ebox(g,0.38,0.03,0.14,0,0.045,zb,fr,"frame");
    for(let i=0;i<4;i++)ebox(g,0.3,0.036,0.11,0,0.08+i*0.048,zb,wt,"frame");
    ebox(g,0.011,H-0.14,0.011,0,H/2,zb,st,"frame");
    ebox(g,0.34,H*0.56,0.012,0,H*0.29+0.04,zb-zs*0.075,sh,"frame");ebox(g,0.34,0.09,0.012,0,H-0.11,zb-zs*0.075,sh,"frame")}
  /* points of the body's surface: the farthest along a direction (CPU skinning of a sample of the vertices) */
  /* 0.84: the skin point farthest along dir among the vertices within ±band of c along the axis ax (e.g. the front of the hips) */
  /* 0.85: the bones (rigRoot) hang from the scene, not from root — update both, or the skin is measured on an older pose */
  const updW=()=>{root.updateMatrixWorld(true);if(rigRoot)rigRoot.updateMatrixWorld(true)};
  function skinAt(keys,c,ax,dir,band,xw){xw=xw||0.12;let best=-9,bp=c.clone();const v=new THREE.Vector3();updW();
    for(const k of keys){const o=parts[k];if(!o)continue;const n=o.geometry.attributes.position.count;for(let i=0;i<n;i++){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);
      const t=v.clone().sub(c);if(Math.abs(t.dot(ax))>band||Math.abs(t.x)>xw)continue;const d=t.dot(dir);if(d>best){best=d;bp=v.clone()}}}return bp}
  /* the height of the skin's lowest part: the 20th lowest vertex, so one stray vertex does not count */
  function lowY(keys){const L=[];const v=new THREE.Vector3();updW();for(const k of keys){const o=parts[k];if(!o)continue;const n=o.geometry.attributes.position.count;for(let i=0;i<n;i++){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);if(v.y<0.15)L.push(v.y)}}L.sort((a,b)=>a-b);return L.length?L[Math.min(19,L.length-1)]:9}
  function farthest(keys,dir){let best=-9,bp=null;const v=new THREE.Vector3();updW();
    for(const k of keys){const o=parts[k];if(!o)continue;const n=o.geometry.attributes.position.count,st=Math.max(1,Math.floor(n/1500));
      for(let i=0;i<n;i+=st){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);const d=v.dot(dir);if(d>best){best=d;bp=v.clone()}}}
    return {d:best,p:bp}}
  const BACKK=["dorsal_superior","dorsal_inferior","trapezio_medio","trapezio_inferior","eretores","infraespinhal","redondo_maior"],GLUTK=["gluteo_maximo","isquio_biceps_femoral","isquio_semi"];
  const merge=(a,b)=>{if(!b)return a;const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==="object"&&!Array.isArray(b[k])&&a[k]?merge(a[k],b[k]):b[k];return o};
  const tlen=t=>t.reduce((s,x)=>s+x[0],0);
  function phaseAt(t,T){const L=tlen(T);t=((t%L)+L)%L;let u0=T[T.length-1][1];for(const [d,u] of T){if(t<d)return u0+(u-u0)*sm(t/d);t-=d;u0=u}return u0}
  /* which step of the timeline is playing (for the phase label): index into T and the fraction of it */
  /* 0.93: the time in the timeline where the movement is at u (a hold at u → its middle; else the first stretch that passes u),
     so a still frame shows the right phase in the chip ("em cima", "desce"…) and playing goes on from there */
  function timeAt(u,T){let t=0,u0=T[T.length-1][1];for(const [d,v] of T){if(Math.abs(v-u0)<1e-6&&Math.abs(v-u)<1e-6)return t+d*0.5;t+=d;u0=v}
    t=0;u0=T[T.length-1][1];for(const [d,v] of T){if(Math.abs(v-u0)<1e-6){}
      else if((u-u0)*(u-v)<=0){const g=(u-u0)/(v-u0);let a=0,c=1;for(let k=0;k<30;k++){const mm=(a+c)/2;if(sm(mm)<g)a=mm;else c=mm}return t+d*(a+c)/2}
      t+=d;u0=v}return 0}
  function stepAt(t,T){const L=tlen(T);t=((t%L)+L)%L;for(let i=0;i<T.length;i++){if(t<T[i][0])return [i,t/T[i][0]];t-=T[i][0]}return [T.length-1,1]}
  /* 0.81 (owner: "a mão parece que está segurando o vento na frente da barra"): the grip is placed by the fingers. With the
     hand closed (pegada 1) the middle finger's knuckle, middle and end joints lie on a circle around the bar: its centre
     is where the bar must be, and the circle's axis is the bar's direction. Each pass: turn the forearm (pronation, the
     nearer of the two ways) so that axis lies along the bar/handle, then move the wrist target by what is still missing.
     0.83: any target point and handle direction per hand (barbell, dumbbells). */
  function hook(sd){const a0=rig.G["mcf3_"+sd],b0=rig.G["ifp3_"+sd],c0=rig.G["ifd3_"+sd];
    if(c0&&b0&&a0&&c0.parent===b0&&b0.parent===a0){c0.updateWorldMatrix(true,false);
      var a=new THREE.Vector3().setFromMatrixPosition(a0.matrixWorld),b=new THREE.Vector3().setFromMatrixPosition(b0.matrixWorld),c=new THREE.Vector3().setFromMatrixPosition(c0.matrixWorld)}
    else{var a=jp("mcf3_"+sd),b=jp("ifp3_"+sd),c=jp("ifd3_"+sd)}
    const ab=b.clone().sub(a),ac=c.clone().sub(a),n=ab.clone().cross(ac),n2=n.lengthSq();
    const ctr=a.clone().add(n.clone().cross(ab).multiplyScalar(ac.lengthSq()).add(ac.clone().cross(n).multiplyScalar(ab.lengthSq())).multiplyScalar(1/(2*n2)));
    return {c:ctr,ax:n.normalize()}}
  const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1);
  function gripTo(P,T){P.ik=P.ik||{};
    for(const [sd,pt] of T){const w=jp("punho_"+sd),f=w.clone().sub(jp("cotovelo_"+sd)).normalize();P.ik["mao_"+sd]=pt.clone().sub(f.multiplyScalar(0.075)).toArray()}
    rigPose(P);
    for(let it=0;it<4;it++){
      for(const [sd,,dir] of T){const id="antebraco_"+sd,J=rig.J[id],pm=J&&J.mov.find(m=>m.id==="pron");
        if(pm){const fa=jp("punho_"+sd).sub(jp(id)).normalize(),h=hook(sd),pr=v=>v.clone().sub(fa.clone().multiplyScalar(v.dot(fa))).normalize();
          const a=pr(h.ax),b=pr(dir);let ang=Math.atan2(fa.dot(a.clone().cross(b)),a.dot(b));if(ang>Math.PI/2)ang-=Math.PI;if(ang<-Math.PI/2)ang+=Math.PI;
          const ew=new THREE.Vector3().fromArray(pm.eixo).normalize().applyQuaternion(wq(rig.G[id].parent)),sg=Math.sign(ew.dot(fa))||1;
          const cur=(P[id]&&P[id].pron!=null)?P[id].pron:pm.repouso,cl=v=>Math.min(pm.max,Math.max(pm.min,v)),R2D=THREE.MathUtils.radToDeg;let pv=cl(cur+sg*R2D(ang));
          /* T63: the bar is a line, so the hand can wrap it from either side (ang or ang∓180°); picking the smaller turn every frame flipped
             the hand round the bar mid-rep (pull-up at half way: the little finger jumped 7 cm). The side used in the last frame wins now */
          const ovh=MOT&&MOT.d&&(MOT.d.setup==="pendurado"||MOT.d.bar==="puxada"),ref=MOT&&MOT.prs?MOT.prs[sd]:null;if(it===0){const r1=cur+sg*R2D(ang),r2=cur+sg*R2D(ang-Math.sign(ang||1)*Math.PI),p2=cl(r2);
            /* first frame, hanging from / pulling an overhead bar: the side that gives the grip the pose asks for (the old smaller-turn choice started the pull-up as a chin-up and flipped mid-rep). Elsewhere (bench…) the smaller turn, as before */
            if(ref!=null){if(Math.abs(p2-ref)<Math.abs(pv-ref))pv=p2}else if(ovh&&Math.abs(cur)>=20){
              /* overhead bar: the pose's own forearm turn says the grip (+ = overhand, palm forward; − = underhand, palm back);
                 take the side whose palm faces that way */
              const palmZ=v=>{P[id]={...(P[id]||{}),pron:v};rigPose(P);const w=jp("punho_"+sd),a2=jp("mcf2_"+sd).sub(w),c2=jp("mcf5_"+sd).sub(w);return a2.cross(c2).z*(sd==="d"?1:-1)};
              const want=Math.sign(cur),z1=palmZ(pv),z2=palmZ(p2);if(Math.sign(z1)!==want&&Math.sign(z2)===want)pv=p2}}
          P[id]={...(P[id]||{}),pron:pv}}}
      rigPose(P);
      let worst=0;for(const [sd,pt] of T){const dv=pt.clone().sub(hook(sd).c);worst=Math.max(worst,dv.length());P.ik["mao_"+sd]=new THREE.Vector3().fromArray(P.ik["mao_"+sd]).add(dv).toArray()}
      rigPose(P);if(worst<0.002)break}
    MOT.prs=MOT.prs||{};for(const [sd] of T){const q=P["antebraco_"+sd];if(q&&q.pron!=null)MOT.prs[sd]=q.pron}
    MOT.grip=Math.max(...T.map(([sd,pt])=>hook(sd).c.distanceTo(pt)))}
  /* 0.81: the front of the legs, measured once on the body at rest (the most forward point of the shin and of the thigh
     at each tenth of their length), follows the pose; a hanging bar stays in front of it */
  function legFront(){const out={};const pts=[];for(const [k,o] of Object.entries(parts)){if(/^(osso|fundo|base|pele|pele_n|cabeca|mama.*|deco)$/.test(k))continue;
      const a=o.geometry.attributes.position,v=new THREE.Vector3();o.updateWorldMatrix(true,false);const st=Math.max(1,Math.floor(a.count/6000));
      for(let i=0;i<a.count;i+=st){v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);if(v.y<1.0)pts.push(v.x,v.y,v.z)}}
    for(const sd of ["d","e"])for(const [seg,A,B] of [["coxa","quadril_"+sd,"joelho_"+sd],["perna","joelho_"+sd,"tornozelo_"+sd]]){
      const a=rig.C0[A],b=rig.C0[B],ab=b.clone().sub(a),L2=ab.lengthSq(),f=new Array(11).fill(0),p=new THREE.Vector3();
      for(let i=0;i<pts.length;i+=3){p.set(pts[i],pts[i+1],pts[i+2]);const t=p.clone().sub(a).dot(ab)/L2;if(t<0||t>1)continue;const q=a.clone().addScaledVector(ab,t),d=p.clone().sub(q);
        if(Math.abs(d.x)>0.09||d.length()>0.16)continue;const bin=Math.round(t*10);f[bin]=Math.max(f[bin],d.z)}
      out[seg+"_"+sd]={A,B,f}}
    return out}
  /* 0.99: thigh and shin points are chained per side (a bar exactly at knee height fell in the gap between them) */
  function barClear(m,y){let z=-9;for(const sd of ["d","e"]){let prev=null;for(const seg of ["coxa_","perna_"]){const L=m.legs[seg+sd];if(!L)continue;const g=rig.G[L.A],a=jp(L.A),b=jp(L.B),fr=new THREE.Vector3(0,0,1).applyQuaternion(wq(g));
      for(let i=0;i<=10;i++){const p=a.clone().lerp(b,i/10).addScaledVector(fr,L.f[i]);if(prev&&(prev.y-y)*(p.y-y)<=0&&prev.y!==p.y){const k=(y-prev.y)/(p.y-prev.y);z=Math.max(z,prev.z+(p.z-prev.z)*k)}prev=p}}}
    return z}
  function easeP(P,d,b,u){const E=d.ease;if(!E)return;for(const [path,f] of Object.entries(E)){const [j,mv]=path.split("."),k=f(u),A=d.a[j]&&d.a[j][mv],B=b[j]&&b[j][mv];if(A==null||B==null)continue;
      P[j][mv]=Array.isArray(A)?A.map((x,i)=>x+(B[i]-x)*k[i]):A+(B-A)*k}}
  /* a hanging bar: where the straight arms reach (shoulder → closed hand), in front of the legs (and on the floor at most) */
  function hangBar(m,zMin,floor){let by=floor?0.225:0,bz=zMin;for(let it=0;it<3;it++){let y=9;for(const [sd,x] of [["d",-m.gx],["e",m.gx]]){const sh=jp("ombro_"+sd),R=sh.distanceTo(hook(sd).c)*0.9985,dx=x-sh.x,dz=bz-sh.z;
        y=Math.min(y,sh.y-Math.sqrt(Math.max(0,R*R-dx*dx-dz*dz)))}by=floor?Math.max(0.225,y):y;bz=m.legs?Math.max(zMin,barClear(m,by)+0.026):zMin}
    return new THREE.Vector3(0,by,bz)}
  function barAt(m,u){const d=m.d;
    if(d.bar==="frente"){const b=jp("T1").add(m.frOff.clone().applyQuaternion(wq(rig.G.T1)));b.x=0;return b}
    if(d.bar==="costas"){const t1=jp("T1"),up=t1.clone().sub(jp("T6")).normalize(),bk=new THREE.Vector3(0,up.z,-up.y);const b=t1.clone().addScaledVector(bk,m.sex==="f"?0.08:0.093).addScaledVector(up,-0.015);b.x=0;return b}
    if(d.bar==="pend")return hangBar(m,m.barZ,!!d.floor);
    if(d.bar==="fixa")return m.barPt.clone();
    if(d.bar==="paralela")return new THREE.Vector3(0,m.H,0);
    if(d.bar==="puxada"||d.bar==="vpega")return m.top.clone().lerp(m.low,sm(u));
    if(d.bar==="quadril"){const g=rig.G.pelve,b=jp("pelve").add(m.hipOff.clone().applyQuaternion(wq(g)));b.x=0;return b}
    if(d.bar==="remo"){const k=sm(u);/* 0.99: with the mistake the trunk rises, so the start (arms hanging) follows the shoulders */
      const h=m.err?hangBar(m,(jp("ombro_d").z+jp("ombro_e").z)/2+0.02,!!d.floor):m.hang;return h.clone().lerp(m.belly,k)}
    if(d.bar==="press"){const y=m.low.y+(m.top.y-m.low.y)*sm(u),t=Math.min(1,Math.max(0,(u-0.45)/0.55));let z=m.low.z+(m.top.z-m.low.z)*sm(t);
      /* 0.99: the bar goes around the face (it touched the nose on the way up): in front of the face + 3,5 cm while it passes it */
      if(m.face){const h=jp("cabeca"),fz=h.z+m.face.z+0.035,lo=h.y+m.face.lo,hi=h.y+m.face.hi,w=sm(y<lo?Math.max(0,1-(lo-y)/0.08):y>hi?Math.max(0,1-(y-hi)/0.08):1);z=Math.max(z,z+(fz-z)*w)}/* T63: eased over 8 cm (was a straight 4 cm ramp: the bar jerked back past the forehead) */
      return new THREE.Vector3(0,y,z)}
    const k=sm(u),b=m.top.clone().lerp(m.low,k);b.z=m.top.z+(m.low.z-m.top.z)*Math.pow(u,0.7);return b}
  function dbAt(m,u){if(m.d.db==="hang"){/* hanging at the sides from the shoulders, a little out to clear the thighs */
      return ["d","e"].map((sd,i)=>{const S=jp("ombro_"+sd),sg=i?1:-1,x=sg*Math.max(Math.abs(S.x)+0.085,Math.abs(jp("quadril_"+sd).x)+0.175);const p=S.add(new THREE.Vector3(0,-m.reach,0.02));p.x=x;return p})}
    /* 0.99: overhead press — the dumbbells stay wide and only come in near the top (a straight line passed through the head) */
    const k=sm(u);return [0,1].map(i=>{const p=m.dbA[i].clone().lerp(m.dbB[i],k);if(m.d.db==="ohp")p.x=m.dbA[i].x+(m.dbB[i].x-m.dbA[i].x)*k*k*k;return p})}
  function initMaqSide(mq,sd,g,fr,st,pad,opts={}){const hLen=opts.hLen||0.13;
    mq.arms[sd]=ebox(g,opts.aw||0.048,1,opts.ad||0.048,0,0,0,fr,"frame");
    mq.kn[sd]=eqMesh(new THREE.SphereGeometry(opts.kr||0.032,18,14),st,"frame",g);
    mq.arm2[sd]=eqMesh(new THREE.CylinderGeometry(opts.r1||0.022,opts.r2||0.027,1,18),opts.arm2Mat||fr,"frame",g);
    if(opts.tail)mq.tail[sd]=ebox(g,0.038,1,0.038,0,0,0,fr,"frame");
    if(opts.epad)mq.epad[sd]=eqMesh(new THREE.CylinderGeometry(0.036,0.036,0.13,18),pad,"pad",g);
    mq.cab[sd]=cableMesh(g);
    mq.hd[sd]=eqMesh(new THREE.CylinderGeometry(0.020,0.020,hLen,18),pad,"pad",g);
    mq.cap[sd]=eqMesh(new THREE.CylinderGeometry(0.025,0.025,0.022,18),st,"frame",g);
    mq.cap2[sd]=eqMesh(new THREE.CylinderGeometry(0.023,0.023,0.018,18),st,"frame",g)}
  function setGrip(mq,sd,h,mode,s,half=0.072){
    const ax=h.ax.clone();
    if(mode==="up"&&ax.y<0)ax.negate();
    else if(mode==="out"&&ax.x*s<0)ax.negate();
    else if(mode==="fwd"&&ax.z<0)ax.negate();
    else if(mode==="smart"){if(Math.abs(ax.x)>=0.45){if(ax.x*s<0)ax.negate()}else if(ax.y<0)ax.negate()}
    const endA=h.c.clone().addScaledVector(ax,half),endB=h.c.clone().addScaledVector(ax,-half);
    mq.hd[sd].position.copy(h.c);mq.hd[sd].quaternion.setFromUnitVectors(Y,ax);
    mq.cap[sd].position.copy(endA);mq.cap[sd].quaternion.copy(mq.hd[sd].quaternion);
    mq.cap2[sd].position.copy(endB);mq.cap2[sd].quaternion.copy(mq.hd[sd].quaternion);
    return {endA,endB,ax}}
  function placeMaq(m){const mq=m.maq;
    if(!mq.kind){for(const sd of mq.sides){const h=hook(sd),P=mq.P[sd];setCyl(mq.arms[sd],P,h.c);mq.hd[sd].position.copy(h.c);mq.hd[sd].quaternion.setFromUnitVectors(Y,h.ax);mq.cap[sd].position.copy(h.c).addScaledVector(h.ax,0.075);mq.cap[sd].quaternion.copy(mq.hd[sd].quaternion)}return}
    mq.stackGrp.position.y=0.11*sm(m.u||0);
    const ends={};
    for(const sd of mq.sides){const P=mq.P[sd],s=sd==="d"?-1:1,h=(m.lr==="un"&&sd==="e")?mq.idle:hook(sd);
      if(mq.kind==="supino"){
        const {endA:top}=setGrip(mq,sd,h,"up",s,0.072);
        const K=new THREE.Vector3(top.x+s*0.06,Math.min(mq.H-0.08,top.y+0.25),top.z-0.02);
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,top);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.18);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="crucifixo"){
        const {endA:top}=setGrip(mq,sd,h,"up",s,0.078);
        const E=new THREE.Vector3(top.x,mq.hOh-0.015,top.z);
        setCyl(mq.arms[sd],P,E);mq.kn[sd].position.copy(E);setCyl(mq.arm2[sd],E,top);
        setCyl(mq.cab[sd],mq.topPul,P.clone().add(new THREE.Vector3(0,0.03,-0.09)));
      } else if(mq.kind==="desenv"){
        const {endA:outE}=setGrip(mq,sd,h,"out",s,0.072);
        const K=outE.clone().add(new THREE.Vector3(s*0.065,0.09,-0.16));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,outE);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.22);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="elevlat"){
        const {endA:top}=setGrip(mq,sd,h,"up",s,0.070);
        const el=jp("cotovelo_"+sd),ep=el.clone().add(new THREE.Vector3(s*0.055,-0.045,0));
        setCyl(mq.arms[sd],P,ep);mq.kn[sd].position.copy(ep);setCyl(mq.arm2[sd],ep,top);
        const epDir=h.c.clone().sub(el).normalize();
        mq.epad[sd].position.copy(el).add(new THREE.Vector3(s*0.018,-0.048,0));mq.epad[sd].quaternion.setFromUnitVectors(Y,epDir);
        const tail=P.clone().addScaledVector(P.clone().sub(ep).normalize(),0.16);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="crunch"){
        const {endA:outE}=setGrip(mq,sd,h,"out",s,0.070);
        const K=outE.clone().add(new THREE.Vector3(s*0.065,0.12,-0.10));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,outE);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.18);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="puxada"){
        const {endA:outE}=setGrip(mq,sd,h,"out",s,0.072);
        const K=new THREE.Vector3(outE.x+s*0.06,Math.min(mq.H-0.06,outE.y+0.18),outE.z+0.02);
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,outE);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.18);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="rembaixa"){
        const {endB:bot}=setGrip(mq,sd,h,"up",s,0.070);
        const K=bot.clone().add(new THREE.Vector3(s*0.065,-0.10,0.08));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,bot);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.16);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="mergulho"){
        const {endB:bkE}=setGrip(mq,sd,h,"fwd",s,0.072);
        const K=bkE.clone().add(new THREE.Vector3(s*0.085,-0.07,-0.08));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,bkE);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.18);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="scott"){
        const {endA:tip}=setGrip(mq,sd,h,"smart",s,0.072);
        const K=tip.clone().add(new THREE.Vector3(s*0.055,-0.07,0.08));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,tip);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.18);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="encolh"){
        const {endA:frE}=setGrip(mq,sd,h,"fwd",s,0.072);
        const K=frE.clone().add(new THREE.Vector3(s*0.055,0.01,-0.05));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,frE);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.20);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      } else if(mq.kind==="pullover"){
        const g=setGrip(mq,sd,h,"out",s,0.070);ends[sd]=g;
        const el=jp("cotovelo_"+sd),K=el.clone().add(new THREE.Vector3(s*0.075,-0.03,0));
        setCyl(mq.arms[sd],P,K);mq.kn[sd].position.copy(K);setCyl(mq.arm2[sd],K,g.endA);
        const sh=jp("ombro_"+sd),upDir=el.clone().sub(sh).normalize();
        mq.epad[sd].position.copy(el).add(new THREE.Vector3(0,-0.042,0));mq.epad[sd].quaternion.setFromUnitVectors(Y,upDir);
        const tail=P.clone().addScaledVector(P.clone().sub(K).normalize(),0.18);
        setCyl(mq.tail[sd],P,tail);setCyl(mq.cab[sd],mq.topPul,tail);
      }}
    if(mq.bridge&&ends.d&&ends.e)setCyl(mq.bridge,ends.d.endB,ends.e.endB)}
  function placeHeld(m){const d=m.d;
    if(m.lever){/* machine lever: pivot at the knee axis beside the seat, the roller against the shin (front) or behind the ankle */
      const sd="d",kn=jp("joelho_"+sd),an=jp("tornozelo_"+sd),sh=an.clone().sub(kn),L=sh.length();sh.normalize();
      const fr=sh.clone().cross(X).normalize();/* front of the shin */
      const r=kn.clone().addScaledVector(sh,L*0.86).addScaledVector(fr,m.lever.side*0.075);r.x=d.umPe?an.x:0;m.lever.roller.position.copy(r);
      const pv=new THREE.Vector3(0.27,kn.y,kn.z);for(const s of d.umPe?[-1]:[-1,1]){const a=new THREE.Vector3(s*0.27,pv.y,pv.z),b=new THREE.Vector3(s*0.27,r.y,r.z);setCyl(m.lever.arms[s<0?0:1],a,b)}}
    if(m.maq)placeMaq(m);
    if(m.car)m.car.position.copy(jp("pelve")).sub(m.pv0);
    if(m.sled){const k=m.sledK||0;m.sled.position.copy(m.sled0).addScaledVector(m.rail,-m.travel*k)}
    if(m.db){if(d.dbCen){const a=hook("d").c,b=hook("e").c,c=a.clone().add(b).multiplyScalar(0.5),ax=d.dbCen==="Y"?c.clone().sub(jp("cotovelo_d").add(jp("cotovelo_e")).multiplyScalar(0.5)).normalize():b.clone().sub(a).normalize();m.db[0].position.copy(c);m.db[0].quaternion.setFromUnitVectors(X,ax)}
      else (d.um?[d.um]:["d","e"]).forEach((sd,i)=>{const h=hook(sd);m.db[i].position.copy(h.c);if(d.dbUp)m.db[i].position.y+=0.045;m.db[i].quaternion.setFromUnitVectors(X,d.dbUp?Y:h.ax)})}
    if(m.rope){const a=hook("d").c,b=hook("e").c,fr=d.rope==="frente",tr=d.rope==="tras",k=a.clone().add(b).multiplyScalar(0.5).add(fr?new THREE.Vector3(0,0.01,0.13):tr?new THREE.Vector3(0,0.02,-0.12):new THREE.Vector3(0,0.075,0.015));m.rope.userData.set(k,a,b,fr||tr?0:0.06);m.knot=k}
    /* 1.17b: ankle strap (cable kickback, knee drive, adduction), a plate pressed between the palms (Svend), a Swiss ball
       under the heels, an ab wheel in the hands */
    if(m.strap){const sd=d.perna||"d",a=jp("tornozelo_"+sd),k=jp("joelho_"+sd);m.strap.position.copy(a).lerp(k,0.1);m.strap.quaternion.setFromUnitVectors(Y,k.clone().sub(a).normalize());m.knot=m.strap.position.clone()}
    if(m.plate2){const a=hook("d").c,b=hook("e").c;m.plate2.position.copy(a).add(b).multiplyScalar(0.5)}
    if(m.swiss){const R=m.ballR,c=(d.umPe?jp("tornozelo_"+d.umPe):jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5)).add(new THREE.Vector3(0,-0.065,0)),dir=Math.sign(c.z-jp("pelve").z)||1,h=Math.min(R,Math.max(-R,c.y-R));
      m.swiss.position.set(0,R,c.z+dir*Math.sqrt(R*R-h*h))}
    if(m.wheel){const a=hook("d").c,b=hook("e").c,c=a.clone().add(b).multiplyScalar(0.5);m.wheel.position.copy(c);m.wheelAx.position.copy(c)}
    /* 1.19: kettlebell (hangs past the hands along the arms), band behind the knees, landmine bar, foam roller on the wall */
    if(m.mball){const a=hook("d").c,b=hook("e").c;m.mball.position.copy(a).add(b).multiplyScalar(0.5)}
    if(m.kb){if(Array.isArray(m.kb))(d.um?[d.um]:["d","e"]).forEach((sd,i)=>{const h=hook(sd),yD=new THREE.Vector3(0,-1,0),ax=h.ax.clone().addScaledVector(yD,-h.ax.dot(yD)).normalize(),zA=ax.clone().cross(Y).normalize();
        m.kb[i].position.copy(h.c).addScaledVector(Y,-0.05);m.kb[i].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(zA,Y,ax))});
      else{const a=hook("d").c,b=hook("e").c,c=a.clone().add(b).multiplyScalar(0.5),sh=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),dir=c.clone().sub(sh).normalize();m.kb.position.copy(c);m.kb.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),dir)}}
    if(m.el){const S=d.um?[d.um]:["d","e"];m.el.forEach((b,i)=>{const a=m.elA[i]||m.elA[0],tgt=hook(S[i]).c;setCyl(b,a,tgt)})}
    if(m.band&&m.bandA){const kd=jp("joelho_d").add(new THREE.Vector3(0,0,-0.055)),ke=jp("joelho_e").add(new THREE.Vector3(0,0,-0.055));setCyl(m.band[0],m.bandA,kd);setCyl(m.band[1],m.bandA,ke);setCyl(m.band[2],kd,ke)}
    if(m.lm&&m.lmP){const a=hook("d").c,b=hook("e").c,us=m.curUm||d.um,c=m.bar?m.bar.position.clone():us?hook(us).c:a.clone().add(b).multiplyScalar(0.5),dir=c.clone().sub(m.lmP).normalize(),end=c.clone().addScaledVector(dir,0.06);setCyl(m.lm,m.lmP,end);m.lmPl.position.copy(c).addScaledVector(dir,-0.22);m.lmPl.quaternion.setFromUnitVectors(Y,dir)}
    if(m.roller&&m.wallZ!=null){const a=jp("cotovelo_d").lerp(jp("punho_d"),0.55),b=jp("cotovelo_e").lerp(jp("punho_e"),0.55);m.roller.position.set(0,(a.y+b.y)/2,m.wallZ-0.06)}
    if(m.wrC&&m.bar){const c=m.bar.position.clone().add(new THREE.Vector3(0,-0.02,0)),y=Math.max(0.12,c.y-0.1-(c.y-0.22)*(1-(m.u||0)));const e=new THREE.Vector3(c.x,y,c.z);setCyl(m.wrC,c,e);m.wrP.position.set(c.x,y-0.04,c.z)}/* 1.20: the wrist-roller cord */
    if(m.tq){[["d",-1],["e",1]].forEach(([sd,sx],i)=>{const h=hook(sd).c,e=m.tqE[i].clone();e.x+=sx*0.09;const hh=h.clone();hh.x+=sx*0.09;setCyl(m.tq[i],e,hh)})}/* 1.20: triceps machine levers */
    if(m.kband){const a=jp("joelho_d").lerp(jp("quadril_d"),0.12),b=jp("joelho_e").lerp(jp("quadril_e"),0.12);a.x-=0.05;b.x+=0.05;setCyl(m.kband,a,b)}
    if(m.kball){const kd=jp("joelho_d"),ke=jp("joelho_e");m.kball.position.copy(kd).add(ke).multiplyScalar(0.5);m.kball.scale.set(Math.max(0.5,Math.min(1.0,(kd.distanceTo(ke)-0.08)/0.18)),1,1)}
    if(m.jr){const a=hook("d").c,b=hook("e").c,C=a.clone().add(b).multiplyScalar(0.5),R=C.y+0.1,bz=jp("pelve").z-C.z,th=2*Math.PI*((m.u||0)-0.5),dir=new THREE.Vector3(0,-Math.cos(th),Math.sin(th)),N=m.jr.length;
      const pt=s=>{const f=Math.pow(Math.sin(Math.PI*s),0.15);return a.clone().lerp(b,s).add(new THREE.Vector3(0,0.1,bz).addScaledVector(dir,R).multiplyScalar(f))};
      let p0=pt(0);for(let i=0;i<N;i++){const p1=pt((i+1)/N);setCyl(m.jr[i],p0,p1);p0=p1}}/* 1.21: the rope's bottom reaches the floor when th = 0 (u = 0.5, top of the hop) */
    if(m.rhR){const a=jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5),k=jp("joelho_d").add(jp("joelho_e")).multiplyScalar(0.5),r=a.clone().addScaledVector(a.clone().sub(k).normalize(),-0.02).add(new THREE.Vector3(0,0,0)),dn=new THREE.Vector3(0,-k.z+a.z,k.y-a.y).normalize();r.addScaledVector(dn,-0.07);m.rhR.position.copy(r);setCyl(m.rhA,m.rhP,r)}/* 1.20: the reverse-hyper roller rides behind the ankles */
    if(m.fp)for(const o of m.fp){const c=fpC(o.f);o.mesh.position.copy(c);for(const a of o.arms){const e=c.clone();e.x=a.P.x;setCyl(a.mesh,a.P,e)}}
    if(m.trx)for(const s of m.trx){const t=s.to();setCyl(s.mesh,s.A,t);if(s.ring){const dir=s.A.clone().sub(t).normalize();s.ring.position.copy(t).addScaledVector(dir,0.06);s.ring.quaternion.setFromUnitVectors(Y,dir)}}
    if(m.belt){const pv=jp("pelve"),fr=new THREE.Vector3(0,0,1).applyQuaternion(wq(rig.G.pelve)),top=pv.clone().addScaledVector(fr,0.14),bot=new THREE.Vector3(0,top.y-0.36,top.z+0.02);
      m.belt.position.set(0,pv.y+0.02,pv.z);m.belt.rotation.set(0,0,0);m.beltP.position.copy(bot);setCyl(m.beltC,top,bot)}
    if(m.alcas)(d.um?[d.um]:["d","e"]).forEach((sd,i)=>{const h=hook(sd);m.alcas[i].position.copy(h.c);m.alcas[i].quaternion.setFromUnitVectors(X,h.ax);if(m.cabs)setCyl(m.cabs[i],m.pulleys[d.cabCruz?1-i:i],h.c);else if(d.um)m.knot=h.c.clone()});
    if((d.hands==="fk"||d.hands==="chao")&&m.bar){const a=hook("d").c,b=hook("e").c;m.bar.position.copy(a).add(b).multiplyScalar(0.5);m.bar.quaternion.setFromUnitVectors(X,b.clone().sub(a).normalize())}
    if(m.cab){const e=m.knot||(m.bar&&(d.barra==="vpega"?m.bar.position.clone().add(new THREE.Vector3(0,0.11,0)):!d.barra&&d.bar==="vpega"?m.bar.position.clone().add(new THREE.Vector3(0,0,0.11)):m.bar.position));if(e)setCyl(m.cab,m.pulley,e)}}
  /* 1.21: keys = [[u, pose], ...] in order — the pose goes key to key (muscle-up: hang, chest to the bar, over it, support) */
  /* T63: smooth curve through the keys (Catmull-Rom, Barry-Goldman, knots = key u). Before, each key gap was eased on its own, so a
     timeline step crossing several keys (the muscle-up's way down) stopped dead at every key and lurched off again */
  /* T63: per-joint ease curves have no corners (min/max) nor infinite slope at 0 (u^0.4): those flicked the limb */
  const keyAt=(K,u)=>{let i=0;while(i<K.length-2&&u>K[i+1][0])i++;const n=K.length-1,t1=K[i][0],t2=K[i+1][0],t=Math.min(t2,Math.max(t1,u)),
    t0=i>0?K[i-1][0]:2*t1-t2,t3=i+2<=n?K[i+2][0]:2*t2-t1,p0=K[Math.max(0,i-1)][1],p1=K[i][1],p2=K[i+1][1],p3=K[Math.min(n,i+2)][1],L=(a,b,x0,x1)=>lerpP(a,b,(t-x0)/(x1-x0)),
    A1=L(p0,p1,t0,t1),A2=L(p1,p2,t1,t2),A3=L(p2,p3,t2,t3);return L(L(A1,A2,t0,t2),L(A2,A3,t1,t3),t1,t2)};
  function frame(u){const m=MOT,d=m.d,cyc=Math.floor((m.t||0)/tlen(d.t)),B=m.Bs?m.Bs[cyc%m.Bs.length]:m.B,P=m.Ks?keyAt(m.Ks,u):lerpP(m.A,B,u);easeP(P,{...d,a:m.A},B,u);
    const act=m.lr==="al"?(cyc%2?"e":"d"):"d",idl=m.lr?(act==="d"?"e":"d"):null;
    if(m.lr&&d.lSide&&!d.noFreeze){freezeSide(P,m.A,d.lSide==="leg"?SIDELEG:SIDEARM,idl);if(m.lr==="un"&&d.restE)for(const k in d.restE)P[k]={...(P[k]||{}),...d.restE[k]};m.curUm=d.umAlt?act:null}
    if(d.volta){/* 1.21: volta = the pose on the way back (Zottman: palms down going down); it turns in at the top pause and out at the bottom one */
      const T=d.t,[i,f]=stepAt(m.t||0,T),u0=T[(i+T.length-1)%T.length][1],u1=T[i][1],hi=Math.max(...T.map(x=>x[1])),k=u1<u0?1:u1>u0?0:u0>=hi?sm(f):1-sm(f);
      for(const j in d.volta)for(const mv in d.volta[j])if(P[j]&&P[j][mv]!=null)P[j][mv]+=(d.volta[j][mv]-P[j][mv])*k}P.pegada_d=P.pegada_e=d.pegada!=null?d.pegada:1;if(m.lr==="un"&&d.um==="d")P.pegada_e=0;P.ik=m.feet?{pe_d:m.feet[0],pe_e:m.feet[1]}:{};
    if(m.err&&d.err.joelho&&m.feet)P.ik={pe_d:m.feet[0]&&{...m.feet[0],joelho:d.err.joelho*sm(u)},pe_e:m.feet[1]&&{...m.feet[1],joelho:d.err.joelho*sm(u)}};
    if(d.peLivre&&m.feet){const L=d.peLivre,f=m.feet[L.sd==="d"?0:1],k=sm(u);P.ik["pe_"+L.sd]={...f,alvo:[f.alvo[0]+L.fim[0]*k,f.alvo[1]+L.fim[1]*k+0.1*Math.sin(Math.PI*k),f.alvo[2]+L.fim[2]*k]}}/* 1.19: the trailing foot steps up */
    if(d.pes&&m.feet){const o=d.pes(u,m.err),jk=m.err&&d.err.joelho?d.err.joelho:0;for(const [sd,i] of [["d",0],["e",1]])if(m.feet[i])P.ik["pe_"+sd]={...m.feet[i],joelho:jk,alvo:m.feet[i].alvo.map((v,j)=>v+(o[sd]?o[sd][j]:0))};if(o.px)P.pelve.pos=[P.pelve.pos[0]+o.px,P.pelve.pos[1],P.pelve.pos[2]]}/* 1.21: pes(u) = feet offsets {d,e:[x,y,z]} and the hips' sideways shift px (lateral walk, jump rope) */
    if(d.maosFixas&&m.hand)P.ik={...P.ik,mao_d:m.hand[0].toArray(),mao_e:m.hand[1].toArray()};
    if(m.dy||m.dz)P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+(m.dy||0),P.pelve.pos[2]+(m.dz||0)];
    let posed=false;if(m.solve){m.solve(m,u,P);if(P.ik===null){posed=true;P.ik={}}}
    if(!posed)rigPose(P);
    if(d.hands==="bar"){const bar=barAt(m,u),gd=d.gd==="Z"?Z:d.gd==="X"?X:d.gd==="Y"?Y:d.bar==="vpega"?Y:d.bar==="paralela"?Z:X,S=d.um?[d.um]:["d","e"];gripTo(P,S.map(sd=>[sd,new THREE.Vector3((sd==="d"?-1:1)*m.gx,bar.y,bar.z),gd]));if(m.bar){m.bar.position.copy(bar);if(d.barra==="vpega")m.bar.rotation.set(-Math.PI/2,0,0);else m.bar.quaternion.identity()}}
    else if(d.hands==="db"){const ax=d.db==="hang"?Z:X;
      if(m.lr==="al"){const ud=act==="d"?u:0,ue=act==="e"?u:0;gripTo(P,[["d",dbAt(m,ud)[0],ax],["e",dbAt(m,ue)[1],ax]])}
      else if(d.um){const p=dbAt(m,u)[d.um==="e"?1:0];gripTo(P,[[d.um,p,ax]])}
      else{const p=dbAt(m,u);gripTo(P,[["d",p[0],ax],["e",p[1],ax]])}}
    else if(d.hands==="chao"){/* 1.16: d.maos = the hands on the floor (bird dog: one arm reaches forward) */const S=d.maos||["d","e"],L=d.maoLivre,h0=sd=>{const v=m.hand[sd==="d"?0:1].clone();if(d.maoY)v.y=d.maoY;if(d.roda&&m.rodaZ!=null)v.z=m.rodaZ;return v},hi=sd=>L&&L.sd===sd?h0(sd).addScaledVector(new THREE.Vector3(...L.fim),sm(u)):h0(sd);/* maoLivre: that hand leaves the floor toward fim (bird dog) */P.pegada_d=P.pegada_e=0;P.ik={...P.ik};for(const sd of S)P.ik["mao_"+sd]=hi(sd).toArray();if(d.pegar){P.pegada_d=P.pegada_e=1}rigPose(P);if(!d.pegar)palmsFlat(S);MOT.grip=Math.max(...S.map(sd=>jp("punho_"+sd).distanceTo(hi(sd))))}
    else if(d.hands==="apoio"){/* 1.00 (serrote): the right hand flat on the bench, the other hand follows its angles */
      P.pegada_d=0;P.ik={...P.ik,mao_d:m.hand.toArray()};rigPose(P);palmsFlat(["d"]);MOT.grip=jp("punho_d").distanceTo(m.hand)}
    else MOT.grip=0;
    m.u=u;placeHeld(m);need=true}
  const boxOf=ks=>{const b=new THREE.Box3();updW();for(const k of ks)if(parts[k])b.expandByObject(parts[k],true);return b};
  /* the trunk's frame at the current pose: up along the spine (L3→T1), front, and the side */
  function trunkFrame(){const up=jp("T1").sub(jp("L3")).normalize(),side=new THREE.Vector3(1,0,0),front=side.clone().cross(up).normalize();return {up,front}}
  /* 0.84: the hands flat on the floor, fingers forward (+z), thumbs toward each other (push-up) */
  function palmsFlat(only){for(const [sd,s] of [["d",1],["e",-1]]){if(only&&!only.includes(sd))continue;const f0=rig.C0["mcf3_"+sd].clone().sub(rig.C0["punho_"+sd]).normalize(),x0=rig.C0["mcf2_"+sd].clone().sub(rig.C0["mcf5_"+sd]).normalize();
      const n0=f0.clone().cross(x0).normalize(),x0b=n0.clone().cross(f0).normalize(),f1=new THREE.Vector3(0,0,1),x1=new THREE.Vector3(s,0,0),n1=f1.clone().cross(x1).normalize(),x1b=n1.clone().cross(f1).normalize();
      const B0=new THREE.Matrix4().makeBasis(f0,x0b,n0),B1=new THREE.Matrix4().makeBasis(f1,x1b,n1),q=new THREE.Quaternion().setFromRotationMatrix(B1.multiply(B0.invert()));setWorldQ(rig.G["punho_"+sd],q)}}
  /* toe contact point (tip of the big toe) */
  const toeTip=sd=>{const a=jp("ifh_"+sd),b=jp("mtf1_"+sd);return a.clone().addScaledVector(a.clone().sub(b).normalize(),0.022)};
  /* the back pad lies on the back, at the trunk's own angle; the seat under the glutes, to seatFront (or 36 cm) */
  function backSeat(g,seatFront,backLen){const t2=trunkFrame(),ang=THREE.MathUtils.radToDeg(Math.atan2(t2.up.y,-t2.up.z)),a=THREE.MathUtils.degToRad(ang),nrm=new THREE.Vector3(0,Math.cos(a),Math.sin(a));
    const bk=farthest(BACKK,nrm.clone().negate()),gl=farthest(GLUTK,new THREE.Vector3(0,-1,0)),seatTop=gl.p.y;
    const pz=bk.p.z-Math.cos(a)*(seatTop-bk.p.y)/Math.max(0.2,Math.sin(a));
    adjBench(g,seatTop,pz-0.02,seatFront!=null?Math.max(pz+0.2,seatFront):pz+0.36,new THREE.Vector3(0,seatTop,pz),ang,backLen)}
  function applyVars(d,v){if(!v||!d.vars)return d;let o={...d};const ord=k=>k==="e"?0:k==="l"?2:1,entries=Object.entries(v).sort((a,b)=>ord(a[0])-ord(b[0]));
    const apply=cfg=>{if(!cfg)return;const nxt={...o};for(const [k,val] of Object.entries(cfg))nxt[k]=(k==="a"||k==="b"||k==="deep"||k==="bs"||k==="keys"||k==="err")&&o[k]?merge(o[k],val):val;o=nxt};
    for(const [k,val] of entries)apply(d.vars[k+"."+val]);
    for(const [k,val] of entries)for(const [k2,val2] of entries)if(k<k2)apply(d.vars[k+"."+val+","+k2+"."+val2]);
    if(entries.length>2)apply(d.vars[entries.map(([k,val])=>k+"."+val).sort().join(",")]);
    return o}
  function motionStart(key,opt){motionStop(true);if(!rig||!MOV[key])return false;opt=opt||{};const d=applyVars(MOV[key],opt.var);
    const m=MOT={key,d,opt,var:opt.var||null,lr:d.lSide&&opt.var&&/^(un|al)$/.test(opt.var.l)?opt.var.l:null,t:0,last:performance.now(),play:opt.play!==false,speed:opt.speed||1,sex:curSex,b:opt.deep&&d.deep?d.deep:d.b,dy:0,dz:0,g:new THREE.Group(),err:!!(opt.erro&&d.err)};
    m.A=m.err?merge(d.a,d.err.a):d.a;m.B=m.err?merge(m.b,d.err.b):m.b;m.Bs=d.bs?d.bs.map(b=>b?(m.err?merge(b,d.err.b):b):m.B):null;m.Ks=d.keys?d.keys.map(([k,q],i)=>[k,m.err?merge(q,i?d.err.b:d.err.a):q]):null;/* 1.21: bs = one end pose per cycle (I-Y-T) */
    m.gx=d.gx?d.gx[m.sex==="f"?1:0]:0.25;
    rigPose({});const A0=jp("tornozelo_d"),A1=jp("tornozelo_e");m.barZ=(A0.z+A1.z)/2+0.06;
    const pose0=()=>{const P={...m.A,pegada_d:1,pegada_e:1};P.pelve={...m.A.pelve,pos:[m.A.pelve.pos[0],m.A.pelve.pos[1]+m.dy,m.A.pelve.pos[2]+m.dz]};P.ik=m.feet?{pe_d:m.feet[0],pe_e:m.feet[1]}:{};rigPose(P);return P};
    if(d.setup==="pe"){const f=d.feet||{},w=f.wide||0;m.feet=[{alvo:[A0.x-w,A0.y,A0.z],giro:f.giro||0},{alvo:[A1.x+w,A1.y,A1.z],giro:f.giro||0}];if(d.umPe)m.feet[d.umPe==="d"?1:0]=null;/* 1.17: pistol, one foot on the floor */if(d.caixa){m.caixaZ=A0.z+0.36;m.feet[0].alvo=[A0.x,A0.y+d.caixa,A0.z+0.32]}/* 1.19: step-up */if(d.legs)m.legs=legFront()}
    else if(d.setup==="deitado"){/* lying: the back and full head supported on a 44,5 cm bench, the feet flat on the floor in front */
      m.feet=null;rigPose({...m.B,pegada_d:1,pegada_e:1});m.dy=0.445-farthest(["dorsal_superior","dorsal_inferior","trapezio_medio","gluteo_maximo"],new THREE.Vector3(0,-1,0)).p.y;
      pose0();const pv=jp("pelve");m.feet=[{alvo:[-0.30,A0.y,pv.z+0.40]},{alvo:[0.30,A1.y,pv.z+0.40]}];pose0();m.pv=pv;
      const hdBack=farthest(["cabeca"],new THREE.Vector3(0,0,-1)).p;m.supZ=jp("cabeca").z-0.1;m.headZ=Math.min(jp("cabeca").z-0.28,(hdBack?hdBack.z:jp("cabeca").z-0.16)-0.14)}
    else if(d.setup==="chao"){/* lying on the floor: the back's lowest point on the floor, feet flat in front with the knees up */
      m.feet=null;rigPose({...m.A,pegada_d:1,pegada_e:1});m.dy=0.006-boxOf(["dorsal_superior","dorsal_inferior","trapezio_medio","gluteo_maximo"]).min.y;
      pose0();const ka=jp("tornozelo_d"),kb=jp("tornozelo_e"),kz=(ka.z+kb.z)/2;m.feet=d.pesJuntos?[{alvo:[-0.045,A0.y,kz],plano:false},{alvo:[0.045,A1.y,kz],plano:false}]:[{alvo:[ka.x-0.03,A0.y,ka.z]},{alvo:[kb.x+0.03,A1.y,kb.z]}];if(d.soltos)m.feet=null;/* 1.15: legs in the air */pose0();
      if(d.costas){m.t1z=jp("T1").z;m.solve=(m,u,P)=>{rigPose(P);const lo=boxOf(["dorsal_superior","trapezio_medio","trapezio_superior","cabeca"].concat(d.costas==="fixo"?["trapezio_inferior"]:[])).min.y;P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+0.006-lo,P.pelve.pos[2]+(d.costas==="fixo"?m.t1z-jp("T1").z:0)]}}/* 1.20: "fixo" = T1 stays put along z too (dragon flag) */
      if(d.bar==="quadril"){const hc=jp("quadril_d").add(jp("quadril_e")).multiplyScalar(0.5),qp=wq(rig.G.pelve),pu=new THREE.Vector3(0,1,0).applyQuaternion(qp),pf=new THREE.Vector3(0,0,1).applyQuaternion(qp),hp=skinAt(["abdomen_infra","quad_reto_femoral","sartorio","adutores","deco"],hc,pu,pf,0.035);hp.addScaledVector(pf,0.05);hp.x=hc.x;m.hipOff=hp.sub(jp("pelve")).applyQuaternion(wq(rig.G.pelve).invert())}
      if(d.maosFixas){const P=pose0();m.solve(m,0,P);rigPose(P);m.hand=[jp("punho_d"),jp("punho_e")]}/* 1.20: the hands stay where the A pose puts them (IK) *//* 1.17b: the upper back stays on the floor every frame (ball curl) */}
    else if(d.setup==="pendurado"){/* the bar high enough that the feet hang clear; the shoulders go from straight-arm hang to the chin over the bar */
      m.feet=null;pose0();const s0=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),R0=jp("ombro_e").distanceTo(hook("e").c),dx=m.gx-Math.abs(jp("ombro_e").x);
      const vr=Math.sqrt(Math.max(0.01,(R0*0.985)**2-dx*dx)),H=rig.C0["ombro_e"].y+vr+0.2;m.barPt=new THREE.Vector3(0,H,0.02);m.H=H;
      m.yb=H-vr;m.yt=H-0.11;/* 1.09: rise = how far the shoulders go up (0 = the arms stay straight; the trunk moves by the clavicles) */
      const rise=m.err&&d.err.rise!=null?d.err.rise:d.rise;if(rise!=null)m.yt=m.yb+rise;if(m.err&&d.err.half)m.yb=m.yb+(m.yt-m.yb)*d.err.half;
      const la=rig.C0["ombro_e"].distanceTo(rig.C0["cotovelo_e"])+rig.C0["cotovelo_e"].distanceTo(rig.C0["punho_e"]);
      /* 1.21: via = the shoulders' path [[u, y, z], ...] about the bar (y "b" = straight-arm hang, "s" = straight-arm support on top) */
      const V=d.via&&d.via.map(([k,y,z])=>[k,y==="b"?m.yb:y==="s"?H+la*0.86:H+y,m.barPt.z+z]),viaAt=u=>keyAt(V.map(([k,y,z])=>[k,[y,z]]),u);/* T63: same smooth curve as the keys */
      m.solve=(m,u,P)=>{for(let it=0;it<3;it++){rigPose(P);const c=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),vv=V&&viaAt(u),ys=V?vv[0]:m.yb+(m.yt-m.yb)*sm(u),zs=V?vv[1]:m.barPt.z-0.05-(rise!=null?rise:0.10)*sm(u);
        P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+ys-c.y,P.pelve.pos[2]+zs-c.z]}}}
    else if(d.setup==="paralelas"){/* dips: bars along z at x = ±gx, high enough for the bent legs; the shoulders go from straight arms down */
      m.feet=null;pose0();const R0=jp("ombro_e").distanceTo(hook("e").c),dx=m.gx-Math.abs(jp("ombro_e").x),vr=Math.sqrt(Math.max(0.01,(R0*0.985)**2-dx*dx));
      const H=d.cap?d.cap:d.parH?d.parH:Math.max(1.25,rig.C0["ombro_e"].y-vr+0.12);/* 1.40: parH = bars at that height (parallettes on the floor) */m.H=H;m.yt=H+vr;m.yb=H+0.07;/* T63: the bottom of a dip is the upper arm level with the floor (shoulder about an elbow's height, a forearm above the hands), not the shoulders 7 cm over the bars: that folded the elbow ~150° and made the body jump */m.zb=-0.09;if(!d.cap&&!d.parH&&!d.parado&&d.t.length>1){const fa=rig.C0["cotovelo_e"].distanceTo(rig.C0["punho_e"]);m.yb=H+0.06+fa*0.9;m.zb=0.2}/* …and the chest goes forward of the hands (elbows back, ~90° at the bottom) */if(m.err&&d.err.half)m.yb=m.yt+(m.yb-m.yt)*d.err.half;
      /* 1.40: cap = captain's chair (pads at that height): forearms level on the pads, so the shoulders sit an upper arm above them and a forearm behind the hands, and stay put */
      if(d.parado)m.yb=m.yt;if(d.cap){const ua=rig.C0["ombro_e"].distanceTo(rig.C0["cotovelo_e"]),fa=rig.C0["cotovelo_e"].distanceTo(rig.C0["punho_e"])+0.06;m.yt=m.yb=H+0.05+ua*0.97;m.capZ=-fa}
      m.solve=(m,u,P)=>{for(let it=0;it<3;it++){rigPose(P);const c=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),ys=m.yt+(m.yb-m.yt)*sm(u),zs=d.cap?m.capZ:-0.02+(m.zb+0.02)*sm(u);
        P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+ys-c.y,P.pelve.pos[2]+zs-c.z]}}}
    else if(d.setup==="brucos"){/* 1.17: prone on an incline bench — chest on the pad (eq banco_brucos), toes on the floor behind */
      m.feet=null;pose0();m.dy=(d.chaoY||0.02)-Math.min(toeTip("d").y,toeTip("e").y);pose0()}/* 1.20: chaoY = toes higher (reverse hyper swings them lower) */
    else if(d.setup==="lado"){/* 1.17: lying on the left side (pelve incl 90): the lowest point of the body on the floor */
      m.feet=null;pose0();const ks=d.chaoK||Object.keys(parts).filter(k=>!/^(osso|fundo|base|pele_n|mama.*)$/.test(k));m.dy=(d.banco?0.445:0.004)-boxOf(ks).min.y;pose0()}
    else if(d.setup==="invertido"){/* 1.19: inverted row — heels on the floor, the straight body turns about them; hands on a bar at H */
      m.feet=null;const la=rig.C0["ombro_e"].distanceTo(rig.C0["cotovelo_e"])+rig.C0["cotovelo_e"].distanceTo(rig.C0["punho_e"]);m.H=d.barH||0.95;m.hB=m.H-la*0.95;m.hT=m.H-0.13;m.ang=null;
      m.solve=(m,u,P)=>{const hs=m.hB+(m.hT-m.hB)*sm(u);let a=m.ang==null?P.pelve.flex:m.ang;
        for(let it=0;it<5;it++){P.pelve.flex=a;rigPose(P);const hc=jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5);P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+0.075-hc.y,P.pelve.pos[2]-hc.z];rigPose(P);
          const sh=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),L=Math.max(0.5,Math.hypot(sh.y-0.075,sh.z));a+=THREE.MathUtils.radToDeg(Math.asin(Math.max(-1,Math.min(1,(hs-sh.y)/L))))*0.9}m.ang=a};
      const P=pose0();m.solve(m,0,P);rigPose(P);const sd2=jp("ombro_d"),se2=jp("ombro_e");m.barZ=(sd2.z+se2.z)/2;m.hand=[new THREE.Vector3(-m.gx,m.H-0.03,m.barZ),new THREE.Vector3(m.gx,m.H-0.03,m.barZ)];m.ang=null}
    else if(d.setup==="mergulho_bc"){/* bench dips: hands flat behind the body on a 44,5 cm bench, heels on the floor in front */
      m.feet=null;pose0();const ht=0.491,wy=(jp("punho_d").y+jp("punho_e").y)/2;m.dy=ht-wy;pose0();
      m.hand=[jp("punho_d"),jp("punho_e")];m.feet=[jp("tornozelo_d"),jp("tornozelo_e")].map(v=>({alvo:[v.x,0.075,v.z+0.12],plano:false}));
      m.solve=(m,u,P)=>{rigPose(P);const wy2=(jp("punho_d").y+jp("punho_e").y)/2;P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.hand[0].y-wy2,P.pelve.pos[2]]}}
    else if(d.setup==="parada"){/* 1.20: handstand against the wall — the hands flat on the floor, the body upside down; the arm angles set the height, the wall goes at the heels */
      const y0=d.maoY||0.046;m.feet=null;m.hand=[new THREE.Vector3(-m.gx,y0,0),new THREE.Vector3(m.gx,y0,0)];
      m.solve=(m,u,P)=>{const ik=P.ik;P.ik={};rigPose(P);const w=jp("punho_d").add(jp("punho_e")).multiplyScalar(0.5);P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+y0-w.y,P.pelve.pos[2]-w.z];P.ik=ik};
      const P=pose0();m.solve(m,0,P);rigPose(P);m.wallZ=Math.min(jp("tornozelo_d").z,jp("tornozelo_e").z)-0.075;m.hand=["d","e"].map(sd=>{const v=jp("punho_"+sd);v.y=y0;return v})}
    else if(d.setup==="joelhos"){/* 1.17b: kneeling upright, shins on the floor; the knees stay where they are (Nordic curl) */
      m.feet=null;pose0();const k0=jp("joelho_d").add(jp("joelho_e")).multiplyScalar(0.5);m.k0=new THREE.Vector3(0,d.kY||0.062,k0.z);/* 1.20: kY = the knees up on a machine (GHR) */
      m.solve=(m,u,P)=>{for(let it=0;it<3;it++){rigPose(P);const k=jp("joelho_d").add(jp("joelho_e")).multiplyScalar(0.5);P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.k0.y-k.y,P.pelve.pos[2]+m.k0.z-k.z]}}}
    else if(d.setup==="quatro"){/* 1.16: on hands and knees. The knees in d.joelhos (default both) on the floor; quadril and ombro flex in the poses
         are angles from the vertical (0 = thigh/arm straight down, 90 = forward, -90 = back): the pelvis tilt is added. The trunk
         tilts until the straight arms reach the floor, the hands under the shoulders */
      m.feet=null;const J=d.joelhos||["d","e"],la=rig.C0["ombro_e"].distanceTo(rig.C0["cotovelo_e"])+rig.C0["cotovelo_e"].distanceTo(rig.C0["punho_e"]),y0=d.maoY||0.046;m.hTop=y0+la*0.97;m.ph=null;m.rodaZ=null;
      m.solve=(m,u,P)=>{let ph=m.ph==null?P.pelve.flex:m.ph;const base={};for(const k of ["quadril_d","quadril_e","ombro_d","ombro_e"])base[k]={...(P[k]||{})};
        for(let it=0;it<5;it++){P.pelve.flex=ph;for(const k in base)P[k]={...base[k],flex:(base[k].flex||0)+ph};rigPose(P);
          const ky=J.reduce((a,sd)=>a+jp((d.emPe?"mtf1_":"joelho_")+sd).y,0)/J.length;/* 1.40: emPe = standing (ab wheel from the feet): the balls of the feet, not the knees, stay at kneeY */P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+(d.kneeY||0.08)-ky,P.pelve.pos[2]];rigPose(P);
          const sh=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),hp=jp("quadril_d").add(jp("quadril_e")).multiplyScalar(0.5),L=Math.max(0.3,sh.distanceTo(hp));
          const hs=d.roda?m.hTop+(d.roda.hFim-m.hTop)*sm(u):m.hTop;ph+=THREE.MathUtils.radToDeg(Math.asin(Math.max(-1,Math.min(1,(sh.y-hs)/L))))*0.9}m.ph=ph;
          if(d.roda){const sh=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5);m.rodaZ=sh.z+Math.sqrt(Math.max(0,(la*0.97)**2-(sh.y-y0)**2))}};
      const P=pose0();m.solve(m,0,P);rigPose(P);const sd2=jp("ombro_d"),se2=jp("ombro_e");m.hand=[new THREE.Vector3(sd2.x-0.02,0.046,sd2.z+0.03),new THREE.Vector3(se2.x+0.02,0.046,se2.z+0.03)];m.ph=null}
    else if(d.setup==="flexao"){/* push-up: the body turns about the toes so the shoulders go from straight arms to the chest near the floor */
      m.feet=null;m.toeZ=-0.75;const th0=THREE.MathUtils.degToRad(90-m.A.pelve.flex),ty=d.toeY||0.019;
      m.solve=(m,u,P)=>{const hs=m.hTop!=null?m.hTop+(m.hBot-m.hTop)*sm(u):0.6;let th=m.th==null?th0:m.th;
        for(let it=0;it<4;it++){P.pelve.flex=90-THREE.MathUtils.radToDeg(th);rigPose(P);const tc=d.apoioPe?toeTip(d.apoioPe):toeTip("d").add(toeTip("e")).multiplyScalar(0.5);/* 1.16: mountain climber, one foot on the floor */
          P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]-tc.y+ty,P.pelve.pos[2]+m.toeZ-tc.z];rigPose(P);const sh=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),L=Math.max(0.5,Math.hypot(sh.y-ty,sh.z-m.toeZ));
          th+=Math.asin(Math.max(-1,Math.min(1,(hs-sh.y)/L)))*0.9}m.th=th};
      /* first: arms straight from the shoulders to the floor; that gives the top height and where the hands go */
      const lu=rig.C0["ombro_e"].distanceTo(rig.C0["cotovelo_e"]),lf=rig.C0["cotovelo_e"].distanceTo(rig.C0["punho_e"]),la=lu+lf;
      const mx=d.maoX!=null?d.maoX:0.07;let maoY=d.maoY||0.046;
      if(d.bolaMaos){const R=d.bolaMaos;m.hTop=R*2+0.046+la*0.97;m.hBot=m.hTop;m.th=null;const P0=pose0();m.solve(m,0,P0);rigPose(P0);const hx=Math.max(Math.abs(jp("ombro_d").x-mx),Math.abs(jp("ombro_e").x+mx));maoY=R+Math.sqrt(Math.max(0.01,R*R-hx*hx))+0.042;m.th=null}
      m.hTop=d.maoX!=null||d.bolaMaos?maoY+Math.sqrt(Math.max(0.01,(la*0.97)**2-mx*mx)):maoY+la*0.97;m.hBot=m.err?(d.bolaMaos?maoY+0.21:0.25):(d.bolaMaos?maoY+0.155:0.2);m.th=null;
      /* 0.98 forearm plank: the shoulders one upper arm above the floor, the elbows under them, the forearms flat forward */
      if(d.fixo)m.hBot=m.hTop;/* 1.15: straight arms the whole time (push-up plus) */
      if(d.antebraco){m.hTop=m.hBot=0.05+lu*0.985}if(d.hBot)m.hBot=m.err&&d.err.hBot!=null?d.err.hBot:d.hBot;/* 1.17: pike push-up */
      const P=pose0();m.solve(m,0,P);rigPose(P);const sd2=jp("ombro_d"),se2=jp("ombro_e");
      m.hand=d.antebraco?[new THREE.Vector3(sd2.x+0.03,0.045,sd2.z+lf*0.97),new THREE.Vector3(se2.x-0.03,0.045,se2.z+lf*0.97)]:[new THREE.Vector3(sd2.x-mx,maoY,sd2.z+0.03),new THREE.Vector3(se2.x+mx,maoY,se2.z+0.03)];m.th=null}
    else if(d.setup==="ponte"){/* hip thrust: the back's contact point (upper back) stays on the bench edge E; feet where the top pose puts them */
      m.feet=null;m.E=new THREE.Vector3(0,0.432,0);const PB={...m.B,pegada_d:1,pegada_e:1};rigPose(PB);const tfB=trunkFrame(),T5=jp("T5");
      const bp=farthest(["dorsal_superior","trapezio_medio","infraespinhal","trapezio_inferior"],tfB.front.clone().negate()).p;bp.x=T5.x;m.backOff=bp.sub(T5).applyQuaternion(wq(rig.G.T5).invert());
      m.solve=(m,u,P)=>{const ik=P.ik;P.ik={};rigPose(P);const C=jp("T5").add(m.backOff.clone().applyQuaternion(wq(rig.G.T5)));P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.E.y-C.y,P.pelve.pos[2]+m.E.z-C.z];P.ik=ik};
      m.solve(m,1,PB);rigPose(PB);const ka=jp("tornozelo_d"),kb=jp("tornozelo_e");m.feet=[{alvo:[ka.x,A0.y,ka.z]},{alvo:[kb.x,A1.y,kb.z]}];if(d.umPe)m.feet[d.umPe==="d"?1:0]=null;
      /* the bar sits on the hip crease: offset from the pelvis, found at the top pose */
      const hc=jp("quadril_d").add(jp("quadril_e")).multiplyScalar(0.5),qp=wq(rig.G.pelve),pu=new THREE.Vector3(0,1,0).applyQuaternion(qp),pf=new THREE.Vector3(0,0,1).applyQuaternion(qp),hp=skinAt(["abdomen_infra","quad_reto_femoral","sartorio","adutores","deco"],hc,pu,pf,0.035);
      hp.addScaledVector(pf,0.05);hp.x=hc.x;m.hipOff=hp.sub(jp("pelve")).applyQuaternion(wq(rig.G.pelve).invert());
      pose0()}
    else if(d.setup==="bulgaro"){/* front (right) foot ahead, the back (left) foot's instep on a 45 cm bench behind */
      m.feet=[{alvo:[A0.x+0.01,A0.y,A0.z+0.36]},d.chao?{alvo:[A1.x-0.02,A1.y+0.06,A1.z-0.42],plano:false}:{alvo:[A1.x-0.02,0.45+0.055,A1.z-0.58],plano:false}];m.benchZ=A1.z-0.58-0.03;/* 1.43: chao = split squat, back foot on the floor */m.reach=0;pose0()}
    else if(d.setup==="serrote"){/* 1.00: the right shin lies on a flat bench (its lowest skin on the top), the left foot on the floor
        beside and a little behind the hip, the right hand flat on the bench under the shoulder */
      m.feet=null;pose0();const BT=0.445,kn=jp("joelho_d"),an=jp("tornozelo_d"),sh=an.clone().sub(kn).normalize(),c=kn.clone().lerp(an,0.45);
      m.dy=BT-skinAt(["pele"],c,sh,new THREE.Vector3(0,-1,0),0.2,0.07).y;pose0();
      const he=jp("quadril_e");m.feet=[null,{alvo:[he.x+0.13,A1.y,he.z-0.06],giro:10}];pose0();
      const S=jp("ombro_d"),k2=jp("joelho_d"),a2=jp("tornozelo_d");m.hand=new THREE.Vector3(S.x+0.01,BT+0.046,S.z+0.07);
      m.bench={y:BT,x:(k2.x+m.hand.x)/2,z0:a2.z+0.04,z1:m.hand.z+0.16}/* the foot hangs off the end */}
    else if(d.setup==="hack"){/* 1.00: the legs follow the rail line at the top (knees soft), the feet stay on the platform; the
        pelvis slides down the rails by `travel` (half with the mistake) and the legs bend by IK, the soles flat on the tilted platform */
      m.feet=null;const al=THREE.MathUtils.degToRad(d.inc),dn=new THREE.Vector3(0,-Math.cos(al),Math.sin(al));m.railDn=dn;
      m.trav=d.travel*(m.err&&d.err.half?d.err.half:1);pose0();
      const L=rig.C0.quadril_d.distanceTo(rig.C0.joelho_d)+rig.C0.joelho_d.distanceTo(rig.C0.tornozelo_d),hm=jp("quadril_d").add(jp("quadril_e")).multiplyScalar(0.5);
      m.dy=0.2-(hm.y+dn.y*L*0.975);m.dz=-hm.z;pose0();
      m.footQ=new THREE.Quaternion().setFromAxisAngle(X,-THREE.MathUtils.degToRad(d.tilt||0));
      const upPl=new THREE.Vector3(0,0,1).applyQuaternion(m.footQ);
      m.fa=["d","e"].map((sd,i)=>{const h=jp("quadril_"+sd).addScaledVector(dn,L*0.975);h.x+=(i?1:-1)*0.04;if(d.peU)h.addScaledVector(upPl,d.peU);return h});
      m.solve=(m,u,P)=>{const k=sm(u)*m.trav;P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.railDn.y*k,P.pelve.pos[2]+m.railDn.z*k];
        P.ik={pe_d:{alvo:m.fa[0].toArray(),plano:false},pe_e:{alvo:m.fa[1].toArray(),plano:false}};rigPose(P);for(const sd of ["d","e"])setWorldQ(rig.G["tornozelo_"+sd],m.footQ);P.ik=null};
      {const P=pose0();m.solve(m,0,P)}m.pv0=jp("pelve")}
    else if(d.setup==="andando"){/* 1.00: feet by IK; the trailing foot rolls onto its ball (heel up by up to `pmax`, toes flat);
        m.D = how far the hips go down, set so the back knee stays just above the floor */
      m.feet=null;const S=d.passo*(m.err&&d.err.passo?d.err.passo:1),pmax=THREE.MathUtils.degToRad(d.pmax!=null?d.pmax:m.err?35:55),c01=v=>Math.min(1,Math.max(0,v));
      const R={d:{a:rig.C0.tornozelo_d.clone(),b:rig.C0.mtf1_d.clone()},e:{a:rig.C0.tornozelo_e.clone(),b:rig.C0.mtf1_e.clone()}};m.D=d.D!=null?d.D:0.34;/* 1.14: D and pmax per movement (farmer walk: short steps, no lunge) */
      /* foot state at u: [z, lift, pitch] per side */
      const feet=u=>{if(d.modo==="fr"){const h=sm(u);return {d:[0,0,S*0.48],e:[0,0,-S*0.52],pD:0,pE:pmax*(0.35+0.65*h),h,pz:0}}
        const ph=Math.min(3.9999,u*4),sg=Math.floor(ph),f=ph-sg,ld=sg<2?"d":"e",tr=ld==="d"?"e":"d",o={};
        if(d.modo==="tr"||d.modo==="cz"){const cx=d.cx?d.cx*(tr==="d"?1:-1):0;
          if(sg%2===0){const a=sm(c01(f/0.55)),h=sm(c01((f-0.2)/0.8));o[ld]=[0,0,0];o[tr]=[cx*a,0.07*Math.sin(Math.PI*a),-S*a];o.h=h;o.pz=-S*0.42*h}
          else{const h=1-sm(c01(f/0.6)),a=1-sm(c01((f-0.35)/0.65));o[ld]=[0,0,0];o[tr]=[cx*a,0.07*Math.sin(Math.PI*a),-S*a];o.h=h;o.pz=-S*0.42*h}
          o["p"+tr.toUpperCase()]=pmax*o.h;o["p"+ld.toUpperCase()]=0;return o}
        /* T63: the hips start down and the back foot starts forward earlier (were 0.25 / 0.35 of the step): the swinging leg
           no longer snaps straight and bends again mid-step */
        if(sg%2===0){const a=sm(c01(f/(d.sw||0.45))),h=sm(c01((f-0.1)/0.9));o[ld]=[S/2*a,0.07*Math.sin(Math.PI*a),0];o[tr]=[-S/2*sm(f),0,pmax*h];o.h=h}
        else{const h=1-sm(c01(f/(d.hu||0.6))),a=sm(c01((f-0.1)/0.9));o[ld]=[S/2*(1-sm(f)),0,0];o[tr]=[-S/2*(1-a),0.07*Math.sin(Math.PI*a),pmax*(1-sm(c01(f/0.5)))];o.h=h}
        return o};
      m.solve=(m,u,P)=>{const F=feet(u),y0=d.modo==="fr"?0.068:0.012;P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]-y0-m.D*F.h,P.pelve.pos[2]+(F.pz||0)];P.ik={};
        for(const sd of ["d","e"]){const st=Array.isArray(F[sd])?F[sd]:null,dx=st&&st.length===3&&d.modo?st[0]:0,dz=st&&st.length===3&&d.modo?st[2]:F[sd][0],l=st?st[1]:0,p=d.modo?F["p"+sd.toUpperCase()]:st[2],q=new THREE.Quaternion().setFromAxisAngle(X,p),b=R[sd].b.clone();b.x+=dx;b.z+=dz;b.y+=l;
          P.ik["pe_"+sd]={alvo:b.clone().add(R[sd].a.clone().sub(R[sd].b).applyQuaternion(q)).toArray(),plano:false,q};
          for(let i=1;i<=5;i++)P["mtf"+i+"_"+sd]={flex:-THREE.MathUtils.radToDeg(p)}}
        rigPose(P)};
      /* the back knee 3 cm above the floor at the bottom */
      if(d.D==null)for(let it=0;it<4;it++){const P=pose0();m.solve(m,d.modo==="fr"?1:0.25,P);m.D=Math.min(0.5,Math.max(0.1,m.D+jp("joelho_e").y-0.085))}
      m.reach=0;pose0()}
    else if(d.setup==="ponta"){/* calf raise: no leg IK; the body is moved so the balls of the feet stay where they are */
      m.feet=null;rigPose({});const S=d.umPe?[d.umPe]:["d","e"],b0=S.reduce((a,sd)=>a.add(jp("mtf1_"+sd)),new THREE.Vector3()).multiplyScalar(1/S.length);m.ball=b0;m.foot0={d:jp("mtf1_d").sub(jp("tornozelo_d")),e:jp("mtf1_e").sub(jp("tornozelo_e"))};
      m.solve=(m,u,P)=>{P.ik={};rigPose(P);/* the toes bend back by as much as the foot tips forward (measured, so bent knees count too) */
        for(const sd of S){const v=jp("mtf1_"+sd).sub(jp("tornozelo_"+sd)),r=m.foot0[sd],pt=Math.atan2(v.y,Math.hypot(v.x,v.z))-Math.atan2(r.y,Math.hypot(r.x,r.z));for(let i=1;i<=5;i++)P["mtf"+i+"_"+sd]={flex:THREE.MathUtils.radToDeg(pt)}}rigPose(P);const b=S.reduce((a,sd)=>a.add(jp("mtf1_"+sd)),new THREE.Vector3()).multiplyScalar(1/S.length);const lf=m.lift?m.lift[0]+(m.lift[1]-m.lift[0])*sm(u):0;P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.ball.y-b.y+lf,P.pelve.pos[2]+m.ball.z-b.z]};
      m.lift=[0,0];pose0()}
    else if(d.setup==="pant_se"){/* seated calf raise: glutes on a 38 cm seat, lowest foot contact stays on the floor while heels rise */
      m.feet=null;pose0();m.dy=(d.seat||0.38)-farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.y;pose0();
      const S=d.umPe?[d.umPe]:["d","e"];
      m.solve=(m,u,P)=>{for(let it=0;it<4;it++){rigPose(P);const b=Math.min(...S.map(sd=>Math.min(jp("mtf1_"+sd).y-0.038,jp("tornozelo_"+sd).y-0.072)));
        for(const sd of S)P["quadril_"+sd]={...(P["quadril_"+sd]||{}),flex:(P["quadril_"+sd]?.flex||88)-b*90}}}}
    else if(d.setup==="remo"){/* seated cable row: glutes on a 42 cm seat, the legs by their angles, the feet on a plate where they are */
      m.feet=null;pose0();m.dy=0.42-farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.y;pose0();const am=jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5),sh=new THREE.Vector3(0,-1,0).applyQuaternion(wq(rig.G.tornozelo_d));sh.x=0;sh.normalize();
      /* the foot plate flat against the soles (the sole's normal = rest "down" turned with the foot) */m.plateN=sh;m.feet=[{alvo:jp("tornozelo_d").toArray(),plano:false},{alvo:jp("tornozelo_e").toArray(),plano:false}];m.plate=skinAt(["pele"],am,X,sh,0.4,0.4);m.plate.x=0;m.plateZ=m.plate.z;m.seatZ=farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.z}
    else if(d.setup==="maquina"){/* seated on a machine: glutes on the seat, legs by their angles (no IK: the machine moves them) */
      m.feet=null;pose0();m.dy=(d.seat||0.5)-farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.y;pose0()}
    else if(d.setup==="legpress"){/* the sled line goes from the ankles at the start pose to the ankles at the end pose; the feet
        stay flat on the sled (soles facing up the rails) and the legs follow by IK */
      m.feet=null;pose0();m.dy=0.5-farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.y;pose0();const S=d.umPe?[d.umPe]:["d","e"],fa=S.map(sd=>jp("tornozelo_"+sd));
      {const P=lerpP(m.A,m.B,1);P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.dy,P.pelve.pos[2]];P.ik={};rigPose(P)}const fb=S.map(sd=>jp("tornozelo_"+sd));
      const sum=a=>a.reduce((x,y)=>x.add(y),new THREE.Vector3());
      m.rail=d.pantLp?new THREE.Vector3(0,1,1).normalize():d.railV?new THREE.Vector3(...d.railV).normalize():sum(fa).sub(sum(fb)).normalize();m.travel=d.pantLp?0.08:sum(fa).sub(sum(fb)).length()/S.length*(d.travK||1);m.fa=fa;
      if(d.pantLp)m.fa.forEach(p=>p.addScaledVector(m.rail,-0.015));
      if(d.peS){const upS=new THREE.Vector3(0,m.rail.z,-m.rail.y);m.fa.forEach(p=>p.addScaledVector(upS,d.peS))}
      const th=Math.atan2(m.rail.z,m.rail.y);/* sole normal = rest "down" turned about x so that it points up the rails */m.footQ=new THREE.Quaternion().setFromAxisAngle(X,-Math.PI+th);
      m.solve=(m,u,P)=>{const k=sm(u),j=m.err&&d.err.joelho?d.err.joelho*k:0;P.ik={};S.forEach((sd,i)=>{P.ik["pe_"+sd]={alvo:m.fa[i].clone().addScaledVector(m.rail,(d.pantLp?1:-1)*m.travel*k).toArray(),plano:false,joelho:j}});
        m.sledK=d.pantLp?-k:k;rigPose(P);for(const sd of S){const fq=d.pantLp?m.footQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X,-THREE.MathUtils.degToRad(P["tornozelo_"+sd]?.flex||0))):m.footQ;setWorldQ(rig.G["tornozelo_"+sd],fq)}P.ik=null};pose0()}
    else if(d.setup==="declinado"){/* 1.01: head-down bench: the back's lowest point 40 cm up, legs by their angles (knees over the roller) */
      m.feet=null;pose0();m.dy=0.40-farthest(["dorsal_superior","trapezio_medio","infraespinhal"],new THREE.Vector3(0,-1,0)).p.y;pose0();m.supZ=jp("cabeca").z-0.1;
      /* 1.40: costasFixas = the top of the back (T1) stays where it is, so the hips swing up around it (reverse crunch with the head up) */
      if(d.costasFixas){m.t1=jp("T1");m.solve=(m,u,P)=>{for(let it=0;it<2;it++){rigPose(P);const t=jp("T1");P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.t1.y-t.y,P.pelve.pos[2]+m.t1.z-t.z]}}}}
    else if(d.setup==="inclinado"){/* seated on an adjustable bench: glutes on a 47 cm seat, feet flat on the floor where the shins point */
      m.feet=null;pose0();m.dy=(d.seat||0.47)-farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.y;pose0();
      /* feet on the floor right under the knees (thighs level on the seat, shins upright), a little wider */
      const ka=jp("joelho_d"),kb=jp("joelho_e");m.feet=[{alvo:[ka.x-0.05,A0.y,ka.z+0.04]},{alvo:[kb.x+0.05,A1.y,kb.z+0.04]}];pose0()}
    /* references of the path, at the starting pose */
    pose0();const tf=trunkFrame(),sd=jp("ombro_d"),se=jp("ombro_e"),la=sd.distanceTo(jp("cotovelo_d"))+jp("cotovelo_d").distanceTo(jp("punho_d"));
    if(d.bar==="frente"){/* 1.01: the bar rests on the front deltoids, 1,6 cm out from the skin at shoulder height (kept relative to T1) */
      const c=sd.clone().add(se).multiplyScalar(0.5).addScaledVector(tf.up,0.0);const p=skinAt(["ombro_frontal","peito_superior"],c,tf.up,tf.front,0.03,0.2).addScaledVector(tf.front,0.034);p.x=0;
      m.frOff=p.sub(jp("T1")).applyQuaternion(wq(rig.G.T1).invert())}
    if(d.bar==="peito"){const sz=(sd.z+se.z)/2,pInf=farthest([d.toque==="sup"?"peito_superior":"peito_inferior"],Z).p.z,cz=sz*0.25+pInf*0.75+(m.err&&d.err.low||0);
      const chY=skinAt(["peito_superior","peito_medial","peito_inferior","mama"],/* 1.01: on the ♀ the bar touches the breast, not the muscle under it */new THREE.Vector3(0,(sd.y+se.y)/2+0.15,cz),Z,Y,0.04,0.14).y;
      m.low=new THREE.Vector3(0,chY+0.016+(d.barAlto||0)+(m.err&&d.err.alto||0),cz);
      const dx=m.gx-Math.abs(sd.x),reach=la*0.988+0.068;m.top=new THREE.Vector3(0,(sd.y+se.y)/2+Math.sqrt(Math.max(0.01,reach*reach-dx*dx)),sz+0.035)}
    if(d.bar==="remo"){m.legs=m.legs||legFront();m.hang=hangBar(m,(sd.z+se.z)/2+0.02,!!d.floor);const bl=farthest(["abdomen_supra","abdomen_infra"],tf.front);m.belly=bl.p.clone().addScaledVector(tf.front,0.03);if(m.sex==="f")m.belly.addScaledVector(tf.up,-0.03);m.belly.x=0}
    if(d.bar==="press"){const fr=farthest(["peito_superior"],new THREE.Vector3(0,0,1));const sy=(sd.y+se.y)/2,sz=(sd.z+se.z)/2;
      m.low=new THREE.Vector3(0,sy+0.02,Math.max(fr.d+0.03,sz+0.12));{const hb=boxOf(["cabeca"]),h=jp("cabeca");m.face={z:hb.max.z-h.z,lo:hb.min.y+0.06-h.y,hi:hb.max.y-h.y}}const dx=m.gx-Math.abs(sd.x),reach=la*0.97+0.075;m.top=new THREE.Vector3(0,sy+Math.sqrt(Math.max(0.01,reach*reach-dx*dx)),sz-0.01)}
    if(d.db==="press"||d.db==="ohp"){const reach=la*0.97+0.06;m.dbA=[];m.dbB=[];
      for(const [S,s] of [[sd,-1],[se,1]]){const lat=new THREE.Vector3(s,0,0);
        if(d.db==="press"){m.dbA.push(S.clone().add(new THREE.Vector3(0,reach,0)).addScaledVector(lat,0.055));m.dbB.push(S.clone().addScaledVector(tf.front,d.dbB?d.dbB[0]:0.11).addScaledVector(tf.up,d.dbB?d.dbB[1]:-0.11).addScaledVector(lat,(d.dbB?d.dbB[2]:0.215)+(m.err&&d.err.dbLat||0)))/* 1.36: d.dbB = [front, up, lat] of the low point (floor press: the elbows stop on the floor) */}
        else{m.dbA.push(S.clone().addScaledVector(lat,0.16).addScaledVector(tf.up,0.13).addScaledVector(tf.front,0.06));m.dbB.push(S.clone().addScaledVector(tf.up,reach).addScaledVector(lat,-0.02).addScaledVector(tf.front,0.03))}}}
    if(d.db==="hang")m.reach=la*0.97+0.06;
    if(d.bar==="puxada"){/* top: straight arms overhead (a little in front); bottom: the top of the chest at the end pose */
      const dx=m.gx-Math.abs(sd.x),reach=la*0.97+0.075;m.top=new THREE.Vector3(0,(sd.y+se.y)/2+Math.sqrt(Math.max(0.01,reach*reach-dx*dx)),(sd.z+se.z)/2+0.07);
      const P=lerpP(m.A,m.B,1);P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.dy,P.pelve.pos[2]+m.dz];P.ik=m.feet?{pe_d:m.feet[0],pe_e:m.feet[1]}:{};rigPose(P);const t2=trunkFrame();
      const loF=d.lowOff?d.lowOff[0]:0.035,loU=d.lowOff?d.lowOff[1]:0.03,loK=d.lowOff?["peito_superior","peito_medial","mama"]:["peito_superior"];
      m.low=farthest(loK,t2.front).p.addScaledVector(t2.front,loF).addScaledVector(t2.up,loU);m.low.x=0;pose0();m.pulley=new THREE.Vector3(0,m.top.y+0.5,m.top.z+0.02)}
    if(d.bar==="vpega"){/* arms straight forward at belly height → the handle just in front of the belly */
      const bl=farthest(["abdomen_supra"],Z).p,h=bl.y+0.02,S=sd.clone().add(se).multiplyScalar(0.5),dx=d.barra?Math.max(0,m.gx-Math.abs(sd.x)):0,reach=la*(m.err?0.9:0.94)+0.075;
      m.top=new THREE.Vector3(0,h,S.z+Math.sqrt(Math.max(0.01,reach*reach-(S.y-h)**2-dx*dx)));
      /* the end: in front of the belly as it is at the end pose (with the mistake, the trunk leans back) */
      {const P=lerpP(m.A,m.B,1);P.pelve.pos=[P.pelve.pos[0],P.pelve.pos[1]+m.dy,P.pelve.pos[2]+m.dz];P.ik={};rigPose(P);const b2=farthest(["abdomen_supra"],Z).p;m.low=new THREE.Vector3(0,h,b2.z+0.07);pose0()}m.pulley=new THREE.Vector3(0,h,Math.max(m.plateZ+0.3,m.top.z+0.3))}
    if((d.hands==="bar"||d.holds==="bar"||d.holds==="hx")&&d.bar!=="fixa"&&d.bar!=="paralela"){m.bar=d.holds==="hx"?hexBar(m.gx):d.barra==="vpega"?vHandle():d.barra==="cabo"?cabBar():d.barra==="curta"?curlBar():d.barra==="lat"?latBar():d.bar==="puxada"?latBar():d.bar==="vpega"?vHandle():barbell();m.g.add(m.bar)}
    if(d.holds==="corda"){m.rope=rope();m.g.add(m.rope)}
    if(d.holds==="pular"){/* 1.21: jump rope — 18 short pieces from hand to hand, the loop turns about the line between the hands (placeHeld) */const mt=eqMat(0x2f6f9f,0,.6);m.jr=Array.from({length:18},()=>eqMesh(new THREE.CylinderGeometry(0.006,0.006,1,6),mt,"pad",m.g))}
    if(d.holds==="rolo"){/* 1.20: wrist roller — a short handle, a cord down to a small plate that rises as u goes to 1 */const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.46,16).rotateZ(Math.PI/2),eqMat(0x8a6a48,0,.7)));
      for(const o of g.children){o.userData.idm=new THREE.ShaderMaterial({uniforms:{clipY:CLIPU,cl:{value:0},id:{value:EQID.bar},sd:{value:0}},vertexShader:idVS,fragmentShader:idFS,side:THREE.DoubleSide});eqMeshes.push(o)}m.bar=g;m.g.add(g);
      m.wrC=eqMesh(new THREE.CylinderGeometry(0.004,0.004,1,6),eqMat(0xd9d4c7,0,.8),"pad",m.g);m.wrP=eqMesh(plateGeo(),eqMat(0x24272b,.3,.55),"plate",m.g);m.wrP.scale.setScalar(0.4)}
    if(d.holds==="kb"){const mk=()=>{const g=new THREE.Group(),ir=eqMat(0x24272b,.3,.55);const hd=new THREE.Mesh(new THREE.TorusGeometry(0.055,0.011,10,24,Math.PI),ir);hd.rotation.y=Math.PI/2;g.add(hd);const bl=new THREE.Mesh(new THREE.SphereGeometry(0.095,24,16),ir);bl.position.y=-0.13;g.add(bl);
        for(const o of [hd,bl]){o.userData.idm=new THREE.ShaderMaterial({uniforms:{clipY:CLIPU,cl:{value:0},id:{value:EQID.plate},sd:{value:0}},vertexShader:idVS,fragmentShader:idFS,side:THREE.DoubleSide});eqMeshes.push(o)}if(d.dbS){g.scale.setScalar(d.dbS);g.userData.s=d.dbS}m.g.add(g);return g};m.kb=d.kbs?(d.um?[mk()]:[mk(),mk()]):mk()}
    if(d.holds==="landmine"||(d.eq&&d.eq.includes("tbar"))){m.lm=eqMesh(new THREE.CylinderGeometry(0.014,0.014,1,12),eqMat(0xc9cdd3,.6,.3),"bar",m.g);m.lmPl=eqMesh(plateGeo(),eqMat(0x24272b,.3,.55),"plate",m.g);m.lmPl.scale.setScalar(0.85)}
    if(d.holds==="caneleira")m.strap=eqMesh(new THREE.CylinderGeometry(0.058,0.058,0.075,16),eqMat(0x1e2125,0,.6),"pad",m.g);
    if(d.holds==="anilha"){m.plate2=eqMesh(plateGeo(),eqMat(0x24272b,.3,.55),"plate",m.g);m.plate2.scale.setScalar(0.5);m.plate2.rotation.z=Math.PI/2}
    if(d.holds==="bola"){m.ballR=d.bolaR||0.3;m.swiss=eqMesh(new THREE.SphereGeometry(m.ballR,36,22),eqMat(0x3d6f9e,0,.55),"pad",m.g)}
    if(d.holds==="bola_j")m.kball=eqMesh(new THREE.SphereGeometry(0.1,24,16),eqMat(0x3d6f9e,0,.55),"pad",m.g);
    if(d.holds==="bola2")m.mball=eqMesh(new THREE.SphereGeometry(0.115,24,16),eqMat(0x2a2d32,0,.65),"plate",m.g);
    if(d.roda){m.wheel=eqMesh(new THREE.CylinderGeometry(0.09,0.09,0.06,28).rotateZ(Math.PI/2),eqMat(0x24272b,.2,.6),"plate",m.g);m.wheelAx=eqMesh(new THREE.CylinderGeometry(0.013,0.013,0.34,10).rotateZ(Math.PI/2),eqMat(0xc9cdd3,.6,.3),"bar",m.g)}
    if(d.holds==="alcas"){m.alcas=d.um?[dHandle()]:[dHandle(),dHandle()];m.alcas.forEach(a=>m.g.add(a))}
    if((d.hands==="db"||d.holds==="db")&&d.holds!=="kb"){m.db=(d.um||d.dbCen)?[dumbbell()]:[dumbbell(),dumbbell()];m.db.forEach(x=>{if(d.dbS){x.scale.setScalar(d.dbS);x.userData.s=d.dbS}/* 1.07: a lighter, smaller dumbbell */m.g.add(x)})}
    frame(0);
    const E=d.eq||[],FR=()=>eqMat(0x33373d,.45,.45),ST=()=>eqMat(0xc9cdd3,.6,.3);
    if(E.includes("stands"))for(const s of [-1,1])upright(m.g,s*0.6,m.bar.position.z+0.85,-1,m.bar.position.y-0.06,FR(),ST());
    if(E.includes("blocos")){const h=m.bar.position.y-0.225;/* 1.09: a block under each pair of plates, the bar resting on them at the start */
      for(const s of [-1,1])ebox(m.g,0.16,h,0.5,s*0.735,h/2,m.bar.position.z,FR(),"frame")}
    if(E.includes("banco"))flatBench(m.g,0.445,m.headZ,m.pv.z+0.22);
    if(E.includes("suportes")&&m.supZ==null)m.supZ=jp("cabeca").z-0.12;
    if(E.includes("bola")){/* 1.40: stability ball under the low back, resting on the floor (radius from where the back is) */
      const tf=trunkFrame(),bkN=tf.front.clone().negate(),P=jp("L3").addScaledVector(bkN,0.1),R=Math.min(0.36,Math.max(0.24,P.y/(1-bkN.y)));
      const ball=eqMesh(new THREE.SphereGeometry(R,40,28),eqMat(0x3a4a5c,.05,.55),"pad",m.g);ball.position.set(0,R,P.z+bkN.z*R)}
    if(E.includes("banco_dec")){/* 1.01: a pad along the back (head-down), a roller over the front of the shins, a frame */
      const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),tf=trunkFrame(),bkN=tf.front.clone().negate(),bk=farthest([...BACKK,...GLUTK],bkN).p,mid=jp("L3");
      const bp=ebox(m.g,0.28,0.06,1.25,0,0,0,pad,"pad");bp.quaternion.setFromUnitVectors(Z,tf.up);bp.position.copy(mid).addScaledVector(bkN,bkN.dot(bk.clone().sub(mid))+0.03).addScaledVector(tf.up,0.1);bp.position.x=0;
      const sh=jp("tornozelo_d").sub(jp("joelho_d")).normalize(),fw=sh.clone().cross(X).normalize();const shin=skinAt(["pele"],jp("joelho_d").lerp(jp("tornozelo_d"),0.8),sh,fw,0.04,0.06);
      const ro=eqMesh(d.alca?new THREE.CylinderGeometry(0.016,0.016,0.4,16).rotateZ(Math.PI/2):new THREE.CylinderGeometry(0.045,0.045,0.4,24).rotateZ(Math.PI/2),d.alca?eqMat(0xc9cdd3,.6,.3):pad,"pad",m.g);ro.position.copy(shin).addScaledVector(fw,0.045);ro.position.x=0;
      /* 1.40: alca = no shin roller; a handle across the bench where the hands are (behind the head) */
      if(d.alca){ro.position.copy(jp("punho_d").add(jp("punho_e")).multiplyScalar(0.5));ro.position.x=0}
      const lo=bp.position.clone().addScaledVector(tf.up,-0.6).addScaledVector(bkN,0.05),hi=bp.position.clone().addScaledVector(tf.up,0.55).addScaledVector(bkN,0.05);
      for(const q of [lo,hi])ebox(m.g,0.06,Math.max(0.05,q.y),0.06,0,Math.max(0.05,q.y)/2,q.z,fr,"frame");setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(0,ro.position.y,ro.position.z),new THREE.Vector3(0,lo.y,lo.z));
      ebox(m.g,0.46,0.04,Math.abs(hi.z-ro.position.z)+0.2,0,0.02,(hi.z+ro.position.z)/2,fr,"frame");ebox(m.g,0.05,Math.max(0.05,ro.position.y),0.05,0,Math.max(0.05,ro.position.y)/2,ro.position.z,fr,"frame")}
    if(E.includes("suportes"))for(const s of [-1,1])upright(m.g,s*0.56,m.supZ,1,m.top.y-0.12,FR(),ST());
    if(E.includes("smith")&&m.bar){const bz=m.bar.position.z,H=Math.max(2.15,(m.top?m.top.y:m.bar.position.y)+0.28);
      for(const s of [-1,1]){setCyl(eqMesh(new THREE.CylinderGeometry(0.015,0.015,1,12),ST(),"frame",m.g),new THREE.Vector3(s*0.85,0.04,bz),new THREE.Vector3(s*0.85,H,bz));
        ebox(m.g,0.06,H,0.06,s*0.92,H/2,bz-0.18,FR(),"frame");ebox(m.g,0.06,0.04,0.8,s*0.9,0.02,bz-0.1,FR(),"frame")}
      ebox(m.g,1.9,0.06,0.06,0,H,bz-0.18,FR(),"frame");ebox(m.g,1.84,0.04,0.05,0,0.02,bz-0.46,FR(),"frame")}
    if(E.includes("barra_fixa"))pullBar(m.g,m.H,d.gd==="Z"?m.gx:0);
    if(E.includes("cinto_peso")){const fr=eqMat(0x1e2125,0,.65),st=eqMat(0xc9cdd3,.6,.3),wt=eqMat(0x24272b,.3,.55);
      m.belt=eqMesh(new THREE.CylinderGeometry(0.165,0.165,0.06,24,1,true),fr,"pad",m.g);m.belt.scale.set(1,1,0.72);
      m.beltC=eqMesh(new THREE.CylinderGeometry(0.005,0.005,1,6),st,"frame",m.g);m.beltP=eqMesh(plateGeo(),wt,"plate",m.g);m.beltP.scale.setScalar(0.68);placeHeld(m)}
    if(E.includes("polia_face")){const k=m.knot||hook("d").c;m.pulley=new THREE.Vector3(0,k.y,k.z+0.7);cableTower(m.g,m.pulley,m.pulley.z+0.3,false)}
    /* 1.16: one tower beside the body (lado 1 = left, -1 = right), the pulley at the hands' height at the start (Pallof, external rotation) */
    /* 1.17: incline pad under the chest along the trunk, a post and a foot (prone moves: T raise, Kelso shrug, spider curl…) */
    if(E.includes("banco_brucos")){const tf=trunkFrame(),c=farthest(["peito_medial","peito_inferior","abdomen_supra"],tf.front).p,pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45);
      const ny=tf.front.clone().negate(),nz=new THREE.Vector3(1,0,0).cross(ny).normalize(),ctr=c.clone().addScaledVector(tf.front,0.035).addScaledVector(nz,-0.12);ctr.x=0;
      const bx=ebox(m.g,0.28,0.07,0.8,0,0,0,pad,"pad");bx.position.copy(ctr);bx.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1,0,0),ny,nz));
      const lo=ctr.clone().addScaledVector(nz,d.posteTras?-0.44:-0.3).addScaledVector(tf.front,0.05);ebox(m.g,0.06,lo.y,0.06,0,lo.y/2,lo.z,fr,"frame");ebox(m.g,0.4,0.04,0.5,0,0.02,lo.z,fr,"frame")}
    if(E.includes("banco_seal")){const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45);
      const lo=boxOf(["peito_medial","peito_inferior","abdomen_supra","quad_reto_femoral"]).min.y,shZ=jp("ombro_d").z,anZ=jp("tornozelo_d").z;
      const z1=shZ+0.12,z0=anZ+0.12,H=lo-0.01;
      ebox(m.g,0.28,0.06,z1-z0,0,H-0.03,(z0+z1)/2,pad,"pad");
      for(const zz of [z0+0.1,z1-0.06]){ebox(m.g,0.08,H-0.06,0.08,0,(H-0.06)/2,zz,fr,"frame");ebox(m.g,0.42,0.04,0.22,0,0.02,zz,fr,"frame")}}
    if(E.includes("faixa")){const k=jp("joelho_d").add(jp("joelho_e")).multiplyScalar(0.5),fr=eqMat(0x33373d,.45,.45),bm=eqMat(0x3b7a57,0,.6);m.bandA=new THREE.Vector3(0,k.y,k.z+1.0);ebox(m.g,0.08,k.y+0.1,0.08,0,(k.y+0.1)/2,m.bandA.z+0.04,fr,"frame");ebox(m.g,0.4,0.04,0.4,0,0.02,m.bandA.z+0.04,fr,"frame");
      m.band=[0,1,2].map(()=>eqMesh(new THREE.CylinderGeometry(0.012,0.012,1,8),bm,"pad",m.g))}
    if(E.includes("elastico")){const bm=eqMat(0x3b7a57,0,.6),fr=eqMat(0x33373d,.45,.45),S=d.um?[d.um]:["d","e"];
      if(d.el==="pe"){m.elA=S.map(sd=>{const p=jp("tornozelo_"+sd);return new THREE.Vector3(p.x,0.015,p.z+0.05)})}
      else{const k=m.knot||hook(d.um||"d").c;let ax=0,ay=d.py!=null?d.py:k.y,az=k.z+(d.pz!=null?d.pz:0.8);
        if(d.lado){ax=(d.lado||1)*0.9;ay=d.ph||k.y;az=k.z}else if(d.pd!=null){az=k.z+d.pd;ay=d.py!=null?d.py:0.25}
        m.elA=[new THREE.Vector3(ax,ay,az)];const colZ=ax?az:az+(az<k.z?-0.08:0.08),px=ax?ax+(ax>0?0.05:-0.05):0,H=Math.max(0.5,ay+0.12);
        ebox(m.g,0.07,H,0.07,px,H/2,colZ,fr,"frame");ebox(m.g,0.36,0.04,0.36,px,0.02,colZ,fr,"frame")}
      m.el=S.map(()=>eqMesh(new THREE.CylinderGeometry(0.01,0.01,1,8),bm,"pad",m.g));placeHeld(m)}
    if(E.includes("tbar")&&m.bar){m.lmP=new THREE.Vector3(0,0.04,m.bar.position.z+1.35);ebox(m.g,0.22,0.06,0.22,0,0.02,m.lmP.z,FR(),"frame");placeHeld(m)}
    if(E.includes("pivo")){const c=d.um?hook(d.um).c:hook("d").c.add(hook("e").c).multiplyScalar(0.5),L=1.9,dy=c.y-0.06,dz=Math.sqrt(Math.max(0.1,L*L-dy*dy));m.lmP=d.lmSide?new THREE.Vector3(c.x+d.lmSide[0],0.06,c.z+d.lmSide[1]):new THREE.Vector3(0,0.06,c.z+dz);const fr=eqMat(0x33373d,.45,.45);ebox(m.g,0.24,0.06,0.24,m.lmP.x,0.03,m.lmP.z,fr,"frame");placeHeld(m)}
    if(E.includes("caixa")){const H=d.caixa,fr=eqMat(0x1e2125,0,.6);ebox(m.g,0.5,H,0.42,0,H/2,m.caixaZ,fr,"pad")}
    if(E.includes("parede")){const fr=eqMat(0xd8d4cc,0,.9),pad=eqMat(0x3d6f9e,0,.6);const a=jp("punho_d"),b=jp("punho_e");m.wallZ=Math.max(a.z,b.z)+0.12;ebox(m.g,1.6,2.3,0.08,0,1.15,m.wallZ+0.04,fr,"frame");
      m.roller=eqMesh(new THREE.CylinderGeometry(0.06,0.06,0.42,20).rotateZ(Math.PI/2),pad,"pad",m.g)}
    if(E.includes("barra_baixa")){const st=eqMat(0xc9cdd3,.6,.3),fr=eqMat(0x33373d,.45,.45);const br=eqMesh(new THREE.CylinderGeometry(0.016,0.016,1.3,14).rotateZ(Math.PI/2),st,"bar",m.g);br.position.set(0,m.H,m.barZ);for(const s2 of [-1,1]){ebox(m.g,0.06,m.H+0.1,0.06,s2*0.65,(m.H+0.1)/2,m.barZ,fr,"frame");ebox(m.g,0.08,0.04,0.6,s2*0.65,0.02,m.barZ,fr,"frame")}}
    if(E.includes("ghr")){/* 1.20: glute-ham machine — a pad in front of the knees, a plate behind the feet, on a frame */const fr=eqMat(0x33373d,.45,.45),pad=eqMat(0x1e2125,0,.6),k=m.k0,a=jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5);
      ebox(m.g,0.34,0.12,0.2,0,k.y-0.11,k.z+0.06,pad,"pad");ebox(m.g,0.34,0.26,0.04,0,a.y,a.z-0.11,fr,"frame");ebox(m.g,0.06,k.y-0.17,0.06,0,(k.y-0.17)/2,k.z+0.06,fr,"frame");
      ebox(m.g,0.06,a.y,0.06,0,a.y/2,a.z-0.11,fr,"frame");ebox(m.g,0.06,0.04,Math.abs(k.z-a.z)+0.4,0,0.02,(k.z+a.z)/2,fr,"frame");ebox(m.g,0.5,0.04,0.06,0,0.02,k.z+0.2,fr,"frame");ebox(m.g,0.5,0.04,0.06,0,0.02,a.z-0.2,fr,"frame")}
    if(E.includes("hiper45")){/* 1.20: 45° back-extension bench — a pad under the front of the upper thighs, a plate under the feet and a roller behind the calves, on a slanted beam */
      const fr=eqMat(0x33373d,.45,.45),pad=eqMat(0x1e2125,0,.6),H=jp("quadril_d").add(jp("quadril_e")).multiplyScalar(0.5),K=jp("joelho_d").add(jp("joelho_e")).multiplyScalar(0.5),A=jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5);
      const t=H.clone().sub(A).normalize(),n=new THREE.Vector3(0,-t.z,t.y),q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1,0,0),n,t)),put=(o,p)=>{o.position.copy(p);o.quaternion.copy(q);return o};
      const pc=K.clone().lerp(H,0.75).addScaledVector(n,0.12);put(ebox(m.g,0.34,0.08,0.32,0,0,0,pad,"pad"),pc);
      const fc=A.clone().addScaledVector(t,-0.1).addScaledVector(n,0.03);put(ebox(m.g,0.36,0.3,0.03,0,0,0,fr,"frame"),fc);
      const rl=eqMesh(new THREE.CylinderGeometry(0.045,0.045,0.36,16).rotateZ(Math.PI/2),pad,"pad",m.g);rl.position.copy(A.clone().addScaledVector(t,0.1).addScaledVector(n,-0.09));
      const b0=fc.clone().addScaledVector(n,0.12),b1=pc.clone().addScaledVector(n,0.06),bm=eqMesh(new THREE.BoxGeometry(0.06,1,0.06),fr,"frame",m.g);setCyl(bm,b0,b1);
      ebox(m.g,0.06,b1.y,0.06,0,b1.y/2,b1.z,fr,"frame");ebox(m.g,0.06,Math.max(0.05,b0.y),0.06,0,Math.max(0.05,b0.y)/2,b0.z,fr,"frame");ebox(m.g,0.5,0.04,Math.abs(b1.z-b0.z)+0.3,0,0.02,(b0.z+b1.z)/2,fr,"frame")}
    if(E.includes("revhyper")){/* 1.20: reverse-hyper machine: the roller behind the ankles swings on an arm from under the end of the pad (placeHeld) */
      const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),H=jp("quadril_d").add(jp("quadril_e")).multiplyScalar(0.5);m.rhP=new THREE.Vector3(0,H.y-0.2,H.z-0.05);
      m.rhR=eqMesh(new THREE.CylinderGeometry(0.05,0.05,0.4,16).rotateZ(Math.PI/2),pad,"pad",m.g);m.rhA=eqMesh(new THREE.BoxGeometry(0.05,1,0.05),fr,"frame",m.g)}
    if(E.includes("banco_cabeca")){/* 1.20: a bench end behind the head for the hands to hold (dragon flag) */const fr=eqMat(0x33373d,.45,.45),pad=eqMat(0x1e2125,0,.6),a=m.hand[0].clone().add(m.hand[1]).multiplyScalar(0.5),h=a.y-0.02;
      ebox(m.g,0.3,0.06,0.5,0,h-0.03,a.z-0.25,pad,"pad");ebox(m.g,0.26,h-0.06,0.05,0,(h-0.06)/2,a.z-0.05,fr,"frame");ebox(m.g,0.26,h-0.06,0.05,0,(h-0.06)/2,a.z-0.45,fr,"frame")}
    if(E.includes("tmaq")){/* 1.20: triceps machine — a lever on each side turning about the elbow, out to the handle (placeHeld) */const fr=eqMat(0x33373d,.45,.45);m.tq=[0,1].map(()=>eqMesh(new THREE.BoxGeometry(0.035,1,0.035),fr,"frame",m.g));m.tqE=[jp("cotovelo_d"),jp("cotovelo_e")]}
    if(E.includes("parede_hs")){const fr=eqMat(0xd8d4cc,0,.9),mat=eqMat(0x3d6f9e,0,.6);ebox(m.g,1.6,2.6,0.08,0,1.3,m.wallZ-0.04,fr,"frame");ebox(m.g,0.6,0.04,0.4,0,0.02,0.02,mat,"pad")}/* 1.20: the wall behind the heels and a mat under the head */
    if(E.includes("deficit_hs")){const bl=eqMat(0x24272b,.3,.55),h=(d.maoY||0.186)-0.046;for(const s of [0,1])ebox(m.g,0.22,h,0.22,m.hand[s].x,h/2,m.hand[s].z,bl,"pad")}
    if(E.includes("banco_pes")){const sub=new THREE.Group();flatBench(sub,0.445,-0.55,0.55);sub.rotation.y=Math.PI/2;sub.position.set(0,0,m.toeZ-0.04);m.g.add(sub)}
    if(E.includes("banco_maos")){const sub=new THREE.Group();flatBench(sub,0.445,-0.55,0.55);sub.rotation.y=Math.PI/2;sub.position.set(0,0,m.hand[0].z+0.06);m.g.add(sub)}
    if(E.includes("bola_maos")){const R=d.bolaMaos||0.27,ball=eqMesh(new THREE.SphereGeometry(R,36,22),eqMat(0x3d6f9e,0,.55),"pad",m.g);ball.position.set(0,R,(m.hand[0].z+m.hand[1].z)/2)}
    if(E.includes("banco_bc")){const sub=new THREE.Group();flatBench(sub,0.445,-0.58,0.58);sub.rotation.y=Math.PI/2;sub.position.set(0,0,m.hand[0].z-0.14);m.g.add(sub)}
    if(E.includes("elastico_joelhos"))m.kband=eqMesh(new THREE.CylinderGeometry(0.014,0.014,1,8),eqMat(0x3b7a57,0,.6),"pad",m.g);/* 1.21: a band just above the knees (placeHeld) */
    if(E.includes("banco_burrinho")){const w=(jp("punho_d").y+jp("punho_e").y)/2-0.025,wz=(jp("punho_d").z+jp("punho_e").z)/2+0.12,sub=new THREE.Group();flatBench(sub,Math.max(0.42,w),-0.5,0.5);sub.rotation.y=Math.PI/2;sub.position.set(0,0,wz);m.g.add(sub)}
    if(E.includes("rolo_tornozelo")){const a=jp("tornozelo_d").add(jp("tornozelo_e")).multiplyScalar(0.5),pad=eqMat(0x1e2125,0,.6);const r=eqMesh(new THREE.CylinderGeometry(0.05,0.05,0.42,20).rotateZ(Math.PI/2),pad,"pad",m.g);r.position.set(0,a.y+0.09,a.z)}
    if(E.includes("banco_lado")){const a=jp("tornozelo_d"),top=a.y-0.05,fr=eqMat(0x33373d,.45,.45),pad=eqMat(0x1e2125,0,.6);ebox(m.g,0.45,0.06,0.32,a.x,top-0.03,a.z,pad,"pad");for(const s2 of [-1,1])ebox(m.g,0.05,top-0.06,0.25,a.x+s2*0.17,(top-0.06)/2,a.z,fr,"frame")}
    if(E.includes("polia_chao")){const k=m.knot||jp("tornozelo_"+(d.perna||"d")),pd=d.pd||0.6;m.pulley=new THREE.Vector3(0,0.12,k.z+pd);cableTower(m.g,m.pulley,m.pulley.z+Math.sign(pd)*0.3,false)}
    if(E.includes("polia_lado")){const k=m.knot||hook(d.um||"d").c,sg=d.lado||1;m.pulley=new THREE.Vector3(sg*0.9,d.ph||k.y,k.z+(d.pz||0));const sub=new THREE.Group();cableTower(sub,new THREE.Vector3(0,m.pulley.y,0),-0.3,false);sub.rotation.y=sg<0?-Math.PI/2:Math.PI/2;sub.position.set(m.pulley.x,0,m.pulley.z);m.g.add(sub)}
    if(E.includes("polia_dupla")){/* two towers beside, a little behind: the high pulleys at shoulder width + 0.7 m, 2.05 m up */
      const px=d.px!=null?d.px:0.95,py=d.py!=null?d.py:2.05,pz=d.pz!=null?d.pz:-0.25;m.pulleys=[new THREE.Vector3(-px,py,pz),new THREE.Vector3(px,py,pz)];m.cabs=d.um?[cableMesh(m.g)]:[cableMesh(m.g),cableMesh(m.g)];
      for(const pl of m.pulleys){const sub=new THREE.Group();cableTower(sub,new THREE.Vector3(0,pl.y,0),-0.3,false);sub.rotation.y=pl.x<0?-Math.PI/2:Math.PI/2;sub.position.set(pl.x,0,pl.z);m.g.add(sub)}
      placeHeld(m)}
    if(E.includes("paralelas"))parBars(m.g,m.H,m.gx);
    if(E.includes("paraletes")){/* 1.40: parallettes — a short bar on two little feet under each hand */
      const fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3);for(const s of [-1,1]){const b=eqMesh(new THREE.CylinderGeometry(0.018,0.018,0.34,20).rotateX(Math.PI/2),st,"bar",m.g);b.position.set(s*m.gx,m.H,0);
        for(const z of [-0.15,0.15]){ebox(m.g,0.03,m.H,0.03,s*m.gx,m.H/2,z,fr,"frame");ebox(m.g,0.12,0.02,0.03,s*m.gx,0.01,z,fr,"frame")}}}
    if(E.includes("capitao")){/* 1.40: captain's chair — a pad under each forearm with a handle at the front, a back pad, posts and a base */
      const fr=eqMat(0x33373d,.45,.45),pad=eqMat(0x1e2125,0,.6),H=m.H,z0=m.capZ-0.06,z1=0.06,bz=farthest(BACKK,new THREE.Vector3(0,0,-1)).p.z-0.035;
      for(const s of [-1,1]){const x=s*(m.gx+0.01);ebox(m.g,0.1,0.06,z1-z0,x,H-0.035,(z0+z1)/2,pad,"pad");
        const hd=eqMesh(new THREE.CylinderGeometry(0.016,0.016,0.12,12),fr,"bar",m.g);hd.position.set(x,H+0.02,0.0);
        ebox(m.g,0.05,H-0.07,0.05,s*(m.gx+0.07),(H-0.07)/2,z1-0.03,fr,"frame");ebox(m.g,0.05,H+0.5,0.05,s*(m.gx+0.07),(H+0.5)/2,bz-0.06,fr,"frame");
        ebox(m.g,0.05,0.04,z1-bz+0.06,s*(m.gx+0.07),H-0.06,(z1+bz-0.06)/2,fr,"frame");ebox(m.g,0.06,0.04,z1-bz+0.4,s*(m.gx+0.07),0.02,(z1+bz)/2,fr,"frame")}
      ebox(m.g,0.42,0.6,0.07,0,H+0.13,bz-0.035,pad,"pad");ebox(m.g,2*(m.gx+0.07),0.05,0.05,0,H+0.47,bz-0.06,fr,"frame")}
    if(E.includes("scott")){/* the pad under the back of the upper arms, sloped like them; a post and a foot */
      const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),S=jp("ombro_d").add(jp("ombro_e")).multiplyScalar(0.5),E2=jp("cotovelo_d").add(jp("cotovelo_e")).multiplyScalar(0.5),ax=E2.clone().sub(S).normalize(),nrm=ax.clone().cross(X).normalize();
      if(nrm.y>0)nrm.negate();const c=S.clone().lerp(E2,0.62).addScaledVector(nrm,0.075);c.x=0;const bx=ebox(m.g,0.5,0.06,0.3,0,0,0,pad,"pad");bx.position.copy(c);bx.quaternion.setFromUnitVectors(Z,ax);
      const lo=c.clone().addScaledVector(ax,0.16);ebox(m.g,0.06,lo.y,0.06,0,lo.y/2,lo.z+0.05,fr,"frame");ebox(m.g,0.4,0.04,0.5,0,0.02,lo.z+0.05,fr,"frame");
      const gl=farthest(GLUTK,new THREE.Vector3(0,-1,0)).p;ebox(m.g,0.34,0.07,0.32,0,gl.y-0.035,gl.z+0.04,pad,"pad");ebox(m.g,0.06,gl.y-0.07,0.06,0,(gl.y-0.07)/2,gl.z+0.04,fr,"frame");
      ebox(m.g,0.06,0.06,Math.abs(lo.z-gl.z)+0.1,0,0.03,(lo.z+gl.z)/2+0.05,fr,"frame")}
    /* 1.07: a low pulley behind (overhead extension, back to the machine) */
    if(E.includes("polia_tras")){const k=m.knot||hook("d").c,py=d.py!=null?d.py:0.95,pz=d.pz==="head"?(m.headZ!=null?m.headZ-0.35:k.z-0.95):d.pz!=null?k.z+d.pz:k.z-0.85;m.pulley=new THREE.Vector3(0,py,pz);cableTower(m.g,m.pulley,m.pulley.z-0.3,false)}
    /* 1.07: a flat bench under the glutes, running backwards (concentration curl) */
    if(E.includes("assento")){const gl=farthest(GLUTK,new THREE.Vector3(0,-1,0)).p;flatBench(m.g,d.seat||0.445,gl.z-1.0,gl.z+0.07)}
    if(E.includes("polia_alta")){const k=m.knot||hook("d").c;m.pulley=new THREE.Vector3(0,2.05,k.z+0.06+(d.pz||0));/* 1.13: pz = pulley further forward (straight-arm pulldown) */cableTower(m.g,m.pulley,m.pulley.z+0.32,false)}
    if(E.includes("polia_puxada")){const kn=jp("joelho_d"),seatTop=d.seat||0.47,sz=farthest(GLUTK,new THREE.Vector3(0,-1,0)).p.z,pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45);
      if(!m.pulley)m.pulley=new THREE.Vector3(0,2.25,kn.z+0.05);
      ebox(m.g,0.36,0.07,0.36,0,seatTop-0.035,sz+0.06,pad,"pad");ebox(m.g,0.06,seatTop-0.07,0.06,0,(seatTop-0.07)/2,sz+0.06,fr,"frame");
      const thigh=boxOf(["quad_reto_femoral","quad_vasto_lateral"]).max.y;for(const s of [-1,1]){const r=eqMesh(new THREE.CylinderGeometry(0.055,0.055,0.2,20).rotateZ(Math.PI/2),pad,"pad",m.g);r.position.set(s*0.13,thigh+0.05,kn.z-0.06)}
      ebox(m.g,0.06,0.06,0.5,0,thigh+0.05,kn.z+0.2,fr,"frame");cableTower(m.g,m.pulley,kn.z+0.45,true)}
    if(E.includes("polia_baixa")){const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45);ebox(m.g,0.34,0.07,0.46,0,0.385,m.seatZ+0.04,pad,"pad");for(const zz of [m.seatZ-0.12,m.seatZ+0.2])ebox(m.g,0.06,0.35,0.06,0,0.175,zz,fr,"frame");
      ebox(m.g,0.05,0.05,Math.max(0.2,m.pulley.z-m.seatZ+0.1),0,0.08,(m.seatZ+m.pulley.z)/2,fr,"frame");
      const pc=m.plate.clone().addScaledVector(m.plateN,0.016),pl=ebox(m.g,0.5,0.34,0.03,0,0,0,fr,"frame");pl.position.copy(pc);pl.quaternion.setFromUnitVectors(Z,m.plateN);ebox(m.g,0.05,pc.y,0.05,0,pc.y/2,pc.z+0.06,fr,"frame");if(!E.includes("polia_dupla"))cableTower(m.g,m.pulley,m.pulley.z+0.28,false)}
    if(E.includes("extensora")||E.includes("flexora")){/* the seat ends just behind the knees, the back pad on the back, a lever with a roller */
      const kn=jp("joelho_d"),pad=eqMat(0x1e2125,0,.6),st=eqMat(0xc9cdd3,.6,.3),fr=eqMat(0x33373d,.45,.45);backSeat(m.g,kn.z-0.07,0.7);
      const roller=eqMesh(new THREE.CylinderGeometry(0.05,0.05,d.umPe?0.2:0.42,24).rotateZ(Math.PI/2),pad,"pad",m.g);
      m.lever={side:E.includes("extensora")?1:-1,roller,arms:(d.umPe?[0]:[0,1]).map(()=>eqMesh(new THREE.BoxGeometry(0.04,1,0.04),fr,"frame",m.g))};
      for(const s of d.umPe?[-1]:[-1,1]){const c=eqMesh(new THREE.CylinderGeometry(0.035,0.035,0.05,20).rotateZ(Math.PI/2),st,"frame",m.g);c.position.set(s*0.27,kn.y,kn.z);ebox(m.g,0.05,kn.y,0.05,s*0.27,kn.y/2,kn.z-0.02,fr,"frame")}
      if(E.includes("flexora")){const top=boxOf(["quad_reto_femoral","quad_vasto_lateral"]).max.y;const tp=eqMesh(new THREE.CylinderGeometry(0.05,0.05,0.42,24).rotateZ(Math.PI/2),pad,"pad",m.g);tp.position.set(0,top+0.05,kn.z-0.12);
        for(const s of [-1,1])ebox(m.g,0.04,0.22,0.04,s*0.24,top+0.0,kn.z-0.12,fr,"frame")}}
    /* 1.39/1.50/1.51: dedicated 3D gym machines for all maq movements (+ generic fallback if Q.kind unset) */
    if(E.includes("maq")){const Q=d.maq||{},fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3),wt=eqMat(0x24272b,.3,.55),pad=eqMat(0x1e2125,0,.6),sh=eqMat(0x2a2d32,.2,.5);
      if(Q.seat!==false)backSeat(m.g,null,Q.back??0.75);
      const pv0=jp("pelve"),pz=pv0.z,zb=pz+(Q.stack??-0.6),zs=Math.sign(zb-pz)||-1;
      if(Q.kind){
        const od=jp("ombro_d"),oe=jp("ombro_e"),cabY=farthest(["cabeca"],Y).p.y,shY=Math.max(od.y,oe.y),h0d=hook("d");
        const H=Q.kind==="puxada"?Math.max(h0d.c.y+0.34,cabY+0.78,2.04):Q.kind==="crucifixo"?Math.max(cabY+0.28,shY+0.56,1.68):Q.kind==="pullover"?Math.max(cabY+0.30,shY+0.58,1.66):Math.max(cabY+0.24,shY+0.54,1.62);
        const seatFrZ=Q.kind==="encolh"?pz+0.34:Q.kind==="scott"?pz+0.05:pz+0.22;
        buildMaqTower(m.g,pz,zb,H,seatFrZ,zs,fr,st,wt,sh,Q.kind==="encolh");
        const topPul=new THREE.Vector3(0,H+0.035,zb);
        const plw=eqMesh(new THREE.CylinderGeometry(0.048,0.048,0.022,24).rotateZ(Math.PI/2),st,"bar",m.g);plw.position.copy(topPul);
        for(const s of [-1,1])ebox(m.g,0.012,0.075,0.08,s*0.02,H+0.03,zb,fr,"frame");
        const stackGrp=new THREE.Group();m.g.add(stackGrp);
        for(let i=4;i<11;i++)ebox(stackGrp,0.3,0.036,0.11,0,0.08+i*0.048,zb,wt,"frame");
        ebox(stackGrp,0.28,0.026,0.115,0,0.08+11*0.048,zb,st,"frame");
        const pin=eqMesh(new THREE.CylinderGeometry(0.008,0.008,0.15,12).rotateX(Math.PI/2),st,"bar",stackGrp);pin.position.set(0.05,0.08+4*0.048,zb+0.05);
        const sides=["d","e"];
        m.maq={kind:Q.kind,fr,st,pad,H,zb,topPul,stackGrp,sides,P:{},arms:{},arm2:{},kn:{},tail:{},epad:{},cab:{},hd:{},cap:{},cap2:{},
          idle:{c:new THREE.Vector3(-h0d.c.x,h0d.c.y,h0d.c.z),ax:new THREE.Vector3(-h0d.ax.x,h0d.ax.y,h0d.ax.z).normalize()}};
        const mkHub=(P,r=0.075,rotZ=true)=>{const hG=new THREE.CylinderGeometry(r,r,0.055,28),pG=new THREE.CylinderGeometry(0.028,0.028,0.095,20);if(rotZ){hG.rotateZ(Math.PI/2);pG.rotateZ(Math.PI/2)}eqMesh(hG,fr,"frame",m.g).position.copy(P);eqMesh(pG,st,"frame",m.g).position.copy(P)};

        if(Q.kind==="supino"){
          const zBeam=(od.z+oe.z)/2-0.14,bxW=Math.abs(od.x-oe.x)+0.44;
          setCyl(ebox(m.g,0.065,1,0.065,0,0,0,fr,"frame"),topPul.clone().setY(H),new THREE.Vector3(0,H,zBeam));
          setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(0,H-0.38,zb),new THREE.Vector3(0,H,zBeam+0.05));
          ebox(m.g,bxW,0.06,0.06,0,H,zBeam,fr,"frame");
          eqMesh(new THREE.CylinderGeometry(0.044,0.044,0.022,22).rotateZ(Math.PI/2),st,"bar",m.g).position.set(0,H+0.04,zBeam);
          for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=m.maq.P[sd]=new THREE.Vector3(o.x+s*0.09,H,zBeam);mkHub(P,0.072);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="crucifixo"){
          const hOh=H-0.10,zTur=(od.z+oe.z)/2-0.02;m.maq.hOh=hOh;
          setCyl(ebox(m.g,0.068,1,0.068,0,0,0,fr,"frame"),new THREE.Vector3(0,H,zb),new THREE.Vector3(0,hOh+0.05,zTur));
          setCyl(ebox(m.g,0.052,1,0.052,0,0,0,fr,"frame"),new THREE.Vector3(0,hOh-0.36,zb),new THREE.Vector3(0,hOh+0.05,zTur-0.10));
          ebox(m.g,0.38,0.055,0.065,0,hOh+0.05,zTur,fr,"frame");
          for(const sd of sides){const s=sd==="d"?-1:1,P=m.maq.P[sd]=new THREE.Vector3(s*0.125,hOh,zTur);mkHub(P,0.11,false);initMaqSide(m.maq,sd,m.g,fr,st,pad,{hLen:0.14,ad:0.042,arm2Mat:st})}
        } else if(Q.kind==="desenv"){
          const P_d=new THREE.Vector3(od.x-0.19,od.y-0.02,od.z-0.38),P_e=new THREE.Vector3(oe.x+0.19,oe.y-0.02,oe.z-0.38);
          setCyl(ebox(m.g,0.055,1,0.055,0,0,0,fr,"frame"),P_d,P_e);
          setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(0,0.04,zb+0.10),new THREE.Vector3(0,P_d.y,P_d.z));
          eqMesh(new THREE.CylinderGeometry(0.04,0.04,0.02,20).rotateZ(Math.PI/2),st,"bar",m.g).position.set(0,P_d.y+0.04,zb);
          for(const sd of sides){const s=sd==="d"?-1:1,P=m.maq.P[sd]=sd==="d"?P_d:P_e;setCyl(ebox(m.g,0.055,1,0.055,0,0,0,fr,"frame"),new THREE.Vector3(s*0.24,0.03,zb+0.10),P);mkHub(P);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="elevlat"){
          const P_d=new THREE.Vector3(od.x-0.16,od.y+0.02,od.z-0.22),P_e=new THREE.Vector3(oe.x+0.16,oe.y+0.02,oe.z-0.22);
          setCyl(ebox(m.g,0.055,1,0.055,0,0,0,fr,"frame"),P_d,P_e);
          setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(0,0.04,zb+0.14),new THREE.Vector3(0,P_d.y,P_d.z));
          for(const sd of sides){const s=sd==="d"?-1:1,P=m.maq.P[sd]=sd==="d"?P_d:P_e;setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(s*0.20,0.04,zb+0.12),P);mkHub(P,0.08);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true,epad:true})}
        } else if(Q.kind==="crunch"){
          const P_d=new THREE.Vector3(od.x-0.18,pv0.y+0.08,pz+0.02),P_e=new THREE.Vector3(oe.x+0.18,pv0.y+0.08,pz+0.02);
          for(const sd of sides){const s=sd==="d"?-1:1,P=m.maq.P[sd]=sd==="d"?P_d:P_e;setCyl(ebox(m.g,0.052,1,0.052,0,0,0,fr,"frame"),new THREE.Vector3(s*0.24,0.03,zb+0.14),P);mkHub(P,0.08);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="puxada"){
          const zBeam=(od.z+oe.z)/2+0.20,bxW=Math.abs(od.x-oe.x)+0.66;
          setCyl(ebox(m.g,0.068,1,0.068,0,0,0,fr,"frame"),new THREE.Vector3(0,H,zb),new THREE.Vector3(0,H,zBeam));
          setCyl(ebox(m.g,0.052,1,0.052,0,0,0,fr,"frame"),new THREE.Vector3(0,H-0.42,zb),new THREE.Vector3(0,H,zBeam-0.10));
          ebox(m.g,bxW,0.06,0.06,0,H,zBeam,fr,"frame");
          const knZ=(jp("joelho_d").z+jp("joelho_e").z)/2,thY=boxOf(["quad_reto_femoral","quad_vasto_lateral"]).max.y;
          ebox(m.g,0.05,thY+0.06,0.05,0,(thY+0.06)/2,knZ+0.12,fr,"frame");ebox(m.g,0.05,0.05,0.34,0,thY+0.05,knZ-0.02,fr,"frame");
          for(const s of [-1,1]){eqMesh(new THREE.CylinderGeometry(0.05,0.05,0.18,20).rotateZ(Math.PI/2),pad,"pad",m.g).position.set(s*0.13,thY+0.05,knZ-0.08)}
          for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=m.maq.P[sd]=new THREE.Vector3(o.x+s*0.18,H,zBeam);mkHub(P,0.075);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="rembaixa"){
          const tf2=trunkFrame(),chZ=farthest(["peito_medial","peito_inferior","mama"],Z).p.z,chP=skinAt(["peito_medial","peito_superior","mama"],jp("T5"),tf2.up,tf2.front,0.16,0.16);
          const cp=ebox(m.g,0.24,0.22,0.06,0,0,0,pad,"pad");cp.quaternion.setFromUnitVectors(Y,tf2.up);cp.position.set(0,chP.y-0.04,chZ+0.038);
          setCyl(ebox(m.g,0.055,1,0.055,0,0,0,fr,"frame"),new THREE.Vector3(0,0.03,chZ+0.26),new THREE.Vector3(0,chP.y-0.04,chZ+0.065));
          const anD=jp("tornozelo_d"),anE=jp("tornozelo_e"),anZ=(anD.z+anE.z)/2,anY=(anD.y+anE.y)/2;
          setCyl(ebox(m.g,0.045,1,0.045,0,0,0,fr,"frame"),new THREE.Vector3(0,0.03,anZ+0.18),new THREE.Vector3(0,anY,anZ+0.05));
          ebox(m.g,Math.abs(anD.x-anE.x)+0.16,0.04,0.04,0,anY-0.01,anZ+0.05,fr,"frame");
          for(const s of [-1,1]){const fp=ebox(m.g,0.13,0.20,0.025,s*0.14,anY+0.01,anZ+0.06,pad,"pad");fp.rotation.x=-0.55}
          const py=Math.max(0.45,od.y-0.38),pzR=zb-0.20;
          for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=m.maq.P[sd]=new THREE.Vector3(o.x+s*0.16,py,pzR);setCyl(ebox(m.g,0.055,1,0.055,0,0,0,fr,"frame"),new THREE.Vector3(s*0.22,0.03,zb-0.08),P);mkHub(P,0.075);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="mergulho"){
          const py=Math.max(0.40,pv0.y-0.02),pzM=pz-0.32;
          setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(od.x-0.19,py,pzM),new THREE.Vector3(oe.x+0.19,py,pzM));
          for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=m.maq.P[sd]=new THREE.Vector3(o.x+s*0.19,py,pzM);setCyl(ebox(m.g,0.052,1,0.052,0,0,0,fr,"frame"),new THREE.Vector3(s*0.24,0.03,zb+0.12),P);mkHub(P,0.075);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="scott"){
          const el=(jp("cotovelo_d").add(jp("cotovelo_e"))).multiplyScalar(0.5),py=Math.max(0.32,el.y-0.20),pzS=el.z+0.20;
          const P_d=new THREE.Vector3(jp("cotovelo_d").x-0.13,py,pzS),P_e=new THREE.Vector3(jp("cotovelo_e").x+0.13,py,pzS);
          setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),P_d,P_e);
          for(const sd of sides){const s=sd==="d"?-1:1,P=m.maq.P[sd]=sd==="d"?P_d:P_e;setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(s*0.22,0.03,zb-0.14),P);mkHub(P,0.075);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="encolh"){
          const hp=(jp("quadril_d").y+jp("quadril_e").y)/2-0.04,pzE=pz-0.36;
          setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(od.x-0.16,hp,pzE),new THREE.Vector3(oe.x+0.16,hp,pzE));
          for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=m.maq.P[sd]=new THREE.Vector3(o.x+s*0.16,hp,pzE);setCyl(ebox(m.g,0.055,1,0.055,0,0,0,fr,"frame"),new THREE.Vector3(s*0.22,0.03,zb),P);mkHub(P,0.075);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true})}
        } else if(Q.kind==="pullover"){
          const zCam=(od.z+oe.z)/2-0.04,xSpan=Math.abs(od.x-oe.x)/2+0.20,topArchY=H;
          ebox(m.g,xSpan*2+0.06,0.055,0.06,0,topArchY,zCam,fr,"frame");
          setCyl(ebox(m.g,0.06,1,0.06,0,0,0,fr,"frame"),new THREE.Vector3(0,H,zb),new THREE.Vector3(0,topArchY,zCam));
          for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=m.maq.P[sd]=new THREE.Vector3(s*xSpan,o.y+0.02,zCam);
            ebox(m.g,0.055,topArchY,0.055,P.x,topArchY/2,zCam,fr,"frame");setCyl(ebox(m.g,0.05,1,0.05,0,0,0,fr,"frame"),new THREE.Vector3(s*0.28,0.02,zb),new THREE.Vector3(P.x,0.02,zCam));
            mkHub(P,0.11);initMaqSide(m.maq,sd,m.g,fr,st,pad,{tail:true,epad:true})}
          m.maq.bridge=eqMesh(new THREE.CylinderGeometry(0.014,0.014,1,16),st,"bar",m.g);
        }
      } else {
        const H=Q.H??1.55;
        /* base plate from the stack to under the seat, two uprights with a top bar, guide rods, the plates and a cover in front */
        const z0=Math.min(zb,pz+0.25*zs*-1),z1=Math.max(zb,pz+0.25*zs*-1);ebox(m.g,0.72,0.035,Math.abs(z1-z0)+0.4,0,0.018,(z0+z1)/2,fr,"frame");
        for(const s of [-1,1]){ebox(m.g,0.07,H,0.07,s*0.21,H/2,zb,fr,"frame");ebox(m.g,0.014,H-0.12,0.014,s*0.09,H/2,zb,st,"frame")}
        ebox(m.g,0.5,0.07,0.12,0,H,zb,fr,"frame");for(let i=0;i<10;i++)ebox(m.g,0.3,0.045,0.11,0,0.08+i*0.05,zb,wt,"frame");ebox(m.g,0.3,0.03,0.12,0,0.62,zb,st,"frame");ebox(m.g,0.012,0.8,0.012,0,0.48,zb,st,"frame");
        ebox(m.g,0.36,H*0.62,0.012,0,H*0.31+0.04,zb-zs*0.075,sh,"frame");ebox(m.g,0.36,0.1,0.012,0,H-0.12,zb-zs*0.075,sh,"frame");
        const top=new THREE.Vector3(0,H-0.04,zb);
        const pv=Q.pv||[0.1,0.45,-0.15],sides=d.um?[d.um]:["d","e"];m.maq={sides,P:{},arms:{},hd:{},cap:{}};
        for(const sd of sides){const o=jp("ombro_"+sd),s=Math.sign(o.x)||1,P=new THREE.Vector3(o.x+s*pv[0],o.y+pv[1],o.z-pv[2]);m.maq.P[sd]=P;
          const c=eqMesh(new THREE.CylinderGeometry(0.075,0.075,0.05,28).rotateZ(Math.PI/2),fr,"frame",m.g);c.position.copy(P);const c2=eqMesh(new THREE.CylinderGeometry(0.03,0.03,0.09,20).rotateZ(Math.PI/2),st,"frame",m.g);c2.position.copy(P);
          setCyl(eqMesh(new THREE.CylinderGeometry(0.04,0.045,1,20),fr,"frame",m.g),new THREE.Vector3(P.x,0,P.z),P);
          setCyl(eqMesh(new THREE.CylinderGeometry(0.004,0.004,1,6),st,"frame",m.g),top,P);
          m.maq.arms[sd]=eqMesh(new THREE.CylinderGeometry(0.03,0.03,1,20),fr,"frame",m.g);
          m.maq.hd[sd]=eqMesh(new THREE.CylinderGeometry(0.021,0.021,0.13,18),pad,"pad",m.g);m.maq.cap[sd]=eqMesh(new THREE.CylinderGeometry(0.024,0.024,0.02,18),st,"frame",m.g)}
      }}
    if(E.includes("legpress")){const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3);backSeat(m.g,null,0.8);
      /* sled: a plate under the soles, square to the rails; two rails from the floor up past the start */
      const c=(m.fa.length===1?m.fa[0].clone():m.fa[0].clone().add(m.fa[1]).multiplyScalar(0.5)),n=m.rail,upS=new THREE.Vector3(0,n.z,-n.y),sole=c.clone().addScaledVector(n,0.085).addScaledVector(upS,-(d.peS||0));sole.x=0;m.sled=new THREE.Group();m.g.add(m.sled);
      const pl=ebox(m.sled,0.7,0.5,0.04,0,0,0,fr,"frame");pl.quaternion.setFromUnitVectors(Z,n);pl.position.copy(n.clone().multiplyScalar(0.02));
      for(const s of [-1,1]){const h=ebox(m.sled,0.06,0.06,0.3,s*0.33,0,0,st,"frame");h.quaternion.setFromUnitVectors(Z,n);h.position.copy(n.clone().multiplyScalar(0.17)).add(new THREE.Vector3(s*0.33,0,0))}
      m.sled0=sole.clone();m.sled.position.copy(sole);
      for(const s of [-1,1]){const a=sole.clone().addScaledVector(n,0.25).add(new THREE.Vector3(s*0.4,-0.05,0)),b=sole.clone().addScaledVector(n,-m.travel-0.35);b.x=s*0.4;b.y=Math.max(0.05,b.y-0.05);const r=eqMesh(new THREE.BoxGeometry(0.06,1,0.06),fr,"frame",m.g);setCyl(r,b,a);
        ebox(m.g,0.06,Math.max(0.05,a.y),0.06,s*0.4,Math.max(0.05,a.y)/2,a.z,fr,"frame")}}
    if(m.pulley&&!m.cabs){m.cab=cableMesh(m.g);placeHeld(m)}
    /* 1.42: d.fp = pads that ride a body part ({j:[joints], off:[x,y,z], s:[w,h,d], cyl, belt, arm:[x of each lever], pv:[_,dy,dz] = lever
       pivot from the pad at u=0, post:true = a post from the floor to the pivot}); d.trx = straps from a fixed anchor ({y, dz, to:"maos"|"pes",
       ring:true = gym rings, one:true = both straps from one anchor (TRX)}) */
    if(d.fp){const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3);m.fp=d.fp.map(f=>{
      const mesh=f.belt?eqMesh(new THREE.TorusGeometry(f.s[0],f.s[1],10,32).rotateX(Math.PI/2).scale(1,1,0.72),pad,"pad",m.g):f.cyl?eqMesh(new THREE.CylinderGeometry(f.s[1]/2,f.s[1]/2,f.s[0],24).rotateZ(Math.PI/2),pad,"pad",m.g):ebox(m.g,f.s[0],f.s[1],f.s[2],0,0,0,pad,"pad");
      const o={f,mesh,arms:[]},c=fpC(f),b=f.pj?fpC({j:f.j.map(j=>f.pj+j.slice(-2)),cx:true}):c;if(f.pv)for(const x of f.arm||[0]){const P=new THREE.Vector3(c.x+x,f.abs?f.pv[1]:b.y+f.pv[1],b.z+f.pv[2]);
        if(f.chain){const pl=eqMesh(plateGeo(),eqMat(0x24272b,.3,.55),"plate",m.g);pl.rotation.z=Math.PI/2;pl.scale.setScalar(0.7);pl.position.copy(P)}else{const cap=eqMesh(new THREE.CylinderGeometry(0.045,0.045,0.06,20).rotateZ(Math.PI/2),fr,"frame",m.g);cap.position.copy(P)}
        if(f.post)setCyl(eqMesh(new THREE.CylinderGeometry(0.035,0.04,1,16),fr,"frame",m.g),new THREE.Vector3(P.x,0,P.z),P);
        o.arms.push({P,mesh:eqMesh(new THREE.CylinderGeometry(f.chain?0.008:0.025,f.chain?0.008:0.025,1,12),f.chain?st:fr,"frame",m.g)})}return o})}
    if(d.trx){const T=d.trx,sm=eqMat(0x1e2125,0,.7),rm=eqMat(0x8a6a48,0,.6),S=T.to==="pes"?(d.umPe?[d.umPe]:["d","e"]):(d.um?[d.um]:["d","e"]);
      const tgt=sd=>T.to==="pes"?()=>jp("tornozelo_"+sd).add(new THREE.Vector3(0,0.02,0)):()=>hook(sd).c;
      const c0=S.map(sd=>tgt(sd)()),cz=c0.reduce((a,v)=>a+v.z,0)/c0.length;
      m.trx=S.map((sd,i)=>{const A=new THREE.Vector3(T.one?0:c0[i].x,T.y,cz+(T.dz||0)),mesh=eqMesh(new THREE.CylinderGeometry(T.ring?0.012:0.016,T.ring?0.012:0.016,1,8),sm,"pad",m.g);
        const ring=T.ring?eqMesh(new THREE.TorusGeometry(0.09,0.014,10,28),rm,"bar",m.g):T.to==="pes"?eqMesh(new THREE.CylinderGeometry(0.05,0.05,0.09,16),sm,"pad",m.g):null;return {A,mesh,ring,to:tgt(sd)}});
      if(T.top){const a=m.trx[0].A;ebox(m.g,T.one?0.3:Math.abs(m.trx[0].A.x-(m.trx[1]||m.trx[0]).A.x)+0.3,0.06,0.06,0,a.y+0.03,a.z,FR(),"frame")}}
    if(m.lever||m.maq||m.sled||m.lm||m.band||m.roller||m.rhR||m.wrC||m.kband||m.jr||m.fp||m.trx)placeHeld(m);
    if(E.includes("banco_x")){const sub=new THREE.Group();flatBench(sub,m.E.y-0.004,-0.62,0.62);sub.rotation.y=Math.PI/2;sub.position.set(0,0,m.E.z-0.13);m.g.add(sub)}
    if(E.includes("hack")){/* 1.00: the sled (back pad on the back, a pad on each shoulder, handles at the hands) rides two rails
        behind it; the platform under the soles, tilted, on a frame */
      const pad=eqMat(0x1e2125,0,.6),fr=eqMat(0x33373d,.45,.45),st=eqMat(0xc9cdd3,.6,.3),tf=trunkFrame(),bkN=tf.front.clone().negate();
      const car=m.car=new THREE.Group();m.g.add(car);const bk=farthest(BACKK,bkN).p,mid=jp("T6");
      const bp=ebox(car,0.34,0.06,0.78,0,0,0,pad,"pad");bp.quaternion.setFromUnitVectors(Z,tf.up);bp.position.copy(mid).addScaledVector(bkN,bkN.dot(bk.clone().sub(mid))+0.03).addScaledVector(tf.up,-0.08);bp.position.x=0;
      for(const s of [-1,1]){const sd=s<0?"d":"e",c=jp("ombro_"+sd);c.x-=s*0.03;const top=skinAt(["trapezio_superior","ombro_lateral","ombro_frontal","ombro_posterior"],c,tf.front,tf.up,0.05,0.05);
        const sp=ebox(car,0.1,0.07,0.24,0,0,0,pad,"pad");sp.quaternion.setFromUnitVectors(Z,tf.front);sp.position.copy(top).addScaledVector(tf.up,0.035);
        const h=hook(sd),hg=eqMesh(new THREE.CylinderGeometry(0.016,0.016,0.13,18),st,"bar",car);hg.position.copy(h.c);hg.quaternion.setFromUnitVectors(Y,h.ax);
        setCyl(ebox(car,0.03,1,0.03,0,0,0,fr,"frame"),h.c.clone().addScaledVector(h.ax,s*h.ax.x>0?0.065:-0.065),new THREE.Vector3(s*0.2,sp.position.y,sp.position.z).addScaledVector(tf.front,-0.08))}
      const up=m.railDn.clone().negate(),rb=bp.position.clone().addScaledVector(bkN,0.09);
      for(const s of [-1,1]){const a=rb.clone().addScaledVector(up,0.75),b=rb.clone().addScaledVector(up,-m.trav-0.9);if(b.y<0.03)b.addScaledVector(up,(0.03-b.y)/up.y);a.x=b.x=s*0.2;setCyl(ebox(m.g,0.06,1,0.06,0,0,0,fr,"frame"),b,a);
        ebox(m.g,0.06,Math.max(0.05,a.y),0.06,s*0.2,Math.max(0.05,a.y)/2,a.z,fr,"frame")}
      const n=new THREE.Vector3(0,1,0).applyQuaternion(m.footQ),upPl=new THREE.Vector3(0,0,1).applyQuaternion(m.footQ),fc=m.fa[0].clone().add(m.fa[1]).multiplyScalar(0.5),sole=farthest(["pele"],n.clone().negate());
      const pc=fc.clone().addScaledVector(n,n.dot(sole.p.clone().sub(fc))-0.016).addScaledVector(upPl,-(d.peU||0));pc.x=0;const pl=ebox(m.g,0.62,0.03,0.56,0,0,0,fr,"frame");pl.position.copy(pc);pl.quaternion.copy(m.footQ);m.plate=pc.clone().addScaledVector(n,0.015);m.plateN=n;
      ebox(m.g,0.6,Math.max(0.04,pc.y-0.02),0.08,0,Math.max(0.04,pc.y-0.02)/2,pc.z+0.12,fr,"frame");ebox(m.g,0.6,0.04,Math.abs(pc.z-rb.z)+0.4,0,0.02,(pc.z+rb.z)/2,fr,"frame");placeHeld(m)}
    if(E.includes("banco_serrote")){const sub=new THREE.Group(),b=m.bench;flatBench(sub,b.y,b.z0,b.z1);sub.position.x=b.x;m.g.add(sub)}
    if(E.includes("banco_tras")){const sub=new THREE.Group();flatBench(sub,0.45,-0.55,0.55);sub.rotation.y=Math.PI/2;sub.position.set(0,0,m.benchZ-0.04);m.g.add(sub)}
    if(E.includes("banco_lado_corpo")){const b=boxOf(["peito_medial","abdomen_supra","gluteo_maximo","coxa_quad"]),sub=new THREE.Group();flatBench(sub,0.445,-0.65,0.65);sub.rotation.y=Math.PI/2;sub.position.set((b.min.x+b.max.x)/2,0,(b.min.z+b.max.z)/2);m.g.add(sub)}
    if(E.includes("poste")){const k=hook("e").c;eqMesh(new THREE.CylinderGeometry(0.022,0.022,2.0,16),ST(),"frame",m.g).position.set(k.x,1.0,k.z);ebox(m.g,0.34,0.04,0.34,k.x,0.02,k.z,FR(),"frame")}
    if(m.d.bar==="quadril"&&m.bar){const pad=eqMesh(new THREE.CylinderGeometry(0.042,0.042,0.4,28).rotateZ(Math.PI/2),eqMat(0x2a2d32,0,.85),"pad",m.bar)}
    if(E.includes("banco_inc"))backSeat(m.g,null,0.78);
    addShadow(m);scene.add(m.g);
    /* 1.02: errCam = the camera for the mistake when it shows better from elsewhere; a 5th value lifts the camera (m) */
    const [deg,ty,dk,tz,up]=(m.err&&d.errCam)||d.cam,a=THREE.MathUtils.degToRad(deg);m.tgt=new THREE.Vector3(0,ty,tz);m.dk=dk;
    controls.target.copy(m.tgt);const dd=fitD()*dk;camera.position.set(Math.sin(a)*dd,ty+0.08+(up||0),tz+Math.cos(a)*dd);controls.maxDistance=fitD()*1.6;controls.minDistance=fitD()*0.45;
    need=true;return true}
  /* 0.83: the target muscles glow a little stronger while they work hardest (the step that moves toward `con`, the
     concentric end), softer while lowering and at rest */
  function effort(m){const T=m.d.t,[i,f]=stepAt(m.t,T),u0=T[(i+T.length-1)%T.length][1],u1=T[i][1],C=[].concat(m.d.con);
    if(u0===u1)return C.includes(u1)?0.55:0.15;return C.includes(u1)?0.55+0.45*Math.sin(Math.PI*Math.min(1,f*1.15)):0.3}
  function glowStep(){const m=MOT;if(!m)return;const e=effort(m);m.glow=(m.glow==null?e:m.glow+(e-m.glow)*0.12);
    for(const [k0,o] of Object.entries(parts)){const s=state[BASEK(k0)];if(!s||!s.on||!o.material||!o.material.emissive)continue;o.material.emissiveIntensity=0.1+0.42*m.glow}need=true}
  /* 0.83: turn the camera around the movement to an angle (0 = in front, 90 = from the side, 180 = behind) */
  function orbit(deg){const m=MOT,t=m?m.tgt:controls.target,o=camera.position.clone().sub(t),r=Math.hypot(o.x,o.z),y=o.y,a0=Math.atan2(o.x,o.z),a1=THREE.MathUtils.degToRad(deg);
    let da=a1-a0;da=Math.atan2(Math.sin(da),Math.cos(da));if(reduce()){camera.position.set(t.x+Math.sin(a1)*r,t.y+y,t.z+Math.cos(a1)*r);need=true;return}
    const t0=performance.now();(function step(){if(!alive)return;const k=Math.min(1,(performance.now()-t0)/500),e=1-Math.pow(1-k,3),a=a0+da*e;camera.position.set(t.x+Math.sin(a)*r,t.y+y,t.z+Math.cos(a)*r);need=true;if(k<1)requestAnimationFrame(step)})()}
  /* 0.83: a soft shadow on the floor under the scene (not in the outline pass) */
  let SHT=null;function shadowTex(){if(SHT)return SHT;const c=document.createElement("canvas");c.width=c.height=128;const g=c.getContext("2d"),gr=g.createRadialGradient(64,64,4,64,64,64);
    gr.addColorStop(0,"rgba(0,0,0,0.34)");gr.addColorStop(0.55,"rgba(0,0,0,0.16)");gr.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=gr;g.fillRect(0,0,128,128);SHT=new THREE.CanvasTexture(c);return SHT}
  function addShadow(m){const b=new THREE.Box3();for(const id of ["pelve","tornozelo_d","tornozelo_e","cabeca","punho_d","punho_e"])b.expandByPoint(jp(id));m.g.updateMatrixWorld(true);
    m.g.traverse(o=>{if(o.isMesh&&o.geometry){o.geometry.computeBoundingBox&&o.geometry.computeBoundingBox();const bb=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);if(bb.max.y<1.2){b.expandByPoint(new THREE.Vector3(bb.min.x,0,bb.min.z));b.expandByPoint(new THREE.Vector3(bb.max.x,0,bb.max.z))}}});
    const w=Math.max(0.9,b.max.x-b.min.x+0.5),l=Math.max(0.9,b.max.z-b.min.z+0.5);
    const sh=new THREE.Mesh(new THREE.PlaneGeometry(w,l),new THREE.MeshBasicMaterial({map:shadowTex(),transparent:true,depthWrite:false}));sh.rotation.x=-Math.PI/2;sh.position.set((b.min.x+b.max.x)/2,0.002,(b.min.z+b.max.z)/2);sh.renderOrder=-1;sh.name="sombra";m.g.add(sh);m.shadow=sh}
  function motionStop(keepCam){if(!MOT)return;clearEq();MOT=null;if(rig)rigPose({});if(!keepCam&&ready){lims();view(curV,false)}need=true}

  let stillT=0,hiPR=false;
  renderer.setAnimationLoop(()=>{if(!box.offsetParent)return;   /* hidden (2D or another tab): no drawing */
    controls.enabled=!api.covered();
    if(MOT&&MOT.play){const now=performance.now(),dt=Math.min(0.1,(now-MOT.last)/1000);MOT.last=now;MOT.t+=dt*MOT.speed;frame(phaseAt(MOT.t,MOT.d.t));glowStep()}else if(MOT)MOT.last=performance.now();
    if(controls.update())need=true;
    /* the point it turns around stays near the middle of the body (owner 0.19: "mais centralizado") */
    const t=controls.target,c=MOT?t.clone().clamp(MOT.tgt.clone().subScalar(0.5),MOT.tgt.clone().addScalar(0.5)):t.clone().clamp(BB.min,BB.max);if(!MOT){c.x=Math.max(-BW*0.2,Math.min(BW*0.2,c.x));c.z=Math.max(-0.08,Math.min(0.08,c.z))}if(!c.equals(t)){camera.position.add(c.clone().sub(t));t.copy(c);need=true}
    /* T66: sharper when still — 3× screens (iPhone) draw at 3× once nothing has moved for 250 ms; any movement goes back to 2× (smooth) */
    if(need){stillT=performance.now();if(hiPR){hiPR=false;renderer.setPixelRatio(Math.min(devicePixelRatio,2))}keepOut();need=false;draw()}
    else if(!hiPR&&devicePixelRatio>2&&!(MOT&&MOT.play)&&performance.now()-stillT>250&&renderer.getPixelRatio()===Math.min(devicePixelRatio,2)){hiPR=true;renderer.setPixelRatio(Math.min(devicePixelRatio,3));keepOut();draw()}});
  /* owner: zoom must not go inside the body — if the camera gets closer than ~13 cm to the surface, it backs off */
  const camP=new THREE.Vector3(),awayV=new THREE.Vector3();
  function keepOut(){if(!CLOUD||MOT)return;const R=0.13,R2=R*R;
    for(let it=0;it<4;it++){const p=camera.position;let m=Infinity;
      for(let i=0;i<CLOUD.length;i+=3){const dx=CLOUD[i]-p.x,dy=CLOUD[i+1]-p.y,dz=CLOUD[i+2]-p.z,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d}
      if(m>=R2)return;awayV.copy(p).sub(controls.target);const L=awayV.length()||1;awayV.multiplyScalar((R-Math.sqrt(m)+0.01)/L);p.add(awayV)}}

  let warmed=null,warmBusy=false;
  const swapIdm=on=>{
    for(const o of meshes){if(on){o.userData.mat=o.material;o.material=o.userData.idm}else if(o.userData.mat)o.material=o.userData.mat}
    for(const o of eqMeshes){if(on){o.userData.mat=o.material;o.material=o.userData.idm}else if(o.userData.mat)o.material=o.userData.mat}
    for(const o of ghosts){if(on){o.userData.vis=o.visible;o.visible=false}else o.visible=o.userData.vis!==false}};
  function warmAbort(){if(!warmBusy)return;warmBusy=false;swapIdm(false);motionStop(true);lastSz=null;need=false}
  async function warm(){
    await readyP;
    if(!alive||!ready||MOT||box.offsetParent||warmed===curSex)return;
    warmed=curSex;warmBusy=true;
    const idleTick=()=>new Promise(r=>window.requestIdleCallback?requestIdleCallback(()=>r(),{timeout:1500}):setTimeout(r,50));
    try{
      const r=box.getBoundingClientRect();
      if(!r.width||!r.height){renderer.setSize(4,4,false);camera.aspect=360/400;camera.updateProjectionMatrix()}
      motionStart("supino",{play:false});frame(0);
      await idleTick();
      if(!alive||!warmBusy||box.offsetParent)return;
      renderer.compile(scene,camera);
      await idleTick();
      if(!alive||!warmBusy||box.offsetParent)return;
      swapIdm(true);
      try{renderer.compile(scene,camera)}finally{swapIdm(false)}
      renderer.compile(sepScene,sepCam);
      await idleTick();
      if(!alive||!warmBusy||box.offsetParent)return;
      draw();
      renderer.clear();
    }finally{if(warmBusy){warmBusy=false;motionStop(true);lastSz=null;need=false}}}

  return {
    sync(s){state=s||{};paint()},
    warm(){return warm()},
    /* which muscle is under this screen point (menu do botão direito / segurar) */
    pickAt(x,y){const k=ready?pick(x,y):null;return k&&!/^(osso|fundo|base|deco|tend|pele|pele_n|cabeca)$/.test(k)?k:null},
    view(v){view(v==="back"?"back":"front")},
    sex(s){return load(s)},
    whenReady(){return readyP},
    /* a picture of the body (front and back side by side) with these colours, for the Stories cards */
    shot(st,w=560,h=980){const sv={st:state,cp:camera.position.clone(),ct:controls.target.clone(),pr:renderer.getPixelRatio(),asp:camera.aspect};
      state=st||{};paint();renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      const out=document.createElement("canvas");out.width=w*2;out.height=h;const g2=out.getContext("2d");
      for(const [i,a] of [[0,0],[1,Math.PI]]){const d=fitD()*1.02;controls.target.set(0,CY,0);camera.position.set(Math.sin(a)*d,CY+0.03,Math.cos(a)*d);camera.lookAt(controls.target);camera.updateMatrixWorld();
        draw();g2.drawImage(canvas,i*w,0,w,h)}
      state=sv.st;renderer.setPixelRatio(sv.pr);camera.position.copy(sv.cp);controls.target.copy(sv.ct);lastSz=null;resize();paint();return out},
    /* 1.22: a w×h picture (transparent background) of what the camera shows now: the still frames of the exercise list */
    snap(w=600,h=600){const pr=renderer.getPixelRatio(),asp=camera.aspect;renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      draw();const out=document.createElement("canvas");out.width=w;out.height=h;out.getContext("2d").drawImage(canvas,0,0);
      renderer.setPixelRatio(pr);camera.aspect=asp;lastSz=null;resize();need=true;return out},
    xray(m){XR=m==="raiox"||m==="esq"?m:"off";if(XR==="off")applyXr();else loadBones()},
    xrNow(){return XR},
    /* 0.68: the skeleton's joints (Esqueleto/Raio-X loaded): pose({ombro_d:{flex:90},coluna:{flex:30}…}), rig info, debug marks */
    pose(P){rigPose(P)},rigReady(){return !!rig},
    /* 0.77: the exercise movement — motion("agach"|"terra"|"supino", {deep, play, speed}) → false if the body is not
       ready; motion(null) stops (back to the A pose and the usual framing); play(on), speed(0.5|1); still(u) = still frame */
    motion(k,o){warmAbort();if(!k){motionStop();return true}return motionStart(k,o)},
    play(on){if(MOT){MOT.play=!!on;MOT.last=performance.now()}},speed(x){if(MOT)MOT.speed=x},orbit(deg){orbit(deg)},glow(){return MOT?MOT.glow:null},erro(){return MOT?MOT.err:false},
    camPos(){return camera.position.toArray()},
    still(u){if(MOT){MOT.play=false;MOT.t=timeAt(u,MOT.d.t);frame(u);glowStep()}},atTime(t){if(!MOT)return null;MOT.play=false;MOT.t=t;frame(phaseAt(t,MOT.d.t));glowStep();return {u:MOT.u,grip:MOT.grip,len:tlen(MOT.d.t)}},/* 1.21: a still frame at a time of the loop (volta/bs depend on it) */motionInfo(){return MOT?{key:MOT.key,var:MOT.var,play:MOT.play,speed:MOT.speed,u:MOT.u,t:MOT.t,bar:MOT.bar?MOT.bar.position.toArray():null,grip:MOT.grip,legGap:MOT.legs&&MOT.bar?MOT.bar.position.z-barClear(MOT,MOT.bar.position.y):null,step:stepAt(MOT.t,MOT.d.t),steps:MOT.d.t.length,T:MOT.d.t,err:MOT.err}:null},
    motions(){return Object.keys(MOV)},
    /* for checks/prints only: a thin rod between two points (stands in for a barbell until the equipment exists) */
    marca(id,a,b){scene.children.filter(o=>o.name==="mk_"+id).forEach(o=>{scene.remove(o);o.geometry.dispose()});if(!a)return need=true;
      const A=new THREE.Vector3().fromArray(a),B=new THREE.Vector3().fromArray(b),L=A.distanceTo(B);
      const m=new THREE.Mesh(new THREE.CylinderGeometry(0.014,0.014,L,16),new THREE.MeshStandardMaterial({color:0x555b63,roughness:0.4,metalness:0.6}));m.name="mk_"+id;
      m.position.copy(A).add(B).multiplyScalar(0.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B.clone().sub(A).normalize());scene.add(m);need=true},rigJoints(){return rig?Object.fromEntries(Object.entries(rig.J).map(([k,j])=>[k,{nome:j.nome,pai:j.pai,mov:j.mov.map(m=>[m.id,m.min,m.max,m.repouso])}])):null},
    rigDebug(on){rigDebug(on)},
    /* 1.43, for checks only: skin triangles within R of a shoulder whose posed area is under 30% of the rest area (linear skin,
       as the touch code), per part — the armpit fold (atlas-shots\squash.js) */
    squash(sd,R){const G=new THREE.Vector3();rig.G["ombro_"+sd].getWorldPosition(G);const out={},a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),A=new THREE.Vector3(),B=new THREE.Vector3(),C=new THREE.Vector3(),w=new THREE.Vector3();
      for(const [k,o] of Object.entries(parts)){if(!o.isSkinnedMesh||!o.visible||!o.geometry.index)continue;const g=o.geometry,pa=g.attributes.position,ix=g.index;let n=0,bad=0,sum=0;const pts=[];
        for(let t=0;t<ix.count;t+=3){const i=ix.getX(t),j=ix.getX(t+1),l=ix.getX(t+2);o.getVertexPosition(i,A);w.copy(A).applyMatrix4(o.matrixWorld);if(w.distanceTo(G)>R)continue;
          o.getVertexPosition(j,B);o.getVertexPosition(l,C);a.fromBufferAttribute(pa,i);b.fromBufferAttribute(pa,j);c.fromBufferAttribute(pa,l);
          const r=B.sub(A).cross(C.sub(A)).length()/(b.sub(a).cross(c.sub(a)).length()||1e-9);n++;sum+=r;if(r<0.3){bad++;if(pts.length<400)pts.push(w.toArray().map(x=>+x.toFixed(3)))}}
        if(n)out[k]={n,bad,flip:0,mean:+(sum/n).toFixed(2),pts}}return out},
    jointPos(id){if(!rig||!rig.G[id])return null;const v=new THREE.Vector3();rig.G[id].getWorldPosition(v);return v.toArray()},
    /* for tests: is this part drawn now; bounding boxes of the skeleton and of the body */
    visible(k){return !!(parts[k]&&parts[k].visible)},
    /* 0.76: how many parts are skinned to the joints; each part's box with the pose applied (CPU skinning, slow) */
    skinned(){return [pickables.filter(o=>o.isSkinnedMesh).length,pickables.length]},
    /* 0.84 (tests): the closest any vertex of these parts comes to the segment p0–p1 (metres; JS linear skinning) */
    nearest(ks,p0,p1){updW();const A=new THREE.Vector3().fromArray(p0),B=new THREE.Vector3().fromArray(p1),ln=new THREE.Line3(A,B),v=new THREE.Vector3(),c=new THREE.Vector3();let best=9,bp=null,bk=null;
      for(const k of ks){const o=parts[k];if(!o)continue;const n=o.geometry.attributes.position.count;for(let i=0;i<n;i++){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);ln.closestPointToPoint(v,true,c);const d=c.distanceTo(v);if(d<best){best=d;bp=v.toArray();bk=k}}}
      return {d:best,p:bp,k:bk}},
    lowest(ks){updW();const v=new THREE.Vector3();let best=null;for(const k of ks||Object.keys(parts)){const o=parts[k];if(!o)continue;const n=o.geometry.attributes.position.count;
      for(let i=0;i<n;i++){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);if(!best||v.y<best.p[1])best={k,p:v.toArray()}}}return best},
    eqInfo(){const m=MOT;if(!m)return null;const a=v=>v&&v.toArray?v.toArray().map(x=>+x.toFixed(3)):v;return {rail:a(m.rail),travel:m.travel,sled:m.sled&&a(m.sled.position),pulley:a(m.pulley),plate:a(m.plate),plateZ:m.plateZ,plateN:a(m.plateN),seatZ:m.seatZ,top:a(m.top),low:a(m.low),knot:a(m.knot),cab:m.cab?{p:a(m.cab.position),len:+m.cab.scale.y.toFixed(3)}:m.cabs?{len:Math.min(...m.cabs.map(c=>+c.scale.y.toFixed(3)))}:null}},
    /* 0.99 (tests): the axis of each dumbbell head (4 segments; head radius 7,5 cm) */
    dbSeg(){if(!MOT||!MOT.db)return null;const r=[];for(const o of MOT.db){const v=new THREE.Vector3(1,0,0).applyQuaternion(o.quaternion);const k=o.userData.s||1;for(const sg of [-1,1])r.push([o.position.clone().addScaledVector(v,sg*0.08*k).toArray(),o.position.clone().addScaledVector(v,sg*0.165*k).toArray()])}return r},
    bar(){return MOT&&MOT.barPt?MOT.barPt.toArray():MOT&&MOT.bar?MOT.bar.position.toArray():null},
    partBoxes(){updW();const r={};for(const [k,o] of Object.entries(parts)){const b=new THREE.Box3().expandByObject(o,true);r[k]={min:b.min.toArray(),max:b.max.toArray()}}return r},
    boxes(){if(!bones||!root)return null;const bb=new THREE.Box3();for(const o of boneMs)if(o.visible)bb.expandByObject(o);const cv=root.visible;const v0=Object.values(parts).map(o=>o.visible);Object.values(parts).forEach(o=>o.visible=true);
      const cb=new THREE.Box3().setFromObject(root);Object.values(parts).forEach((o,i)=>o.visible=v0[i]);return {bones:{min:bb.min.toArray(),max:bb.max.toArray()},body:{min:cb.min.toArray(),max:cb.max.toArray()}}},
    bonesReady(){return !!bones&&bonesSex===curSex},
    sexNow(){return curSex},
    refit(){resize();view(curV,true)},
    keys(){return Object.keys(parts)},
    /* for tests: where a muscle is on screen (middle of its front/back half), and its colour now */
    at(k){const o=parts[k];if(!o)return null;const bb=new THREE.Box3().setFromObject(o),c=bb.getCenter(new THREE.Vector3());c.z=curV==="back"?bb.min.z:bb.max.z;c.x=bb.min.x+(bb.max.x-bb.min.x)*0.3;
      c.project(camera);const r=canvas.getBoundingClientRect();return {x:r.left+(c.x+1)/2*r.width,y:r.top+(1-c.y)/2*r.height}},
    /* for screenshots: look from an angle (deg, 0 = front), distance (m) and height (0..1 of the body) */
    look(deg,dist,yf,xo,zo){const a=THREE.MathUtils.degToRad(deg),y=yf==null?CY:BB.min.y+(BB.max.y-BB.min.y)*yf,d=dist||fitD(),x=xo||0,z=zo||0;
      controls.target.set(x,y,z);camera.position.set(x+Math.sin(a)*d,y+0.03,z+Math.cos(a)*d);need=true},
    /* for tests: put the camera somewhere (relative to the target) and read where it ended up */
    setTarget(t){controls.target.fromArray(t);if(MOT)MOT.tgt.fromArray(t);need=true},
    place(x,y,z){camera.position.set(controls.target.x+x,controls.target.y+y,controls.target.z+z);controls.update();need=true},
    cam(){const o=camera.position.clone().sub(controls.target),p=camera.position;let m=Infinity;
      if(CLOUD)for(let i=0;i<CLOUD.length;i+=3)m=Math.min(m,Math.hypot(CLOUD[i]-p.x,CLOUD[i+1]-p.y,CLOUD[i+2]-p.z));
      return {dist:o.length(),polar:THREE.MathUtils.radToDeg(Math.acos(o.y/o.length())),surf:m,max:controls.maxDistance,min:controls.minDistance}},
    jointAt(j){const g=jMarks.find(x=>x.userData.j===j);if(!g)return null;const c=g.position.clone().project(camera),r=canvas.getBoundingClientRect();return {x:r.left+(c.x+1)/2*r.width,y:r.top+(1-c.y)/2*r.height,c:"#"+g.userData.fill.material.color.getHexString()}},
    color(k){const o=parts[k];return o?"#"+o.material.color.getHexString():null},
    dispose(){alive=false;HEADS.delete(applyHead);renderer.setAnimationLoop(null);ro.disconnect();mo.disconnect();mq.removeEventListener("change",onMq);controls.dispose();renderer.dispose();canvas.remove();tip.remove()}
  };
}
