import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
RectAreaLightUniformsLib.init();

// Virtual 1210 – technical 3D prototype.
// Source 3D mesh groups are preserved from the user's Sketchfab DAE export.
// Each rotating part is controlled by one pivot, not by guessing from screenshots.

const $=s=>document.querySelector(s);
const viewport=$('#viewport'),canvasTarget=$('#canvasTarget'),loadStatus=$('#loadStatus');
const audio=$('#audio'),seek=$('#seek'),playBtn=$('#play'),playIcon=$('#playIcon');
const title=$('#trackTitle'),artist=$('#trackArtist'),clock=$('#currentTime'),durationEl=$('#duration');
const info=$('#playbackStatus'),trackList=$('#trackList');
const viewTag=$('#viewTag'),topBtn=$('#cameraTop'),threeBtn=$('#camera3D');
const TWO_PI=Math.PI*2, RPM=100/3;
const PIVOT_RECORD={x:-0.217,z:0},PIVOT_ARM={x:0.679,z:-0.374};
const ANGLE_OUTER=-.40,ANGLE_INNER=-.78;
const DEMO_DURATION=180;
let splitModel, platterPivot, armPivot, reflectionA, reflectionB, strobeBlur, strobeDots, strobeGlow;
let vinylMaterial=null, currentBump=null;
let isPlaying=false, isDemo=true, demoElapsed=0, elapsed=0, displayAngle=0, totalRotation=0;
let tracks=[], selectedIndex=-1, objectURLs=[];
let lastFrame=performance.now(),inspect=false, interactiveReady=false;

// Fail safely if the viewer is opened where WebGL is unavailable.
const canvasTest=document.createElement('canvas');
if (!canvasTest.getContext('webgl2') && !canvasTest.getContext('webgl')) {
  loadStatus.textContent='Denne browser tillader ikke WebGL. Det statiske billede vises i stedet.';
  throw new Error('WebGL unavailable');
}
const scene=new THREE.Scene();
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.22;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
renderer.setClearColor(0x080910,0);
canvasTarget.appendChild(renderer.domElement);
renderer.domElement.style.touchAction='pan-y';

const camTop=new THREE.OrthographicCamera(-1.3,1.3,1.0,-1.0,0.01,100);
camTop.position.set(0,4.2,0.00001);camTop.up.set(0,0,-1);camTop.lookAt(0,0,0);
const camInspect=new THREE.PerspectiveCamera(42,1,.01,100);
camInspect.position.set(2.4,2.4,2.7);camInspect.up.set(0,1,0);camInspect.lookAt(0,0,0);
let activeCam=camTop;
const orbit=new OrbitControls(activeCam,renderer.domElement);
orbit.target.set(0,0,0);
orbit.enableRotate=false; orbit.enablePan=true; orbit.enableDamping=true;orbit.dampingFactor=.075;orbit.zoomToCursor=true;orbit.enableZoom=true;orbit.enablePan=true;orbit.screenSpacePanning=true;orbit.minZoom=.65;orbit.maxZoom=5;orbit.minDistance=.45;orbit.maxDistance=7;orbit.minPolarAngle=.015;orbit.maxPolarAngle=Math.PI*.68;orbit.rotateSpeed=.85;orbit.panSpeed=.85;orbit.zoomSpeed=.9;orbit.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};

scene.add(new THREE.AmbientLight(0xfff1ff,1.1));
const hemi=new THREE.HemisphereLight(0xd7e9ff,0x141015,2.0);scene.add(hemi);
const key=new THREE.DirectionalLight(0xffffff,3.0);key.position.set(-2.2,3.7,1.2);scene.add(key);
const rim=new THREE.DirectionalLight(0xbdb7ff,1.2);rim.position.set(1.0,2.8,-1.4);scene.add(rim);

// V4.6: physically shaded continuous rectangular area emitters.
const defaultRig=(azimuth=0)=>({angle:90,azimuth,orientation:90,distance:2.5,size:30,intensity:100,hue:28,highlightRadius:35,highlightHardness:65,highlightIntensity:100,white:false,marker:true,enabled:true});
const labState={rigs:[defaultRig(0),defaultRig(180)],overlays:false,symmetry:false};
const pmrem=new THREE.PMREMGenerator(renderer);
const envScene=new THREE.Scene();envScene.background=new THREE.Color(0x020204);
let activeEnvironment=null,envRefreshTimer=null;
let clubEnvironment=null,clubEnvironmentEnabled=false,clubEnvironmentIntensity=2;
function applyEnvironment(){if(!vinylMaterial)return;vinylMaterial.envMap=(clubEnvironmentEnabled&&clubEnvironment)?clubEnvironment:activeEnvironment;vinylMaterial.envMapIntensity=clubEnvironmentIntensity;vinylMaterial.needsUpdate=true;}
const envPanels=Array.from({length:2},()=>Array.from({length:4},()=>{
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,toneMapped:false}));
 envScene.add(mesh);return mesh;
}));
function refreshStudioEnvironment(){
 if(envRefreshTimer)clearTimeout(envRefreshTimer);
 envRefreshTimer=setTimeout(()=>{
  envRefreshTimer=null;
  try{
   const result=pmrem.fromScene(envScene,0.04,0.1,12);
   const previous=activeEnvironment;activeEnvironment=result.texture;
   applyEnvironment();
   if(previous)previous.dispose();
  }catch(err){console.warn('Studio reflection refresh failed',err);}
 },120);
}
const lightRigs=labState.rigs.map((_,index)=>{
 const light=new THREE.RectAreaLight(0xffffff,0,.2,.04);
 scene.add(light);
 const coreLights=Array.from({length:3},()=>{const l=new THREE.RectAreaLight(0xffffff,0,.1,.04);scene.add(l);return l;});
 const marker=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:index?0x8dd7ff:0xffffff,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.8}));
 marker.renderOrder=100;scene.add(marker);
 return {light,marker,coreLights};
});
function updateLightLab(){
 labState.rigs.forEach((state,index)=>{
  const {light,marker,coreLights}=lightRigs[index];
  const angle=state.angle*Math.PI/180,azimuth=state.azimuth*Math.PI/180;
  // One model unit is approximately 0.227 metres (332 mm platter / 1.462 units).
  const radius=state.distance/.227;
  const horizontal=Math.cos(angle)*radius;
  const x=Math.cos(azimuth)*horizontal,z=Math.sin(azimuth)*horizontal;
  const y=.134+Math.sin(angle)*radius;
  const color=new THREE.Color(0xffffff);
  if(!state.white)color.setHSL(state.hue/360,1,.5);
  const width=(.12+state.size/100*.73)/.227;
  const height=(.025+state.size/100*.095)/.227;
  light.width=width;light.height=height;
  light.position.set(PIVOT_RECORD.x+x,y,z);
  // RectAreaLight emits along LOCAL -Z. Local +Z therefore faces AWAY from the record.
  // Rotate the long X axis from radial (0 deg) to tangent (90 deg) in the record plane.
  const facing=new THREE.Vector3().subVectors(light.position,new THREE.Vector3(PIVOT_RECORD.x,.134,0)).normalize();
  const direction=azimuth+state.orientation*Math.PI/180;
  const desiredX=new THREE.Vector3(Math.cos(direction),0,Math.sin(direction));
  const axisX=desiredX.addScaledVector(facing,-desiredX.dot(facing)).normalize();
  const axisY=new THREE.Vector3().crossVectors(facing,axisX).normalize();
  const basis=new THREE.Matrix4().makeBasis(axisX,axisY,facing);
  light.quaternion.setFromRotationMatrix(basis);
  light.color.copy(color);light.intensity=state.enabled?state.intensity/100*36:0;
  // Three concentric white emitters approximate an adjustable white core and edge.
  // They contribute to actual MeshPhysicalMaterial lighting, not just the marker.
  const r=state.highlightRadius/100;
  const hardness=state.highlightHardness/100;
  const power=Math.max(0,state.highlightIntensity/100);
  const widths=[Math.max(.001,width*r),Math.max(.001,width*Math.min(1,r+(1-hardness)*.22)),Math.max(.001,width*Math.min(1,r+(1-hardness)*.48))];
  const weights=[.65,.25,.10];
  coreLights.forEach((core,i)=>{
   core.position.copy(light.position);core.quaternion.copy(light.quaternion);
   core.width=widths[i];core.height=height;
   core.intensity=(state.enabled&&r>0)?state.intensity/100*24*power*weights[i]:0;
  });
  marker.position.copy(light.position);marker.quaternion.copy(light.quaternion);
  marker.scale.set(width,height,1);marker.material.color.copy(color);
  marker.visible=state.enabled&&state.marker;
  [light,...coreLights].forEach((source,i)=>{
   const panel=envPanels[index][i];
   panel.position.copy(source.position);panel.position.x-=PIVOT_RECORD.x;panel.position.y-=.137;
   panel.quaternion.copy(source.quaternion);panel.scale.set(source.width,source.height,1);
   const strength=Math.min(3,source.intensity/36);panel.visible=strength>0;
   panel.material.color.setRGB(strength*1.6*source.color.r,strength*1.6*source.color.g,strength*1.6*source.color.b);
  });
 });
 if(reflectionA)reflectionA.visible=labState.overlays;
 if(reflectionB)reflectionB.visible=labState.overlays;
 refreshStudioEnvironment();
}
function resize(){
 const rect=viewport.getBoundingClientRect();const w=Math.max(100,Math.floor(rect.width)),h=Math.max(100,Math.floor(rect.height));
 renderer.setSize(w,h,false);const aspect=w/h;
 const halfH=Math.max(.91,1.12/aspect);
 camTop.left=-halfH*aspect;camTop.right=halfH*aspect;camTop.top=halfH;camTop.bottom=-halfH;camTop.updateProjectionMatrix();
 camInspect.aspect=aspect;camInspect.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewport);resize();

const textureLoader=new THREE.TextureLoader();
function loadTexture(path){const tx=textureLoader.load(path);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tx;}

function createVinyl(){
  // Bump-only diagnostic: original color map deliberately omitted.
  // In the model's normalized units, the actual 332 mm platter has radius 0.731.
  // Vinyl diameter 304.8 mm maps to radius 0.671 using this scale.
  vinylMaterial=new THREE.MeshPhysicalMaterial({color:0x101014,roughness:.045,metalness:0,clearcoat:1,clearcoatRoughness:.025,envMapIntensity:2});
  const vin=new THREE.Mesh(new THREE.CylinderGeometry(.670,.670,.0055,192),vinylMaterial);
  // Raise the new vinyl surface by 1 physical mm (model scale: 0.227 m/unit).
  vin.name='FORST_VINYL_SINGLE';vin.position.y=.1345+(0.001/.227);
  platterPivot.add(vin);
  updateVinylMaterial();
  const labelTex=drawLabel('One fine day','VIRTUAL 1210');
  const label=new THREE.Mesh(new THREE.CylinderGeometry(.193,.193,.0015,128),new THREE.MeshStandardMaterial({map:labelTex,roughness:.72,metalness:0}));
  label.position.y=.139+(0.001/.227);label.name='FORST_LABEL';platterPivot.add(label);
  window.__recordLabel=label;
  // The actual spindle is small: about 7 mm across, not a chrome disc.
  const spindle=new THREE.Mesh(new THREE.SphereGeometry(.012,32,20),new THREE.MeshStandardMaterial({color:0xbfc6ce,metalness:.96,roughness:.09}));
  spindle.position.set(0,.146,0);spindle.scale.y=.85;spindle.name='FORST_CENTER_SPINDLE';
  platterPivot.add(spindle);
}
function drawLabel(name,by){
  const cnv=document.createElement('canvas');cnv.width=cnv.height=768;
  const ctx=cnv.getContext('2d');const C=384;
  ctx.fillStyle='#e6dbd3';ctx.beginPath();ctx.arc(C,C,382,0,TWO_PI);ctx.fill();
  const grad=ctx.createRadialGradient(250,220,10,C,C,390);grad.addColorStop(0,'rgba(255,255,255,.28)');grad.addColorStop(.8,'rgba(145,130,137,0)');grad.addColorStop(1,'rgba(25,19,25,.07)');ctx.fillStyle=grad;ctx.fill();
  ctx.strokeStyle='#8c8182';ctx.lineWidth=2;ctx.beginPath();ctx.arc(C,C,369,0,TWO_PI);ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#26212a';
  ctx.font='700 63px system-ui,Arial,sans-serif';ctx.fillText('PROMO ONLY',C,264);
  ctx.font='600 35px system-ui,Arial,sans-serif';ctx.fillText(by.slice(0,20).toUpperCase(),C,345);
  ctx.font='italic 49px Georgia,serif';const words=name.length>24?name.slice(0,22)+'…':name;ctx.fillText(words,C,532,680);
  const g=ctx.createRadialGradient(360,352,3,382,382,14);g.addColorStop(0,'#000');g.addColorStop(1,'#6d6168');ctx.fillStyle=g;ctx.beginPath();ctx.arc(C,C,15,0,TWO_PI);ctx.fill();
  const tx=new THREE.CanvasTexture(cnv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;return tx;
}
function updateLabel(name,by){if(!window.__recordLabel)return;const m=window.__recordLabel.material;const old=m.map;m.map=drawLabel(name,by);m.needsUpdate=true;old?.dispose();}

function createGlowTexture(){
 const size=256,c=document.createElement('canvas');c.width=c.height=size;let ctx=c.getContext('2d');
 const grad=ctx.createRadialGradient(128,128,6,128,128,128);grad.addColorStop(0,'rgba(255,83,60,.85)');grad.addColorStop(.22,'rgba(240,41,38,.44)');grad.addColorStop(.6,'rgba(196,15,45,.11)');grad.addColorStop(1,'rgba(170,10,20,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,size,size);return new THREE.CanvasTexture(c);
}
function createReflections(){
 const reflectGroup=new THREE.Group();reflectGroup.name='FORST_FIXED_LIGHTS';reflectGroup.position.set(PIVOT_RECORD.x,0,PIVOT_RECORD.z);scene.add(reflectGroup);
 function beam(file){
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.34,1.34),new THREE.MeshBasicMaterial({map:loadTexture(file),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,opacity:.70,toneMapped:false}));
   mesh.rotation.x=-Math.PI/2;mesh.position.y=.141;mesh.renderOrder=10;reflectGroup.add(mesh);return mesh;
 }
 reflectionA=beam('./assets/neon_1.png');reflectionB=beam('./assets/neon_2.png');
 const stGroup=new THREE.Group();stGroup.name='FORST_STROBE_MASK';stGroup.position.set(PIVOT_RECORD.x,0,PIVOT_RECORD.z);scene.add(stGroup);
 strobeBlur=new THREE.Mesh(new THREE.PlaneGeometry(1.465,1.465),new THREE.MeshBasicMaterial({map:loadTexture('./assets/strobe_blurred_ring.png'),transparent:true,depthWrite:false,side:THREE.DoubleSide,opacity:.98}));
 strobeBlur.rotation.x=-Math.PI/2;strobeBlur.position.y=.141;strobeBlur.renderOrder=9;stGroup.add(strobeBlur);
 strobeDots=new THREE.Group();strobeDots.name='FOUR_STROBE_DOT_ROWS';stGroup.add(strobeDots);
 // Four physically distributed rings. Outside the stationary red mask, all resolved dots are hidden by the blur texture.
 const rings=[{r:.692,n:96,size:.0031},{r:.703,n:120,size:.0028},{r:.713,n:144,size:.0025},{r:.723,n:168,size:.0023}];
 const c=2.69,half=.14;
 for(const row of rings){
   const material=new THREE.MeshBasicMaterial({color:0xff8877,toneMapped:false});
   const sphere=new THREE.SphereGeometry(row.size,10,8);
   const positions=[];
   for(let i=0;i<row.n;i++){
     const angle=i*TWO_PI/row.n;
     // shortest angle from fixed red strobe mask
     let dif=Math.atan2(Math.sin(angle-c),Math.cos(angle-c));
     if(Math.abs(dif)<half)positions.push(angle);
   }
   const mesh=new THREE.InstancedMesh(sphere,material,positions.length);
   const dummy=new THREE.Object3D();
   positions.forEach((angle,i)=>{dummy.position.set(row.r*Math.cos(angle),.146,row.r*Math.sin(angle));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)});
   mesh.instanceMatrix.needsUpdate=true;mesh.renderOrder=11;strobeDots.add(mesh);
 }
 const glow=new THREE.Mesh(new THREE.PlaneGeometry(.31,.31),new THREE.MeshBasicMaterial({map:createGlowTexture(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
 glow.rotation.x=-Math.PI/2;glow.position.set(-.65,.148,.30);glow.renderOrder=12;stGroup.add(glow);strobeGlow=glow;applyStrobe();
 strobeBlur.visible=false;strobeDots.visible=false;
}

function updateGraphics(delta){
 if(!platterPivot||!armPivot)return;
 if(isPlaying){
   totalRotation -= TWO_PI*(RPM/60)*delta;
   displayAngle = totalRotation % TWO_PI;
 }
 platterPivot.rotation.y=displayAngle;
 const length=isDemo?DEMO_DURATION:(audio.duration||DEMO_DURATION);
 const time=isDemo?demoElapsed:Math.min(audio.currentTime||0,length);
 const progress=THREE.MathUtils.clamp(time/Math.max(1,length),0,1);
 armPivot.rotation.y=THREE.MathUtils.lerp(ANGLE_OUTER,ANGLE_INNER,progress);
 const phase=-displayAngle;
 reflectionA.position.x=.006*Math.sin(phase+.3);
 reflectionA.position.z=.006*Math.cos(phase+.18);
 reflectionA.rotation.z=.004*Math.sin(phase+1.3);
 reflectionB.position.x=.0055*Math.sin(phase+1.7);
 reflectionB.position.z=.0045*Math.cos(phase+.92);
 reflectionB.rotation.z=.003*Math.sin(phase+.2);
 strobeBlur.visible=isPlaying;strobeDots.visible=isPlaying;
 if(isDemo && isPlaying){demoElapsed=Math.min(DEMO_DURATION,demoElapsed+delta);if(demoElapsed>=DEMO_DURATION)stopPlayback();}
 if(document.activeElement!==seek){seek.max=String(length);seek.value=String(time)}
 clock.textContent=readTime(time);durationEl.textContent=readTime(length);
}

const loader=new GLTFLoader();
loader.load('./models/SL1210_MK2_split.glb',glb=>{
  splitModel=glb.scene;splitModel.name='SL1210MK2_ORIGINAL_MESHES';scene.add(splitModel);
  platterPivot=splitModel.getObjectByName('PIVOT_DISC');armPivot=splitModel.getObjectByName('PIVOT_TONEARM');
  if(!platterPivot||!armPivot)throw new Error('Manglende pivot i GLB-filen');
  // V4.17: diagnostic only. Inspect original GLB meshes without altering them.
  const diagnosticList=document.getElementById('meshDiagnosticList');
  const diagnosticOutput=document.getElementById('meshDiagnosticOutput');
  const originalMeshes=[];
  splitModel.updateMatrixWorld(true);
  splitModel.traverse(obj=>{
    if(!obj.isMesh)return;
    const bbox=new THREE.Box3().setFromObject(obj);
    const center=bbox.getCenter(new THREE.Vector3()),size=bbox.getSize(new THREE.Vector3());
    originalMeshes.push({obj,center,size});
  });
  const fmt=v=>v.toFixed(3);
  const report=originalMeshes.map(({obj,center,size},i)=>i+' | '+(obj.name||'(unnamed)')+' | center '+[center.x,center.y,center.z].map(fmt).join(',')+' | size '+[size.x,size.y,size.z].map(fmt).join(',')+' | '+(obj.material?.name||'material unnamed')).join('\\n');
  diagnosticOutput.value=report;
  const candidates=originalMeshes.map((entry,i)=>({...entry,i})).filter(({obj,center,size})=>
    /vinyl|record|disc|disk|platt|groove|label/i.test(obj.name+' '+(obj.material?.name||'')) ||
    (Math.abs(center.x-PIVOT_RECORD.x)<.22 && Math.abs(center.z)<.22 && size.x>.75 && size.z>.75 && center.y>.06 && center.y<.24)
  );
  for(const {obj,center,size,i} of candidates){
    const row=document.createElement('label');
    row.style.cssText='display:flex;gap:8px;align-items:flex-start;margin:8px 0;font-size:12px';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=obj.visible;
    checkbox.addEventListener('change',()=>{obj.visible=checkbox.checked;});
    const label=document.createElement('span');
    label.textContent='#'+i+' '+(obj.name||'(unnamed)')+' · '+[size.x,size.y,size.z].map(fmt).join(' × ')+' · y='+fmt(center.y);
    row.append(checkbox,label);diagnosticList.append(row);
  }
  if(!candidates.length)diagnosticList.textContent='Ingen oplagte kandidater. Brug mesh-rapporten nedenfor.';
  // V4.18: conservative interior-geometry visibility experiment.
  // Meshes must fit wholly inside the deck footprint and below the visible top.
  // This is a candidate filter, NOT a proof of occlusion.
  const interiorCandidates=originalMeshes.filter(({obj,center,size})=>{
    const box=new THREE.Box3().setFromObject(obj);
    const excluded=/PIVOT_DISC|PIVOT_TONEARM|VINYL|LABEL|SPINDLE|STROBE/i.test(obj.name+' '+(obj.parent?.name||''));
    return !excluded &&
      box.min.x>-.98 && box.max.x<.98 &&
      box.min.z>-.78 && box.max.z<.78 &&
      box.max.y<.055 && box.min.y>-.45 &&
      size.x<1.6 && size.z<1.3;
  });
  const interiorToggle=document.getElementById('interiorGeometryToggle');
  const interiorCount=document.getElementById('interiorGeometryCount');
  interiorCount.textContent=interiorCandidates.length+' mulige indvendige meshes fundet (konservativt filter)';
  const initialVisibility=new Map(interiorCandidates.map(({obj})=>[obj,obj.visible]));
  interiorToggle.addEventListener('change',()=>{
    for(const {obj} of interiorCandidates)obj.visible=interiorToggle.checked?initialVisibility.get(obj):false;
  });

  document.getElementById('meshDiagnosticCopy').addEventListener('click',()=>navigator.clipboard.writeText(diagnosticOutput.value));
  createVinyl();createReflections();updateLightLab();
  interactiveReady=true;window.__forstLoaded=true;viewport.classList.add('is-3d');loadStatus.style.display='none';
  playBtn.disabled=false;resize();
},xhr=>{
  if(xhr.total>0)loadStatus.textContent=`Indlæser 3D-model · ${Math.round(xhr.loaded/xhr.total*100)} %`;
},err=>{
  console.error('GLB indlæsning mislykkedes',err);loadStatus.textContent='3D-modellen kunne ikke indlæses. Kontrollér serverforbindelsen.';
});

function readTime(seconds){if(!Number.isFinite(seconds))return'0:00';const s=Math.floor(Math.max(0,seconds));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function stopPlayback(){isPlaying=false;audio.pause();playIcon.textContent='▶';playBtn.setAttribute('aria-label','Afspil');info.textContent=isDemo?'Visuel demo uden lyd · vælg lydfiler nedenfor':'Pause · tryk på Play for at fortsætte'}
async function togglePlayback(){
 if(isPlaying){stopPlayback();return}
 if(!interactiveReady){info.textContent='3D er endnu ikke klar. Siden kræver en rigtig HTTPS-adresse med WebGL.';return}
 if(isDemo){if(demoElapsed>=DEMO_DURATION)demoElapsed=0;isPlaying=true;info.textContent='Visuel demo: tonearmen følger én single på 3 minutter';}
 else {try {if(audio.currentTime>=audio.duration-.1)audio.currentTime=0;await audio.play();isPlaying=true;info.textContent='Afspiller valgt lydfil'}catch(err){console.error(err);info.textContent='Lyden kunne ikke startes. Prøv i Safari fra en webadresse.';return}}
 playIcon.textContent='Ⅱ';playBtn.setAttribute('aria-label','Pause');
}
playBtn.addEventListener('click',togglePlayback);
audio.addEventListener('ended',()=>{stopPlayback();if(!isDemo)info.textContent='Tracket er slut · tonearmen er ved den inderste rille'});
audio.addEventListener('pause',()=>{if(!isDemo&&isPlaying)stopPlayback()});
audio.addEventListener('loadedmetadata',()=>{seek.max=String(audio.duration||DEMO_DURATION);durationEl.textContent=readTime(audio.duration)});
seek.addEventListener('input',e=>{const t=Number(e.target.value)||0;if(isDemo)demoElapsed=t;else if(Number.isFinite(audio.duration))audio.currentTime=Math.max(0,Math.min(t,audio.duration));});

function drawTracks(){
 trackList.textContent='';
 const demo=document.createElement('button');demo.type='button';demo.className='track'+(isDemo?' active':'');demo.innerHTML='00 <span>One fine day <small>Demo · 3:00 uden lyd</small></span><span class="track-arrow">'+(isDemo?'●':'›')+'</span>';demo.addEventListener('click',()=>selectTrack(-1));trackList.appendChild(demo);
 tracks.forEach((track,i)=>{
 const btn=document.createElement('button');btn.type='button';btn.className='track'+(i===selectedIndex&&!isDemo?' active':'');
 const span=document.createElement('span');span.textContent=track.name;const sm=document.createElement('small');sm.textContent='Lokal lydfil';span.appendChild(sm);
 btn.append(String(i+1).padStart(2,'0')+' ',span);const mark=document.createElement('span');mark.className='track-arrow';mark.textContent=i===selectedIndex&&!isDemo?'●':'›';btn.appendChild(mark);
 btn.addEventListener('click',()=>selectTrack(i));trackList.appendChild(btn)
 });
}
function selectTrack(i){
 stopPlayback();audio.removeAttribute('src');audio.load();
 selectedIndex=i;isDemo=i<0;
 if(isDemo){demoElapsed=0;title.textContent='One fine day';artist.innerHTML='DEMO <span>·</span> 33⅓ RPM';durationEl.textContent='3:00';updateLabel('One fine day','VIRTUAL 1210');}
 else {const t=tracks[i];audio.src=t.url;audio.load();title.textContent=t.name;artist.innerHTML='DIN SINGLE <span>·</span> 33⅓ RPM';updateLabel(t.name,'VIRTUAL 1210');info.textContent='Klar til afspilning · én vinyl pr. track'}
 seek.value='0';drawTracks();
}
$('#audioFiles').addEventListener('change',e=>{
 const items=Array.from(e.target.files||[]);
 for(const file of items){const url=URL.createObjectURL(file);objectURLs.push(url);tracks.push({name:file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' '),url})}
 if(items.length)selectTrack(tracks.length-items.length);
 e.target.value='';
});
window.addEventListener('beforeunload',()=>objectURLs.forEach(u=>URL.revokeObjectURL(u)));
$('#prev').addEventListener('click',()=>selectTrack(selectedIndex<0?Math.max(-1,tracks.length-1):Math.max(-1,selectedIndex-1)));
$('#next').addEventListener('click',()=>selectTrack(tracks.length?(selectedIndex+1)%tracks.length:-1));

// V4.9: CAD-like inspection camera. Each view preserves its own position and target.
const inspectHomePosition=new THREE.Vector3(1.95,.85,2.55);
const inspectHomeTarget=new THREE.Vector3(PIVOT_RECORD.x,.12,0);
const topViewState={position:camTop.position.clone(),target:orbit.target.clone(),zoom:camTop.zoom};
const inspectViewState={position:inspectHomePosition.clone(),target:inspectHomeTarget.clone()};
const raycaster=new THREE.Raycaster(),pointerNDC=new THREE.Vector2();
function saveCurrentView(){
 if(inspect){inspectViewState.position.copy(camInspect.position);inspectViewState.target.copy(orbit.target);}
 else{topViewState.position.copy(camTop.position);topViewState.target.copy(orbit.target);topViewState.zoom=camTop.zoom;}
}
function switchCamera(mode){
 saveCurrentView();
 inspect=mode==='3d';
 activeCam=inspect?camInspect:camTop;
 orbit.object=activeCam;
 orbit.enableRotate=false; // V4.13 direct spherical camera; OrbitControls only pans and zooms
 orbit.enablePan=true;
 orbit.zoomToCursor=!inspect;
 orbit.enableDamping=!inspect;
 orbit.minPolarAngle=.015;orbit.maxPolarAngle=Math.PI-.015;
 orbit.screenSpacePanning=true;
 if(inspect){
  camInspect.position.copy(inspectViewState.position);camInspect.up.set(0,1,0);
  orbit.target.copy(inspectViewState.target);
  orbit.minDistance=.12;orbit.maxDistance=12;
  renderer.domElement.style.touchAction='none';
 }else{
  camTop.position.copy(topViewState.position);camTop.zoom=topViewState.zoom;camTop.updateProjectionMatrix();
  orbit.target.copy(topViewState.target);
  renderer.domElement.style.touchAction='none';
 }
 activeCam.lookAt(orbit.target);orbit.update();
 topBtn.classList.toggle('on',!inspect);threeBtn.classList.toggle('on',inspect);
 viewTag.textContent=inspect?'3D · TRÆK SOM EN BOLD · HØJRE: FLYT · HJUL: ZOOM':'SET OVENFRA · ORTOGRAFISK';
 resize();
}
topBtn.addEventListener('click',()=>switchCamera('top'));
threeBtn.addEventListener('click',()=>switchCamera('3d'));
// V4.12: direct virtual-trackball camera rotation around the RECORD, not scene origin.
// Horizontal movement yaws around world up; vertical movement pitches around camera right.
// No polar clamp, so a drag can go freely over the top of the model.
// V4.13: stable spherical orbit, no roll and no quaternion pole flipping.
let trackPointer=null;
const trackCanvas=renderer.domElement;
trackCanvas.addEventListener('pointerdown',e=>{
 if(!inspect||e.button!==0||trackPointer!==null)return;
 const spherical=new THREE.Spherical().setFromVector3(camInspect.position.clone().sub(orbit.target));
 trackPointer={id:e.pointerId,x:e.clientX,y:e.clientY,theta:spherical.theta,phi:spherical.phi,radius:spherical.radius};
 trackCanvas.setPointerCapture(e.pointerId);
});
trackCanvas.addEventListener('pointermove',e=>{
 if(!inspect||!trackPointer||e.pointerId!==trackPointer.id)return;
 const dx=e.clientX-trackPointer.x,dy=e.clientY-trackPointer.y;
 trackPointer.x=e.clientX;trackPointer.y=e.clientY;
 trackPointer.theta-=dx*.006;
 trackPointer.phi=THREE.MathUtils.clamp(trackPointer.phi-dy*.006,.025,Math.PI-.025);
 const spherical=new THREE.Spherical(trackPointer.radius,trackPointer.phi,trackPointer.theta);
 camInspect.position.copy(orbit.target).add(new THREE.Vector3().setFromSpherical(spherical));
 camInspect.up.set(0,1,0);camInspect.lookAt(orbit.target);
});
function endTrackPointer(e){
 if(trackPointer&&e.pointerId===trackPointer.id){
  if(trackCanvas.hasPointerCapture(e.pointerId))trackCanvas.releasePointerCapture(e.pointerId);
  trackPointer=null;saveCurrentView();
 }
}
trackCanvas.addEventListener('pointerup',endTrackPointer);
trackCanvas.addEventListener('pointercancel',endTrackPointer);
renderer.domElement.addEventListener('dblclick',event=>{
 if(!inspect)return;
 const rect=renderer.domElement.getBoundingClientRect();
 pointerNDC.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height*2-1));
 raycaster.setFromCamera(pointerNDC,camInspect);
 const hits=raycaster.intersectObjects(scene.children,true).filter(hit=>
  hit.object.visible&&hit.object.type==='Mesh'&&
  !hit.object.name.includes('LIGHT')&&
  hit.object.material?.depthTest!==false&&hit.distance>.01
 );
 if(!hits.length)return;
 const focus=hits[0].point;
 const offset=camInspect.position.clone().sub(orbit.target);
 orbit.target.copy(focus);
 camInspect.position.copy(focus).add(offset);
 orbit.update();
 saveCurrentView();
});
drawTracks();

const bumpInput=$('#bumpInput'), bumpSlider=$('#bumpStrength'), bumpValue=$('#bumpValue'), bumpStatus=$('#bumpStatus');
const contrastSlider=$('#bumpContrast'),contrastValue=$('#contrastValue'),toggle=$('#bumpToggle');
let originalPixels=null,sourceSize=null;
function applyBumpSettings(){
 const scale=Number(bumpSlider.value);
 bumpValue.textContent=scale.toFixed(3);
 contrastValue.textContent=Number(contrastSlider.value).toFixed(2)+'×';
 if(vinylMaterial)vinylMaterial.bumpScale=toggle.checked?scale:0;
}
function updateBumpTexture(){
 if(!originalPixels||!sourceSize)return;
 const {w,h,min,max}=sourceSize;
 const contrast=Number(contrastSlider.value);
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const img=ctx.createImageData(w,h);
 const pixels=img.data;
 const range=Math.max(1,max-min);
 // Original grayscale values are often only 0..17. Expand their
 // dynamic range for an explicit visual diagnostic, without changing the source file.
 const gain=contrast===1?1:contrast;
 for(let i=0;i<pixels.length;i+=4){
   const raw=originalPixels[i];
   const value=contrast===1?raw:Math.min(255,Math.max(0,Math.round((raw-min)*255/range*gain)));
   pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=255;
 }
 ctx.putImageData(img,0,0);
 const tx=new THREE.CanvasTexture(canvas);
 tx.colorSpace=THREE.NoColorSpace;
 tx.wrapS=THREE.ClampToEdgeWrapping;tx.wrapT=THREE.ClampToEdgeWrapping;
 tx.minFilter=THREE.LinearMipmapLinearFilter;tx.magFilter=THREE.LinearFilter;
 tx.generateMipmaps=true;tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 if(!vinylMaterial)throw Error('3D-modellen er ikke klar endnu');
 const previous=currentBump;currentBump=tx;
 vinylMaterial.bumpMap=tx;vinylMaterial.needsUpdate=true;
 applyBumpSettings();previous?.dispose();
 bumpStatus.textContent='Bumpmap AKTIV · '+sourceSize.name+' · '+sourceSize.originalW+'×'+sourceSize.originalH+' → '+w+'×'+h+' · originalt gråområde '+min+'–'+max+'/255 · kontrast '+contrast+'×. Originalfilen er uændret.';
}
bumpSlider.addEventListener('input',applyBumpSettings);
toggle.addEventListener('change',applyBumpSettings);
contrastSlider.addEventListener('input',()=>{contrastValue.textContent=contrastSlider.value+'×';if(originalPixels)updateBumpTexture();});
bumpInput.addEventListener('change',async()=>{
 const file=bumpInput.files?.[0];if(!file)return;
 bumpStatus.textContent='Indlæser '+file.name+' …';
 try{
  if(!vinylMaterial)throw Error('Vent til 3D-modellen er indlæst');
  const bitmap=await createImageBitmap(file);
  const originalW=bitmap.width,originalH=bitmap.height;
  const maxSide=2048,ratio=Math.min(1,maxSide/Math.max(originalW,originalH));
  const w=Math.round(originalW*ratio),h=Math.round(originalH*ratio);
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:false});
  ctx.drawImage(bitmap,0,0,w,h);bitmap.close();
  const data=ctx.getImageData(0,0,w,h);
  let min=255,max=0;
  // Sample all red-channel values; source is a grayscale PNG.
  for(let i=0;i<data.data.length;i+=4){const v=data.data[i];if(v<min)min=v;if(v>max)max=v;}
  originalPixels=data.data;sourceSize={w,h,min,max,name:file.name,originalW,originalH};
  updateBumpTexture();
 }catch(err){console.error(err);bumpStatus.textContent='FEJL: '+err.message;}
});
applyBumpSettings();


// Strobe calibration: local coordinates relative to the record pivot.
// Position is deliberately adjustable until the model's actual lamp center is measured.
const strobeState={x:-.65,z:.30,diameter:.20,opacity:.65};
function applyStrobe(){
 if(!strobeGlow)return;
 strobeGlow.position.x=strobeState.x;strobeGlow.position.z=strobeState.z;
 strobeGlow.scale.setScalar(strobeState.diameter/.31);
 strobeGlow.material.opacity=strobeState.opacity;
}
for(const [key,min,max] of [['x',-.9,.9],['z',-.9,.9],['diameter',.04,.5],['opacity',0,1]]){
 const input=$('#strobe'+key);
 input.addEventListener('input',()=>{
  strobeState[key]=Number(input.value);
  $('#strobe'+key+'Value').textContent=strobeState[key].toFixed(2);
  applyStrobe();
 });
}
$('#cameraReset').addEventListener('click',()=>{
 inspectViewState.position.copy(inspectHomePosition);
 inspectViewState.target.copy(inspectHomeTarget);
 if(inspect){
  camInspect.position.copy(inspectHomePosition);orbit.target.copy(inspectHomeTarget);
  camInspect.lookAt(orbit.target);orbit.update();
 }else switchCamera('3d');
});
// V4.4: independent light rigs and vinyl material controls.
const rigKeys=['angle','azimuth','orientation','distance','size','intensity','hue','highlightRadius','highlightHardness','highlightIntensity'];
const materialDefaults={roughness:.045,metalness:0,clearcoat:1,clearcoatRoughness:.025};
const materialState={...materialDefaults};
function updateVinylMaterial(){
 if(!vinylMaterial)return;
 Object.assign(vinylMaterial,materialState);
}
function renderLabControls(){
 labState.rigs.forEach((state,index)=>{
  const prefix='lab'+(index+1);
  rigKeys.forEach(key=>{
   const input=$('#'+prefix+key),output=$('#'+prefix+key+'Value');
   input.value=state[key];output.textContent=state[key]+(['angle','azimuth','hue','orientation'].includes(key)?'°':key==='distance'?' m':'%');
  });
  for(const key of ['white','marker','enabled'])$('#'+prefix+key).checked=state[key];
  $('#'+prefix+'Swatch').style.backgroundColor=state.white?'#fff':'hsl('+state.hue+' 100% 50%)';
 });
 $('#labOverlays').checked=labState.overlays;
 $('#labSymmetry').checked=labState.symmetry;
 for(const [key,value] of Object.entries(materialState)){
  $('#mat'+key).value=value;
  $('#mat'+key+'Value').textContent=value.toFixed(2);
 }
 updateLightLab();updateVinylMaterial();
}
labState.rigs.forEach((state,index)=>{
 const prefix='lab'+(index+1);
 rigKeys.forEach(key=>$('#'+prefix+key).addEventListener('input',e=>{
  state[key]=Number(e.target.value);
  if(labState.symmetry&&key!=='hue'){
   const other=labState.rigs[1-index];
   if(key==='azimuth')other.azimuth=(state.azimuth+180)%360;
   else other[key]=state[key];
  }
  renderLabControls();
 }));
 for(const key of ['white','marker','enabled'])$('#'+prefix+key).addEventListener('change',e=>{
  state[key]=e.target.checked;
  if(labState.symmetry&&key!=='white')labState.rigs[1-index][key]=state[key];
  renderLabControls();
 });
});
$('#labSymmetry').addEventListener('change',e=>{
 labState.symmetry=e.target.checked;
 if(labState.symmetry){
  const first=labState.rigs[0],second=labState.rigs[1];
  for(const key of rigKeys)if(key!=='hue'&&key!=='azimuth')second[key]=first[key];
  second.azimuth=(first.azimuth+180)%360;
  for(const key of ['enabled','marker'])second[key]=first[key];
 }
 renderLabControls();
});
$('#labOverlays').addEventListener('change',e=>{labState.overlays=e.target.checked;updateLightLab();});
Object.keys(materialDefaults).forEach(key=>$('#mat'+key).addEventListener('input',e=>{materialState[key]=Number(e.target.value);renderLabControls();}));
$('#matReset').addEventListener('click',()=>{Object.assign(materialState,materialDefaults);renderLabControls();});
$('#labReset').addEventListener('click',()=>{
 labState.rigs=[defaultRig(0),defaultRig(180)];
 // Event listeners retain references to rig objects: update their properties in place.
 labState.rigs.forEach((v,i)=>Object.assign(rigObjects[i],v));
 labState.rigs=rigObjects;labState.overlays=false;labState.symmetry=false;
 Object.assign(materialState,materialDefaults);
 renderLabControls();$('#labStatus').textContent='Lys og vinylmateriale nulstillet.';
});
const rigObjects=labState.rigs;
const presetKey='virtual1210-light-lab-v48';
function snapshotLab(){return {rigs:labState.rigs.map(r=>({...r})),overlays:labState.overlays,symmetry:labState.symmetry,material:{...materialState},bump:{strength:Number(bumpSlider.value),contrast:Number(contrastSlider.value),enabled:toggle.checked}};}
function restoreLab(stored){
 if(Array.isArray(stored.rigs))stored.rigs.slice(0,2).forEach((saved,i)=>{
  for(const key of rigKeys)if(Number.isFinite(saved[key])){
   const input=$('#lab'+(i+1)+key);
   labState.rigs[i][key]=THREE.MathUtils.clamp(saved[key],Number(input.min),Number(input.max));
  }
  for(const key of ['white','marker','enabled'])if(typeof saved[key]==='boolean')labState.rigs[i][key]=saved[key];
 });
 if(typeof stored.overlays==='boolean')labState.overlays=stored.overlays;
 if(typeof stored.symmetry==='boolean')labState.symmetry=stored.symmetry;
 if(stored.material)for(const key of Object.keys(materialDefaults))if(Number.isFinite(stored.material[key]))materialState[key]=THREE.MathUtils.clamp(stored.material[key],0,1);
 if(stored.bump){
  if(Number.isFinite(stored.bump.strength))bumpSlider.value=stored.bump.strength;
  if(Number.isFinite(stored.bump.contrast))contrastSlider.value=stored.bump.contrast;
  if(typeof stored.bump.enabled==='boolean')toggle.checked=stored.bump.enabled;
  if(originalPixels)updateBumpTexture();applyBumpSettings();
 }
 renderLabControls();
}
for(let n=1;n<=3;n++){
 const key=presetKey+'-setting-'+n;
 $('#setting'+n+'Save').addEventListener('click',()=>{
  try{localStorage.setItem(key,JSON.stringify(snapshotLab()));$('#labStatus').textContent='Setting '+n+' gemt (inkl. bump-indstillinger).';}
  catch(err){$('#labStatus').textContent='Kunne ikke gemme: '+err.message;}
 });
 $('#setting'+n+'Load').addEventListener('click',()=>{
  try{const raw=localStorage.getItem(key);if(!raw){$('#labStatus').textContent='Setting '+n+' er tom.';return;}restoreLab(JSON.parse(raw));$('#labStatus').textContent='Setting '+n+' indlæst.';}
  catch(err){$('#labStatus').textContent='Kunne ikke hente: '+err.message;}
 });
}
$('#labCollapse').addEventListener('click',()=>{
 const panel=$('#labPanelBody');const collapsed=panel.hidden=!panel.hidden;
 $('#labCollapse').textContent=collapsed?'Vis Light Lab':'Skjul Light Lab';
});
$('#labSave').addEventListener('click',()=>{
 try{localStorage.setItem(presetKey,JSON.stringify({rigs:labState.rigs,overlays:labState.overlays,symmetry:labState.symmetry,material:materialState}));$('#labStatus').textContent='Begge lys og vinylmaterialet gemt i denne browser.';}
 catch(err){$('#labStatus').textContent='Kunne ikke gemme: '+err.message;}
});
$('#labLoad').addEventListener('click',()=>{
 try{
  const raw=localStorage.getItem(presetKey);
  if(!raw){$('#labStatus').textContent='Ingen gemte indstillinger i denne browser.';return;}
  const stored=JSON.parse(raw);
  if(Array.isArray(stored.rigs))stored.rigs.slice(0,2).forEach((saved,i)=>{
   for(const key of rigKeys)if(Number.isFinite(saved[key])){
    const input=$('#lab'+(i+1)+key);
    labState.rigs[i][key]=THREE.MathUtils.clamp(saved[key],Number(input.min),Number(input.max));
   }
   for(const key of ['white','marker','enabled'])if(typeof saved[key]==='boolean')labState.rigs[i][key]=saved[key];
  });
  if(typeof stored.overlays==='boolean')labState.overlays=stored.overlays;
  if(stored.material)for(const key of Object.keys(materialDefaults))if(Number.isFinite(stored.material[key]))materialState[key]=THREE.MathUtils.clamp(stored.material[key],0,1);
  renderLabControls();$('#labStatus').textContent='Begge lys og vinylmaterialet indlæst.';
 }catch(err){$('#labStatus').textContent='Kunne ikke indlæse: '+err.message;}
});
renderLabControls();

// V4.11: user-provided equirectangular club PNG -> physically prefiltered environment.
const clubFile=$('#clubEnvFile'),clubToggle=$('#clubEnvEnabled'),clubStrength=$('#clubEnvIntensity');
const clubStatus=$('#clubEnvStatus');
clubToggle.addEventListener('change',()=>{
 clubEnvironmentEnabled=clubToggle.checked;
 applyEnvironment();
 clubStatus.textContent=clubEnvironmentEnabled&&!clubEnvironment?'Vælg først PNG-filen.':clubEnvironmentEnabled?'Klubmiljø aktivt.':'Tidligere Light Lab-miljø aktivt.';
});
clubStrength.addEventListener('input',()=>{
 clubEnvironmentIntensity=Number(clubStrength.value);
 $('#clubEnvIntensityValue').textContent=clubEnvironmentIntensity.toFixed(2)+'×';
 applyEnvironment();
});
clubFile.addEventListener('change',()=>{
 const file=clubFile.files?.[0];if(!file)return;
 if(!file.type.startsWith('image/')){clubStatus.textContent='Vælg en PNG- eller JPG-fil.';return;}
 const url=URL.createObjectURL(file);
 new THREE.TextureLoader().load(url,texture=>{
  URL.revokeObjectURL(url);
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.colorSpace=THREE.SRGBColorSpace;
  try{
   const result=pmrem.fromEquirectangular(texture);
   texture.dispose();
   const old=clubEnvironment;clubEnvironment=result.texture;
   clubEnvironmentEnabled=true;clubToggle.checked=true;
   applyEnvironment();if(old)old.dispose();
   clubStatus.textContent='Klubmiljø indlæst: '+file.name+' · '+clubEnvironment.image?.width+' px (PMREM).';
  }catch(err){texture.dispose();clubStatus.textContent='Fejl i env-map: '+err.message;}
 },undefined,err=>{URL.revokeObjectURL(url);clubStatus.textContent='Kunne ikke indlæse billedet.';});
});

// Read-only diagnostics for the private automated test.
// Real geometry is inspected here rather than inferred from a timer or screenshot.
window.__forstInspectMechanics=()=>({
  loaded: interactiveReady,
  playing: isPlaying,
  mode: isDemo?'demo':'audio',
  recordRevolutions: -totalRotation/TWO_PI,
  recordAngle: platterPivot?.rotation.y ?? null,
  armAngle: armPivot?.rotation.y ?? null,
  trackSeconds: isDemo?demoElapsed:(audio.currentTime||0),
  camera: inspect?'3d':'top'
});

function animate(now){
 requestAnimationFrame(animate);
 const dt=Math.max(0,(now-lastFrame)/1000);lastFrame=now;
 if(interactiveReady){updateGraphics(dt);if(!trackPointer)orbit.update();renderer.render(scene,activeCam)}
}
requestAnimationFrame(animate);
