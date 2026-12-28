// SPDX-License-Identifier: GPL-3.0-or-later
// T-4667. Play at the actual Midway counter. Only the eye moves, so leaving
// returns the visitor to the same spot without crossing a wall or an aisle.
import {createMidwayGames} from './midway-games-1933.js';
import {gameOperatorsOpen1933, signalGameOperator1933} from './game-stations-1933.js';

const rules = {
  hoop: ['Toss hoop', 'Put the hoop over the peg with the gold band.'],
  roll: ['Roll ball', 'Roll the ball into the gold pocket.'],
  fish: ['Cast line', 'Hook the float with the gold band.'],
};

export function nearbyGame(bays, {e,n,yaw}, id) {
  let closest = null, best = Infinity;
  for (const bay of bays) {
    if (id && id !== 'stander:fair1933-'+bay.id) continue;
    const de = e-bay.e, dn = n-bay.n;
    // A player can stand at the sill or step back to see the prizes.
    // Project on the front so the opposite operator cannot answer through a wall.
    if (Math.abs(de)>4 || Math.abs(dn)>4) continue;
    const c = Math.cos(bay.yaw), s = Math.sin(bay.yaw);
    const across = de*c + dn*s, out = 2.05 + de*s - dn*c;
    const facing = Math.cos(yaw-bay.yaw);
    if (Math.abs(across)>1.7 || out<0 || out>4.3 || (!id && facing<.3)) continue;
    const score = Math.abs(across) + out*.25 - facing;
    if (score<best) { best=score; closest=bay; }
  }
  return closest;
}

const css = `
#midway-game{position:fixed;inset:0;margin:0;padding:0;border:0;max-width:none;max-height:none;
 width:100%;height:100%;background:transparent;color:#fff7e4;font:500 15px/1.35 system-ui,sans-serif}
#midway-game::backdrop{background:linear-gradient(#07182370,transparent 24%,transparent 73%,#07182370)}
#midway-game .play-head,#midway-game .play-controls{position:absolute;left:50%;transform:translateX(-50%);
 box-sizing:border-box;width:min(94%,520px);background:#102e3af7;border:1px solid #dfc785;border-radius:10px;
 padding:10px 14px;box-shadow:0 4px 18px #0004}
#midway-game .play-head,#midway-game .play-line{display:flex;align-items:center;gap:12px}
#midway-game .play-head{top:max(10px,env(safe-area-inset-top));justify-content:space-between}
#midway-game strong{font:bold 21px Georgia,serif}
#midway-game .play-controls{bottom:max(10px,env(safe-area-inset-bottom))}
#midway-game .play-line{margin-top:5px}
#midway-game button{background:#f4cd74;color:#102d39;font:inherit;font-weight:750;min-height:44px;
 padding:6px 16px;border:0;border-radius:6px;cursor:pointer}
#midway-game .play-head button{background:#224554;color:#fff7e4}
#midway-game input{flex:1;min-width:0;height:44px;accent-color:#66c5ff;touch-action:none}
#midway-game :focus-visible{outline:3px solid white;outline-offset:2px}
#midway-game .host{color:#ffda87;font-weight:750;margin-right:.45em}
#midway-game button:disabled{opacity:.7}
#midway-game .help{font-size:13px;color:#dbebed}
body:has(#midway-game[open]) :is(#quick-column,#crosshair,#touch-controls){visibility:hidden}
@media(max-height:490px){
 #midway-game .play-head,#midway-game .play-controls{padding:4px 10px}
 #midway-game .play-head{top:3px} #midway-game .play-controls{bottom:3px}
 #midway-game .help{display:none} #midway-game .play-line{margin-top:0}
}
`;

export function mountMidwayPlay({site, ground, world, camera, walker, hour, canUse, menuOpen, column}) {
  const games = createMidwayGames({site, ground, world});
  const button = document.createElement('button');
  button.type='button';
  button.className='chip ride-action';
  button.id='midway-play';
  button.hidden=true;
  column?.prepend(button);
  const style = document.createElement('style');
  style.textContent=css;
  const panel = document.createElement('dialog');
  panel.id='midway-game';
  panel.setAttribute('aria-labelledby','midway-game-title');
  panel.innerHTML=`<div class="play-head"><strong id="midway-game-title"></strong>
    <span class="tally"></span><button type="button">Leave</button></div>
    <div class="play-controls"><div role="status"><span class="host">Operator</span><span class="line"></span></div>
    <div class="play-line"><input aria-label="Aim left or right" type="range" min="-100" max="100" step="1">
    <button type="button"></button></div>
    <div class="help">Aim the blue bead with the slider or ← →. Press Space to play.</div></div>`;
  if (window.matchMedia('(pointer: coarse)').matches) {
    panel.querySelector('.help').textContent='Drag the slider to line up the blue bead with the target.';
  }
  document.head.append(style);
  document.body.append(panel);
  const get=selector=>panel.querySelector(selector);
  const leave=get('.play-head button'), play=get('.play-line button'), aim=get('input');
  const line=get('.line'), tally=get('.tally');
  let bay=null, phase='idle', played=0, won=0, savedFov, aspect;
  const open=()=>gameOperatorsOpen1933(hour());
  function frame() {
    camera.position.set(bay.e,bay.y+1.65,-bay.n);
    camera.rotation.set(-.20,bay.yaw,0,'YXZ');
    if (aspect!==camera.aspect) {
      if (aspect!=null) savedFov=camera.fov; // the walk resized while the booth was open
      aspect=camera.aspect;
      camera.fov=Math.max(52,2*Math.atan(.94/aspect)*180/Math.PI);
      camera.updateProjectionMatrix();
    }
  }
  function begin() {
    games.start(bay);
    phase='aim';
    aim.disabled=play.disabled=false;
    aim.value='0';
    [play.textContent,line.textContent]=rules[bay.kind];
    tally.textContent=played ? won+' of '+played+' won' : 'First round';
    aim.focus({preventScroll:true});
  }
  function enter(target) {
    if (!target || bay || !canUse() || !open() || !nearbyGame([target],walker.state,'stander:fair1933-'+target.id)) return false;
    bay=target;
    played=won=0;
    savedFov=camera.fov;
    aspect=null;
    get('strong').textContent=bay.name;
    button.hidden=true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    panel.showModal();
    frame();
    begin();
    signalGameOperator1933(site,bay.id);
    return 'close';
  }
  function exit() {
    if (!bay) return;
    games.stop();
    phase='idle';
    bay=null;
    panel.close();
    camera.fov=savedFov;
    camera.updateProjectionMatrix();
    walker.apply();
  }
  function act() {
    if (phase==='result') return begin();
    if (phase!=='aim' || !games.play()) return;
    phase='playing';
    aim.disabled=play.disabled=true;
    line.textContent='Here we go!';
  }
  function key(event) {
    if (!bay || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key==='Tab') return;
    event.stopImmediatePropagation();
    if (event.key==='Escape') { event.preventDefault(); exit(); return; }
    if (event.target===leave && ['Enter',' '].includes(event.key)) return;
    if (event.key==='ArrowLeft' || event.key==='ArrowRight') {
      event.preventDefault();
      if (phase==='aim') {
        aim.value=String(aim.valueAsNumber+(event.key==='ArrowLeft'?-3:3));
        games.aim(aim.valueAsNumber/100);
      }
    } else if (event.key===' ' || event.key==='Enter') {
      event.preventDefault();
      if (!event.repeat) act();
    }
  }
  window.addEventListener('keydown',key,true);
  panel.addEventListener('cancel',event=>{event.preventDefault();exit();});
  leave.addEventListener('click',exit);
  play.addEventListener('click',act);
  aim.addEventListener('input',()=>games.aim(aim.valueAsNumber/100));
  function offer(id) {
    if (bay || !canUse()) return null;
    return nearbyGame(games.bays,walker.state,id);
  }
  button.addEventListener('click',()=>enter(offer()));
  function paint() {
    const next=!menuOpen() && offer();
    button.hidden=!next;
    if (!next) return;
    button.disabled=!open();
    const text=button.disabled ? 'Games open at 8:45 am' : 'Play '+next.name;
    if (button.textContent!==text) button.textContent=text;
  }
  function row(id) {
    const target=offer(id);
    if (!target || !open()) return null;
    return {id:'play/'+target.id,title:'Play '+target.name,detail:'Midway game operator',
      icon:'explore',run:()=>enter(target)};
  }
  function update(dt) {
    if (!bay) return;
    if (!canUse() || !open()) return exit();
    frame();
    const result=games.update(dt);
    if (!result) return;
    phase='result';
    played++;
    if (result.win) { won++; signalGameOperator1933(site,bay.id); }
    tally.textContent=won+' of '+played+' won';
    line.textContent=result.detail+(result.win?' Your prize is on the left.':'');
    play.disabled=false;
    play.textContent='Play again';
    play.focus({preventScroll:true});
  }
  return {get active(){return !!bay;}, row, paint, update, exit,
    dispose(){exit(); games.dispose(); window.removeEventListener('keydown',key,true); panel.remove(); button.remove(); style.remove();}};
}
