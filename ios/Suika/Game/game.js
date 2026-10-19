import * as THREE from './vendor/three.module.min.js';
import { FRUITS, Run, difficulty, fruitParty, segmentDistanceSquared, sweptHit, seededRandom } from './core.js';
import { createFruitLibrary } from './materials.js';
import { Sound } from './audio.js';
import { RunRecorder } from './recording.js';
import { showRecords, bindRecords } from './records-view.js';

const $ = id => document.getElementById(id);
const el = Object.fromEntries(['app','scene','effects','home','home-footer','fruit-caption','hud','pause','score','multiplier','lives','timer','level-label','level-progress','streak','streak-wrap','streak-fill','combo','combo-kicker','combo-title','combo-sub','toast','game-hint','modal-backdrop','loading','error','sound','volume','gentle','slowmo-setting'].map(id => [id, $(id)]));
const run = new Run(), sound = new Sound();
const recorder = new RunRecorder(()=>({score:run.score,durationSeconds:run.time,sliced:run.sliced,missed:run.missed,bombs:run.bombs,perfects:run.perfects,bestCombo:run.bestCombo,maxStreak:run.maxStreak,level:difficulty(run.time).level,lives:run.lives}),()=>setTimeout(()=>toast('记录保存失败，请检查磁盘空间或浏览器存储权限',6),0));
let recordClock=0,recordsReturnMode='home';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let settings = { volume: 65, muted: false, gentle: reduceMotion, slowmo: !reduceMotion };
let best = 0;
try { best = Number(localStorage.getItem('suika.best.v1')) || 0; settings = { ...settings, ...JSON.parse(localStorage.getItem('suika.settings.v1') || '{}') }; } catch {}
const save = () => { try { localStorage.setItem('suika.best.v1', String(best)); localStorage.setItem('suika.settings.v1', JSON.stringify(settings)); } catch {} };
let renderer, scene, camera, library, width = innerWidth, height = innerHeight, worldW, mobile;
const WORLD_H = 10.5, GRAVITY = 10.2;
const fruits = [], halves = [], sparks = [], floating = [], drops = [], events = [];
const hero = new THREE.Group(), gameRoot = new THREE.Group();
let mode = 'home', modal = null, returnMode = 'home', frame = 0, realTime = 0, nextWave = .85, slowUntil = 0, nextSlow = 0, shake = 0, toastUntil = 0, lastLevel = 1, restNotice = false, pointer = { active: false, x: 0, y: 0, t: 0, world: null }, swipeId = 0, pointerId = null;
let trail = [], lastMoveTime = -1, lastCombo = 0, ready = false, fpsSamples = [], previousFocus = null;
let partyPhase='idle',partyNextShot=0,partyShots=0,partySliced=0;
const ctx = el.effects.getContext('2d', { alpha: true });
const rng = new URLSearchParams(location.search).has('qa') ? seededRandom(1729) : Math.random;
const rand = (a,b) => a + rng() * (b-a), choose = arr => arr[Math.floor(rng() * arr.length)];
const fmtTime = s => `${Math.floor(s / 60).toString().padStart(2,'0')}:${Math.floor(s % 60).toString().padStart(2,'0')}`;
const worldToScreen = (x,y) => ({ x:(x/worldW+.5)*width, y:(.5-y/WORLD_H)*height });
const screenToWorld = (x,y) => ({ x:(x/width-.5)*worldW, y:(.5-y/height)*WORLD_H });

function applySettings() {
  settings.volume = Math.max(0, Math.min(100, Number(settings.volume) || 0));
  sound.setVolume(settings.volume/100); sound.mute(settings.muted);
  el.sound.classList.toggle('off', settings.muted);
  el.sound.setAttribute('aria-label', settings.muted ? '开启声音' : '关闭声音');
  el.sound.setAttribute('aria-pressed', String(!settings.muted));
  el.volume.value = settings.volume; el.gentle.checked = settings.gentle; el['slowmo-setting'].checked = settings.slowmo;
  el.app.classList.toggle('gentle', settings.gentle); save();
}
function init() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas: el.scene, antialias: true, alpha: true, powerPreference:'high-performance' });
    renderer.setClearColor(0x000000,0); renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    scene = new THREE.Scene(); camera = new THREE.OrthographicCamera(-8,8,5.25,-5.25,.1,80); camera.position.set(0,0,20); camera.lookAt(0,0,0);
    scene.add(new THREE.HemisphereLight(0xfff4d4,0x476847,2.35));
    const key = new THREE.DirectionalLight(0xfff2d8,3.6); key.position.set(-4,7,9); scene.add(key);
    const rim = new THREE.DirectionalLight(0xd9efc2,2.1); rim.position.set(5,3,-4); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff,.8); fill.position.set(2,-3,5); scene.add(fill);
    library = createFruitLibrary(); scene.add(hero,gameRoot); setupHero(); resize();
    applySettings(); $('home-best').textContent = best.toString().padStart(4,'0');
    el.loading.classList.add('done'); setTimeout(() => el.loading.classList.add('hidden'),550);
    ready = true; renderer.setAnimationLoop(loop);
  } catch (error) { fail(error); }
}
function fail(error) { console.error(error); el.loading.classList.add('hidden'); el.error.classList.remove('hidden'); $('error-message').textContent = window.suikaIOS?'3D 画面暂时不可用，请重新打开游戏并确认 iOS 已更新。':window.suikaMobile?'3D 画面暂时不可用，请更新手机的系统 WebView 后重试。':'3D 画面启动失败。请在 Edge / Chrome 中开启硬件加速，并通过游戏启动器或网页链接打开。'; }
function setupHero() {
  const melon = library.watermelon.half(0); melon.name='hero-melon'; melon.scale.set(1.9,1.64,1.64); melon.rotation.set(.45,-.35,-.25); hero.add(melon);
  const orange = library.orange.whole(); orange.name='hero-orange'; orange.scale.setScalar(.77); orange.rotation.set(.3,.2,-.25); hero.add(orange);
  const kiwi = library.kiwi.half(0); kiwi.name='hero-kiwi'; kiwi.scale.set(.73,.81,.73); kiwi.rotation.set(-.4,.35,.2); hero.add(kiwi);
  const back = library.watermelon.whole(); back.name='hero-back'; back.scale.set(1.05,.92,.92); back.rotation.set(.1,.2,.5); hero.add(back);
}
function positionHero(time) {
  const bob = settings.gentle ? 0 : Math.sin(time*.7)*.10;
  const melon = hero.children[0], orange = hero.children[1], kiwi = hero.children[2], back = hero.children[3];
  if (mobile) {
    melon.position.set(.4,2.05+bob,0); melon.scale.set(1.35,1.17,1.17);
    orange.position.set(1.63,3.18-bob*.5,-.8); orange.scale.setScalar(.53);
    kiwi.position.set(-1.1,1.2-bob,1); kiwi.scale.set(.53,.59,.53);
    back.position.set(-1.28,2.9+bob,-2); back.scale.set(.68,.60,.60);
  } else {
    const x = worldW*.205;
    melon.position.set(x,.45+bob,.3); melon.scale.set(1.9,1.64,1.64);
    orange.position.set(x+1.68,2.1-bob*.7,-1.3); orange.scale.setScalar(.78);
    kiwi.position.set(x-1.72,-1.2-bob,1); kiwi.scale.set(.72,.8,.72);
    back.position.set(x-1.63,1.68+bob,-2.4); back.scale.set(1.05,.92,.92);
  }
  if (!settings.gentle) { melon.rotation.y=-.35+Math.sin(time*.23)*.10; orange.rotation.y=time*.15; kiwi.rotation.z=.2+Math.sin(time*.3)*.07; back.rotation.y=time*.07; }
}
function resize() {
  width = innerWidth; height = innerHeight; mobile = width <= 760; worldW = WORLD_H*width/height;
  if (!renderer) return;
  renderer.setSize(width,height); camera.left = -worldW/2; camera.right=worldW/2; camera.updateProjectionMatrix();
  const dpr=Math.min(devicePixelRatio,2); el.effects.width=Math.round(width*dpr); el.effects.height=Math.round(height*dpr); ctx.setTransform(dpr,0,0,dpr,0,0);
  // A resize changes the world mapping; never join points from two different viewports.
  releasePointer(); trail=[];
  if (mode==='playing') pauseGame();
  positionHero(realTime);
}
function clearGame() {
  for (const f of fruits) gameRoot.remove(f.mesh);
  for (const h of halves) gameRoot.remove(h.mesh);
  fruits.length=halves.length=sparks.length=floating.length=drops.length=events.length=0;
  trail=[]; slowUntil=0; shake=0; releasePointer();
  partyPhase='idle';partyNextShot=0;partyShots=0;partySliced=0;el.app.classList.remove('party-active');$('party-banner').classList.add('hidden');
}
function startGame() {
  if (!ready) return;
  archiveRun('abandoned','restart'); sound.unlock(); closeModal(false); clearGame(); run.reset(); mode='playing'; nextWave=.8; lastLevel=1; nextSlow=0; lastCombo=0; restNotice=false;recordClock=0;recorder.begin();
  hero.visible=false; setScreen(true); updateHUD(); sound.start();
  toast('划过水果，切开你的第一刀',2.8); el['game-hint'].style.opacity='1'; el.scene.tabIndex=0; el.scene.focus({preventScroll:true});
}
function setScreen(playing) {
  ['home','home-footer','fruit-caption'].forEach(id=>el[id].classList.toggle('hidden',playing));
  ['hud','pause','streak-wrap','game-hint'].forEach(id=>el[id].classList.toggle('hidden',!playing));
  el.app.classList.toggle('game-mode',playing); el.app.classList.toggle('menu-mode',!playing);
}
function goHome() { archiveRun('abandoned','return_home');closeModal(false); mode='home'; clearGame(); hero.visible=true; setScreen(false); $('home-best').textContent=best.toString().padStart(4,'0'); el.combo.classList.remove('show'); el.toast.classList.remove('visible'); }
function pauseGame() { if (mode!=='playing') return; mode='paused'; releasePointer(); trail=[];recorder.checkpoint(); openModal('pause-modal'); }
function resumeGame() { if (mode!=='paused') return; closeModal(false); mode='playing'; trail=[]; el.scene.focus({preventScroll:true}); }
function openModal(id) {
  if (!modal) previousFocus=document.activeElement;
  document.querySelectorAll('.modal').forEach(m=>m.classList.add('hidden')); $(id).classList.remove('hidden'); el['modal-backdrop'].classList.remove('hidden'); modal=id;
  requestAnimationFrame(()=>$(id).querySelector('button,input')?.focus());
}
function closeModal(restore=true) { el['modal-backdrop'].classList.add('hidden'); document.querySelectorAll('.modal').forEach(m=>m.classList.add('hidden')); modal=null; if(restore)previousFocus?.focus?.(); }
function settingsOpen() { returnMode=mode; if (mode==='playing') { mode='paused'; releasePointer(); } openModal('settings-modal'); }
function settingsClose() { closeModal(); if(returnMode==='playing'){mode='playing';el.scene.focus({preventScroll:true});} else if(returnMode==='paused')openModal('pause-modal'); else if(returnMode==='over')openModal('result-modal'); }
function toast(text,duration=2) { el.toast.textContent=text; el.toast.classList.add('visible'); toastUntil=realTime+duration; }
function archiveRun(status,reason){const record=recorder.finish(status,reason);if(record){best=Math.max(best,record.score);save();}return record;}
function finish() {
  recorder.finish('completed','lives_depleted');
  mode='over'; releasePointer(); slowUntil=0; const record=run.score>best; best=Math.max(best,run.score); save();
  el.app.classList.remove('party-active');$('party-banner').classList.add('hidden');
  $('result-kicker').textContent=record?'A NEW PERSONAL BEST':'FRESHLY SLICED'; $('result-title').textContent=record?'新鲜纪录。':run.sliced>=25?'好刀法。':'再来一刀。';
  $('final-score').textContent=run.score; $('final-fruits').textContent=run.sliced; $('final-combo').textContent=`${run.bestCombo} 连斩`; $('final-time').textContent=fmtTime(run.time);
  $('result-detail').textContent=`完美西瓜斩 ${run.perfects} 次 · 漏果 ${run.missed} 次 · 触碰炸弹 ${run.bombs} 次`;
  el.combo.classList.remove('show'); openModal('result-modal');
}
async function recordsOpen(){recordsReturnMode=mode;if(mode==='playing'){mode='paused';releasePointer();trail=[];}await recorder.checkpoint();openModal('records-modal');await showRecords(recorder);}
function recordsClose(){closeModal();if(recordsReturnMode==='playing'){mode='playing';el.scene.focus({preventScroll:true});}else if(recordsReturnMode==='paused')openModal('pause-modal');else if(recordsReturnMode==='over')openModal('result-modal');}
function updateHUD() {
  el.score.textContent=run.score; el.multiplier.textContent=`×${Math.min(4,1+Math.floor(run.streak/5))}`;
  const diff=difficulty(run.time); const names=['热身','渐入佳境','刀锋起舞','果雨来袭','保持节奏','眼疾手快','锋芒毕露','全力以赴','极限鲜切'];
  el['level-label'].textContent=`第 ${diff.level} 波 · ${names[diff.level-1]}`;
  el['level-progress'].style.width=diff.level===9?'100%':`${run.time%20/20*100}%`;
  el.timer.textContent=fmtTime(run.time); el.streak.textContent=run.streak;
  el['streak-fill'].style.width=`${Math.max(0,1-(run.time-run.lastSlice)/1.2)*100}%`;
  const party=fruitParty(run.time),show=mode==='playing'||mode==='paused';
  $('party-banner').classList.toggle('hidden',!show||party.phase==='idle');
  if(show&&party.phase!=='idle'){
    $('party-title').textContent=party.phase==='warning'?`水果派对 · ${Math.ceil(party.remaining)} 秒后开启`:`水果派对 · ${Math.ceil(party.remaining)} 秒`;
    $('party-detail').textContent=party.phase==='warning'?'准备好你的刀光':'无炸弹 · 派对果漏掉不扣心';
    $('party-progress').style.width=(party.phase==='active'?party.remaining/7:(3-party.remaining)/3)*100+'%';
  }
  [...el.lives.children].forEach((e,i)=>e.classList.toggle('lost',i>=run.lives)); el.lives.setAttribute('aria-label',`剩余生命 ${run.lives}`);
}
const bombGeometry = new THREE.SphereGeometry(1,28,20);
const bombMaterial = new THREE.MeshStandardMaterial({ color:0x222a29,roughness:.29,metalness:.65 });
const fuseMaterial = new THREE.MeshStandardMaterial({ color:0xb99a63,roughness:.8 });
function bombMesh() {
  const g=new THREE.Group(),body=new THREE.Mesh(bombGeometry,bombMaterial); g.add(body);
  const band=new THREE.Mesh(new THREE.TorusGeometry(.98,.018,5,40),fuseMaterial); band.rotation.x=Math.PI/2; g.add(band);
  const fuse=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.48,6),fuseMaterial); fuse.position.set(.15,1.1,0); fuse.rotation.z=-.4; g.add(fuse);
  const ember=new THREE.Mesh(new THREE.SphereGeometry(.11,8,6),new THREE.MeshBasicMaterial({ color:0xffc46e })); ember.position.set(.24,1.32,0); g.add(ember);
  return g;
}
const sharedBomb=bombMesh();
function spawnFruit(type,options={}) {
  const isBomb=type==='bomb',config=isBomb?{radius:.47,scale:[1,1,1]}:FRUITS[type];
  const mesh=isBomb?sharedBomb.clone():library[type].whole();
  const radius=config.radius, margin=Math.min(worldW*.26,worldW/2-radius-.12);
  mesh.scale.set(config.scale[0]*radius,config.scale[1]*radius,config.scale[2]*radius);
  mesh.position.set(options.x??rand(-margin,margin),options.y??(-WORLD_H/2-radius-.1),0);
  mesh.rotation.set(rand(-.5,.5),rand(-Math.PI,Math.PI),rand(-.8,.8));
  const d=difficulty(run.time), targetX=options.targetX??rand(-worldW*.19,worldW*.19);
  const vy=options.vy??rand(10.7,12.9)*d.speed,gravity=GRAVITY*d.speed*d.speed;
  const vx=options.vx??(targetX-mesh.position.x)/(vy/gravity);
  const fruit={type,isBomb,party:Boolean(options.party),mesh,radius,vx,vy,gravity,rot:[rand(-1,1),rand(-1.4,1.4),rand(-1,1)],old:{x:mesh.position.x,y:mesh.position.y},born:run.time,entered:options.y!==undefined};
  fruits.push(fruit); gameRoot.add(mesh); return fruit;
}
function spawnWave() {
  const d=difficulty(run.time), count=Math.min(worldW<4.4?2:mobile?3:5,run.time<8?2:d.count+(rng()>.7?1:0));
  const availableW=Math.max(.4,Math.min(worldW*.55,6));
  const spacing=Math.min(1.35,availableW/Math.max(1,count-1));
  const centerLimit=Math.max(0,worldW/2-.82-spacing*(count-1)/2),center=rand(-Math.min(worldW*.1,centerLimit),Math.min(worldW*.1,centerLimit)),drift=rand(-.10,.10);
  let bombIndex=run.time>15&&rng()<d.bombChance?(rng()<.5?0:count-1):-1;
  // Keep a clear lane around hazards; the blade can be lifted between fruit groups.
  for(let i=0;i<count;i++) {
    const x=center+(i-(count-1)/2)*spacing;
    const type=i===bombIndex?'bomb':choose(Object.keys(FRUITS));
    const safeX=Math.max(-worldW/2+.82,Math.min(worldW/2-.82,x));
    events.push({at:run.time+i*.08,type,x:safeX,targetX:safeX+drift,vy:rand(11.2,12.4)*d.speed});
  }
}
function damage(fruit,bomb=false) {
  if(mode!=='playing'||run.finished)return;
  const over=run.damage(bomb); updateHUD();
  if(bomb){sound.bomb(); shake=settings.gentle?0:.14; toast('碰到炸弹了 · 生命 −1',1.5);}
  else {sound.miss(); floatingText(fruit.mesh.position.x,Math.max(-4.3,fruit.mesh.position.y),'漏果 −1','#e5a08a',.9);}
  if(!settings.gentle){$('damage-flash').classList.remove('flash'); void $('damage-flash').offsetWidth; $('damage-flash').classList.add('flash');}
  if(over) finish();
}
function updatePhysics(dt,realDt) {
  run.tick(realDt); const d=difficulty(run.time);
  const party=fruitParty(run.time);
  if(party.phase!==partyPhase){
    if(party.phase==='warning'){toast('水果派对即将开启 · 准备连斩',2);sound.tone(660,.16,.08);}
    if(party.phase==='active'){
      partyNextShot=run.time;partyShots=0;partySliced=0;events.length=0;
      // Clear hazards and grant existing fruit the same miss protection as party fruit.
      for(let i=fruits.length-1;i>=0;i--){if(fruits[i].isBomb){gameRoot.remove(fruits[i].mesh);fruits.splice(i,1);}else fruits[i].party=true;}
      toast('水果派对！尽情连斩，漏果不扣心',2.5);sound.combo(5);
    }
    if(partyPhase==='active'&&party.phase!=='active'){nextWave=run.time+2;toast(`派对结束 · 切中 ${partySliced} 果 · 2 秒后恢复普通波次`,2.5);}
    partyPhase=party.phase;el.app.classList.toggle('party-active',party.phase==='active');
  }
  if(d.level!==lastLevel){lastLevel=d.level;if(party.phase!=='active'){toast(`第 ${d.level} 波 · 节奏加快`,2); sound.tone(520,.18,.08);}}
  const rest=party.phase==='active'||run.time>20&&run.time%28>24;
  if(rest&&!restNotice){if(party.phase!=='active')toast('深呼吸 · 下一波马上来',1.8);restNotice=true;}
  if(!rest)restNotice=false;
  if(run.time>=nextWave&&!rest){spawnWave();nextWave=run.time+d.interval;}
  if(party.phase==='active'&&run.time>=partyNextShot){
    const count=mobile?2:3,span=Math.max(.1,Math.min(worldW-1.7,5.2)),center=Math.sin(partyShots*.7)*span*.13;
    for(let i=0;i<count&&fruits.length<(mobile?36:54);i++){
      const x=Math.max(-worldW/2+.8,Math.min(worldW/2-.8,center+(i-(count-1)/2)*span/count));
      spawnFruit(choose(Object.keys(FRUITS)),{party:true,x,targetX:x+rand(-.12,.12),vy:rand(11.7,12.7)*d.speed});
    }
    partyShots++;partyNextShot=run.time+Math.max(.2,.28-d.level*.008);
  }
  for(let i=events.length-1;i>=0;i--)if(events[i].at<=run.time){const e=events.splice(i,1)[0];spawnFruit(e.type,e);}
  for(let i=fruits.length-1;i>=0;i--){
    const f=fruits[i]; f.old.x=f.mesh.position.x; f.old.y=f.mesh.position.y; f.vy-=f.gravity*dt;
    f.mesh.position.x+=f.vx*dt; f.mesh.position.y+=f.vy*dt;
    f.mesh.rotation.x+=f.rot[0]*dt; f.mesh.rotation.y+=f.rot[1]*dt; f.mesh.rotation.z+=f.rot[2]*dt;
    if(f.mesh.position.y>-WORLD_H/2+f.radius)f.entered=true;
    const outside=f.mesh.position.y<-WORLD_H/2-f.radius-.35&&f.vy<0;
    if(outside){gameRoot.remove(f.mesh);fruits.splice(i,1);if(!f.isBomb&&!f.party)damage(f);if(mode!=='playing')break;}
  }
  for(let i=halves.length-1;i>=0;i--){const h=halves[i];h.life-=realDt;h.vy-=GRAVITY*dt;h.mesh.position.x+=h.vx*dt;h.mesh.position.y+=h.vy*dt;h.mesh.position.z+=h.vz*dt;h.mesh.rotation.x+=h.rx*dt;h.mesh.rotation.y+=h.ry*dt;h.mesh.rotation.z+=h.rz*dt;const scale=Math.min(1,h.life/.18);h.mesh.scale.copy(h.scale).multiplyScalar(scale);if(h.life<=0||h.mesh.position.y<-8){gameRoot.remove(h.mesh);halves.splice(i,1);}}
  // A stationary held blade still meets fruit moving through its last segment, without old trails cutting new waves.
  // The path itself is tested by pointer events. A resting pointer is never a blade.
}
function floatingText(x,y,text,color,life=.8,size=23){const p=worldToScreen(x,y);floating.push({x:p.x,y:p.y,text,color,life,max:life,size});}
function burst(f,angle,bomb=false) {
  const p=worldToScreen(f.mesh.position.x,f.mesh.position.y), color=bomb?'#ffa353':FRUITS[f.type].juice;
  const count=settings.gentle?9:bomb?40:30;
  for(let i=0;i<count;i++) {const a=angle+(i%3===0?Math.PI:0)+rand(-1.8,1.8),speed=rand(70,320)*(height/850);sparks.push({x:p.x,y:p.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-60,r:rand(1.4,5),life:rand(.25,.75),max:.75,color,kind:i%4===0?'seed':'juice'});}
  if(!bomb&&!settings.gentle){for(let i=0;i<3;i++)drops.push({x:p.x+rand(-100,100),y:p.y+rand(-60,70),r:rand(6,20),life:rand(.8,1.5),color});}
  while(sparks.length>360)sparks.shift();while(drops.length>50)drops.shift();
}
function showCombo(n,perfect=false) {
  window.suikaMobile?.haptic?.();
  el.combo.classList.remove('show','perfect'); void el.combo.offsetWidth;
  if(perfect){el.combo.classList.add('perfect');el['combo-kicker'].textContent='THE PERFECT CUT';el['combo-title'].textContent='完美西瓜斩';el['combo-sub'].textContent='正中鲜甜 · 额外 +15';}
  else {el['combo-kicker'].textContent=n>=5?'ABSOLUTELY JUICY':'SLICED TO PERFECTION';el['combo-title'].textContent=n>=5?`${n} 连斩！`:'三连斩';el['combo-sub'].textContent=`一刀 ${n} 果 · 连斩奖励` ;}
  el.combo.classList.add('show');
}
function splitFruit(f,a,b,perfect,result) {
  const angle=Math.atan2(b.y-a.y,b.x-a.x), nx=-Math.sin(angle),ny=Math.cos(angle),cfg=FRUITS[f.type];
  for(let side=0;side<2;side++) {
    const mesh=library[f.type].half(side);mesh.position.copy(f.mesh.position);mesh.scale.copy(f.mesh.scale);
    // Preset fruit halves present a flesh face; split impulse follows the player's stroke.
    mesh.rotation.set(side===0?rand(.18,.45):rand(-.8,-.3),side===0?rand(-.45,-.1):rand(2.1,2.6),angle*.2+rand(-.25,.25));
    const sign=side===0?1:-1;mesh.position.x+=nx*.06*sign;mesh.position.y+=ny*.06*sign;mesh.position.z=.15+side*.05;
    gameRoot.add(mesh);halves.push({mesh,scale:mesh.scale.clone(),vx:f.vx+nx*sign*rand(1.7,2.7)/cfg.mass,vy:f.vy*.4+ny*sign*1.5+1,vz:rand(.05,.45),rx:rand(-1.8,1.8),ry:side===0?rand(-.3,.4):rand(-.8,.2),rz:sign*rand(.6,2),life:1.7});
  }
  burst(f,-angle); sound.slice(f.type,result.combo);
  while(halves.length>(mobile?72:108)){const old=halves.shift();gameRoot.remove(old.mesh);}
  floatingText(f.mesh.position.x,f.mesh.position.y+.45,`+${result.gain}`,perfect?'#ffc8c0':'#f3f5de',.85,perfect?28:22);
  if(result.combo===3||result.combo>=5&&result.combo>lastCombo){showCombo(result.combo);sound.combo(result.combo);lastCombo=result.combo;if(settings.slowmo&&realTime>nextSlow){slowUntil=realTime+.32;nextSlow=realTime+2.3;}if(!settings.gentle)shake=.025;}
  else if(perfect&&result.combo<3){showCombo(0,true);sound.tone(660,.18,.12);}
}
function checkSlice(a,b,speed) {
  if(mode!=='playing'||!pointer.active)return;
  for(let i=fruits.length-1;i>=0;i--){
    const f=fruits[i]; if(!f.entered)continue;
    const center=f.mesh.position,r=f.radius*(f.type==='watermelon'?1.03:.96);
    // Deliberate movement is required. A tiny held segment may only persist for 60 ms.
    if(!sweptHit(a,b,f.old,center,r))continue;
    gameRoot.remove(f.mesh);fruits.splice(i,1);
    if(f.isBomb){burst(f,0,true);damage(f,true);break;}
    // Evaluate the intended cut line, since contact first occurs at the skin, before the tip reaches the center.
    const len=Math.hypot(b.x-a.x,b.y-a.y)||1;
    const through={x:b.x+(b.x-a.x)/len*r*2,y:b.y+(b.y-a.y)/len*r*2};
    const perfect=f.type==='watermelon'&&speed>.12&&segmentDistanceSquared(a,through,center)<(r*.27)**2;
    const result=run.slice(f.type,swipeId,perfect);if(result){if(f.party&&partyPhase==='active')partySliced++;splitFruit(f,a,b,perfect,result);}
  }
  updateHUD();
}
function onPointerDown(e) {
  if(mode!=='playing'||e.button!==undefined&&e.button!==0||pointerId!==null)return;
  e.preventDefault();sound.unlock();pointerId=e.pointerId;el.scene.setPointerCapture?.(e.pointerId);
  pointer.active=true;pointer.x=e.clientX;pointer.y=e.clientY;pointer.world=screenToWorld(e.clientX,e.clientY);pointer.t=performance.now();swipeId++;lastCombo=0;lastMoveTime=realTime;trail=[];
  trail.push({x:e.clientX,y:e.clientY,t:realTime});
}
function onPointerMove(e) {
  if(!pointer.active||pointerId!==e.pointerId||mode!=='playing')return;e.preventDefault();
  const samples=e.getCoalescedEvents?.()||[e];
  for(const point of samples.length?samples:[e]){
    const x=point.clientX,y=point.clientY,now=point.timeStamp||performance.now(),d=Math.hypot(x-pointer.x,y-pointer.y);
    if(d<1)continue;
    // After a pause or long idle, start a new stroke; stale positions must not cut across the screen.
    if(now-pointer.t>150){swipeId++;lastCombo=0;trail=[];pointer.world=screenToWorld(x,y);pointer.x=x;pointer.y=y;pointer.t=now;}
    const b=screenToWorld(x,y),a=pointer.world,speed=d/Math.max(8,now-pointer.t);
    if(a&&d>2){checkSlice(a,b,speed);sound.whoosh(speed*4);}
    trail.push({x,y,t:realTime});if(trail.length>60)trail.shift();
    pointer.x=x;pointer.y=y;pointer.world=b;pointer.t=now;lastMoveTime=realTime;
  }
}
function releasePointer() { const id=pointerId;pointerId=null;pointer.active=false;pointer.world=null;if(id!==null)try{el.scene.releasePointerCapture?.(id);}catch{} }
function drawEffects(dt) {
  ctx.clearRect(0,0,width,height);
  const active=mode==='playing',effectDt=mode==='paused'?0:dt;
  for(let i=drops.length-1;i>=0;i--){const p=drops[i];p.life-=effectDt;if(p.life<=0){drops.splice(i,1);continue;}ctx.globalAlpha=Math.min(.07,p.life*.08);ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*.7,0,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;
  for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.life-=effectDt;if(p.life<=0){sparks.splice(i,1);continue;}p.x+=p.vx*effectDt;p.y+=p.vy*effectDt;p.vy+=470*effectDt;ctx.globalAlpha=Math.min(1,p.life/.2);ctx.fillStyle=p.kind==='seed'?'#ffe1b9':p.color;ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*(p.kind==='seed'?.45:1),Math.atan2(p.vy,p.vx),0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;
  for(let i=floating.length-1;i>=0;i--){const p=floating[i];p.life-=effectDt;if(p.life<=0){floating.splice(i,1);continue;}p.y-=35*effectDt;ctx.globalAlpha=Math.min(1,p.life/.25);ctx.font=`500 ${p.size}px "Segoe UI", "Microsoft YaHei", sans-serif`;ctx.fillStyle=p.color;ctx.textAlign='center';ctx.shadowColor='#102217';ctx.shadowBlur=8;ctx.fillText(p.text,p.x,p.y);ctx.shadowBlur=0;}
  ctx.globalAlpha=1;
  trail=trail.filter(p=>realTime-p.t<.13);
  if(active&&trail.length>1){
    ctx.lineCap='round';ctx.lineJoin='round';ctx.globalCompositeOperation='lighter';
    for(let pass=0;pass<3;pass++){
      for(let i=1;i<trail.length;i++){const a=trail[i-1],b=trail[i],age=1-(realTime-b.t)/.13,tail=i/trail.length;ctx.strokeStyle=pass===0?`rgba(177,225,115,${age*.10})`:pass===1?`rgba(215,246,175,${age*.42})`:`rgba(255,255,236,${age*.95})`;ctx.lineWidth=(pass===0?17:pass===1?6:2.4)*Math.max(.2,tail);ctx.beginPath();ctx.moveTo(a.x,a.y);if(i<trail.length-1){const next=trail[i+1];ctx.quadraticCurveTo(b.x,b.y,(b.x+next.x)/2,(b.y+next.y)/2);}else ctx.lineTo(b.x,b.y);ctx.stroke();}
    }
    ctx.globalCompositeOperation='source-over';
  }
  if(active&&pointer.active){ctx.fillStyle='#f1fcd6';ctx.beginPath();ctx.arc(pointer.x,pointer.y,2,0,Math.PI*2);ctx.fill();}
}
let lastFrame=0,hudAccumulator=0;
function loop(timestamp) {
  const dt=Math.min((timestamp-(lastFrame||timestamp))/1000,.05);lastFrame=timestamp;realTime+=dt;frame++;
  if(dt>0&&mode==='playing'){fpsSamples.push(1/dt);if(fpsSamples.length>300)fpsSamples.shift();}
  if(mode==='home'||modal==='help-modal')positionHero(realTime);
  if(mode==='playing'){
    const simDt=dt*(realTime<slowUntil?.22:1);updatePhysics(simDt,dt);
    recordClock+=dt;if(recordClock>=2){recordClock=0;recorder.checkpoint();}
    if(run.time>7)el['game-hint'].style.opacity='.2';
    hudAccumulator+=dt;if(hudAccumulator>.08){updateHUD();hudAccumulator=0;}
  }
  if(toastUntil<realTime)el.toast.classList.remove('visible');
  if(shake>0&&mode==='playing'&&!settings.gentle){camera.position.x=rand(-shake,shake);camera.position.y=rand(-shake,shake);shake=Math.max(0,shake-dt*.35);}else{camera.position.x=0;camera.position.y=0;}
  renderer.render(scene,camera);drawEffects(dt);
}

$('start').addEventListener('click',startGame);$('again').addEventListener('click',startGame);$('restart-pause').addEventListener('click',startGame);
$('back-home').addEventListener('click',goHome);$('result-home').addEventListener('click',goHome);$('resume').addEventListener('click',resumeGame);el.pause.addEventListener('click',pauseGame);
el.sound.addEventListener('click',()=>{sound.unlock();settings.muted=!settings.muted;applySettings();});$('settings').addEventListener('click',settingsOpen);$('close-settings').addEventListener('click',settingsClose);
el.volume.addEventListener('input',()=>{settings.volume=+el.volume.value;sound.unlock();applySettings();});el.gentle.addEventListener('change',()=>{settings.gentle=el.gentle.checked;applySettings();});el['slowmo-setting'].addEventListener('change',()=>{settings.slowmo=el['slowmo-setting'].checked;applySettings();});
$('howto').addEventListener('click',()=>openModal('help-modal'));$('close-help').addEventListener('click',()=>closeModal());
$('records').addEventListener('click',recordsOpen);$('result-records').addEventListener('click',recordsOpen);$('close-records').addEventListener('click',recordsClose);bindRecords(recorder);
recorder.list().then(rows=>{best=Math.max(best,...rows.map(r=>r.score),0);$('home-best').textContent=best.toString().padStart(4,'0');save();}).catch(()=>{});
window.suikaLifecycle={close:()=>archiveRun('closed','window_closed'),pause:()=>{if(mode==='playing')pauseGame();else recorder.checkpoint();},back:()=>{if(modal==='records-modal'){recordsClose();return true;}if(modal==='settings-modal'){settingsClose();return true;}if(modal==='help-modal'){closeModal();return true;}if(mode==='playing'){pauseGame();return true;}if(mode==='paused'||mode==='over'){goHome();return true;}return false;}};
window.addEventListener('pagehide',()=>archiveRun('closed','page_hidden'));
el.scene.addEventListener('pointerdown',onPointerDown,{passive:false});el.scene.addEventListener('pointermove',onPointerMove,{passive:false});el.scene.addEventListener('pointerup',releasePointer);el.scene.addEventListener('pointercancel',releasePointer);el.scene.addEventListener('lostpointercapture',releasePointer);el.scene.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('resize',resize);window.addEventListener('blur',()=>{if(mode==='playing')pauseGame();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pauseGame();});
document.addEventListener('keydown',e=>{
  if(e.code==='Tab'&&modal){const controls=[...$(modal).querySelectorAll('button,input,a[href]')].filter(e=>!e.disabled);const first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}return;}
  if(e.code==='Escape'){if(modal==='records-modal')recordsClose();else if(modal==='settings-modal')settingsClose();else if(modal==='help-modal')closeModal();else if(mode==='playing')pauseGame();else if(mode==='paused'&&modal==='pause-modal')resumeGame();return;}
  if(e.code==='Space'&&!['INPUT','BUTTON','A'].includes(document.activeElement.tagName)){e.preventDefault();if(mode==='playing')pauseGame();else if(mode==='paused'&&modal==='pause-modal')resumeGame();}
});
el.scene.addEventListener('webglcontextlost',e=>{e.preventDefault();if(mode==='playing')pauseGame();toast('图形上下文暂时中断，请重新加载游戏',60);});

// Explicit QA mode is local-only instrumentation; normal play exposes no cheat controls.
if(new URLSearchParams(location.search).has('qa'))window.__suika={
  start:startGame,pause:pauseGame,resume:resumeGame,home:goHome,
  snapshot:()=>({mode,modal,score:run.score,lives:run.lives,time:run.time,sliced:run.sliced,perfects:run.perfects,missed:run.missed,bombs:run.bombs,combo:run.bestCombo,streak:run.streak,level:difficulty(run.time).level,party:{...fruitParty(run.time),shots:partyShots,sliced:partySliced,protected:fruits.filter(f=>f.party).length},fruitCount:fruits.length,halves:halves.length,sparks:sparks.length,rendererCalls:renderer?.info.render.calls,geometries:renderer?.info.memory.geometries,textures:renderer?.info.memory.textures,fps:fpsSamples.length?fpsSamples.reduce((a,b)=>a+b,0)/fpsSamples.length:0,settings:{...settings},best}),
  fruits:()=>fruits.map(f=>({type:f.type,party:f.party,x:f.mesh.position.x,y:f.mesh.position.y,radius:f.radius,screen:worldToScreen(f.mesh.position.x,f.mesh.position.y),screenRadius:f.radius*height/WORLD_H})),
  fixture:(types=['watermelon','orange','kiwi'])=>{for(const f of fruits)gameRoot.remove(f.mesh);fruits.length=0;events.length=0;nextWave=run.time+20;return types.map((type,i)=>{const f=spawnFruit(type,{x:(i-(types.length-1)/2)*1.5,y:0,vx:0,vy:0});f.entered=true;return worldToScreen(f.mesh.position.x,f.mesh.position.y);});},
  advance:seconds=>{for(let t=0;t<seconds&&mode==='playing';t+=1/60){realTime+=1/60;updatePhysics(1/60,1/60);}updateHUD();},
  setTime:seconds=>{run.time=seconds;nextWave=seconds+.5;updateHUD();},
};
requestAnimationFrame(init);
