import { sellingTickets } from './showtimes-1893.js';
// SPDX-License-Identifier: GPL-3.0-or-later
// The north booth sells a single simulated ticket. Six platforms board
// abreast, then the same six cars discharge to the south. See FERRIS-WHEEL.md.
import { createBoardWay, eyeOf, eyeTo } from './board-way.js';
import { reducedMotion } from './motion.js';
import { createRideWalk } from './ride-walk.js';
import { floorsOf } from './ride-floors.js';
import { CABIN } from './ferris-cabin-1893.js';

const dockSeconds = 6, tourSeconds = 100;
// T-4619: stand at the sill of the fourth east window, in front of a chair of one's own, so
// that no window post crosses the view; the first look is between the rim and the next car.
const seat = car => ({ e:car.e+CABIN.stand.x, n:car.n-CABIN.stand.z, y:car.y+1.55 });
// Down the aisle between the chairs, then across to the window (and back the same way).
const aisle = car => ({ e:car.e, n:car.n-CABIN.stand.z, y:car.y+1.55 });
const hint = label => ({label, action:null});

function platform(w, s) {
  for (const [i, p] of w.platforms.entries()) {
    // Level with the actual sill and on the north landing, outside the
    // closed gate. The two low staircases are wider toward the centre.
    const x = Math.abs(s.e-w.e);
    const central = i===2 || i===3;
    const sameSide = (s.e-w.e)*(p.e-w.e)>0;
    if (Math.abs(p.y-s.groundY)<.1 && Math.abs(s.n-p.n)<=1.5 &&
        (central ? sameSide && x>=.36 && x<=4.8 : Math.abs(s.e-p.e)<=1.2)) return i;
  }
  return -1;
}

/** Called after the walker's look input. Return true while carrying the
 * visitor. Keep the trip clock on the same visual seconds as the wheel. */
export function createFerrisRide({wheel, walker, hour, eyeHeight=()=>1.65, reduce=reducedMotion}) {
  const s = walker.state;
  let phase='idle', held=null, index=-1, clock=0, dock=0, elapsed=0;
  const way = createBoardWay({now:()=>clock, reducedMotion:reduce});
  // Kevin, 2026-12-25: on their feet about the car as it goes round (ride-walk.js). Its floor hangs level.
  const afoot = createRideWalk({instant:reduce});
  let car = null;
  const room = c => ({e:c.e,n:c.n,y:c.y,heading:0,floors:floorsOf('ferris')});
  const stand = c => ({...seat(c),y:c.y,seated:false});
  function walk(intent,dt,bearing) {
    if (!car || (phase!=='riding' && phase!=='top' && phase!=='arrived')) return false;
    return afoot.step(intent,dt,{room:room(car),seat:stand(car),bearing});
  }
  const active = () => phase!=='idle' && phase!=='ticket';
  const near = w => Math.abs(s.e-w.e)<24 && s.n-w.n>=5 && s.n-w.n<30;

  // The matching booths on the south side are exits. A visitor can walk
  // around, or explicitly choose the same safe points the trek marks.
  function destination(w) {
    if (phase==='ticket') {
      const i=platform(w,s);
      return w.platforms[i<0 ? 2 : i];
    }
    return {e:w.e-3.36, n:w.n+20.866};
  }
  function waypoint() {
    const w=wheel();
    if (!w || active()) return null;
    const p=destination(w);
    return [p.e,p.n];
  }

  function prompt() {
    if (phase==='boarding') return hint('Stepping aboard…');
    if (phase==='leaving') return hint('Stepping off…');
    if (phase==='riding' || phase==='top') {
      return {label:phase==='top' ? 'Return to platform' : 'Finish ride',action:'finish'};
    }
    if (phase==='arrived') return {label:'Step off',action:'exit'};
    if (s.flying) return null;
    const w=wheel();
    if (!w || Math.abs(s.e-w.e)>=24 || Math.abs(s.n-w.n)>=30) return null;
    const h=hour() ?? 9.25;
    if (phase==='ticket') {
      if (h<7.5 || h>=23) return null;
      if (!near(w) || platform(w,s)<0) return {label:'Ticket in hand · Go to boarding gate',action:'gate'};
      if (held!==w || dock<1) return hint('Ticket in hand · The car is stopping');
      return {label:reduce() ? 'Board · View from the top' : 'Board · Two turns',action:'board'};
    }
    // The posted 50¢ and two turns are historical. Staffing hours are
    // the daytime concession sample used for this visit.
    if (!sellingTickets(h)) return hint('Ferris Wheel tickets · 9 am to 6 pm');
    const x=s.e-w.e, north=s.n-w.n;
    if (north>=18.1 && Math.hypot(x+4.76,north-19.066)<=6) {
      return {label:'Pay 50¢ · Ferris Wheel',action:'pay'};
    }
    return {label:north<0 ? 'South exit · Go to north ticket booth' : 'Go to Ferris Wheel tickets',action:'booth'};
  }

  function release() {
    held?.release();
    held=null;
    dock=0;
  }

  function landing() {
    const p=held.platforms[index];
    return { e:p.e,n:2*held.n-p.n,y:p.y+eyeHeight(),bearing:180,pitch:0 };
  }

  function cancel({land=true}={}) {
    if (phase==='idle') return false;
    if (active() && land && !s.flying) eyeTo(walker,landing(),eyeHeight());
    way.cancel();
    afoot.stop(); car=null;
    release();
    phase='idle';
    return true;
  }

  function inCar(at, face=false) {
    car=at;
    if (face) afoot.stop();
    const q=afoot.seatOf(stand(car),room(car),1.55);
    eyeTo(walker,{ e:q.e, n:q.n, y:q.y+1.55, bearing:face ? CABIN.face_deg : -s.yaw*180/Math.PI, pitch:face ? -Math.PI/15 : s.pitch },1.55);
  }

  // A motion-reduced visitor can look freely from one still view.
  function top() {
    way.cancel();
    afoot.stop();
    phase='top';
    elapsed=held.topTime(index);
    inCar(held.ride(index,elapsed,null),true);
  }

  function act(action) {
    // Test again on activation. A stale menu entry cannot buy or board
    // from the other side of the grounds or use a ticket twice.
    if (!action || action!==prompt()?.action) return false;
    if (action==='booth' || action==='gate') {
      const p=destination(wheel());
      walker.teleport({local_e:p.e,local_n:p.n,platformY:p.y,yaw_deg:180,pitch_deg:0});
      update(0);
    } else if (action==='pay') {
      phase='ticket';
      update(0);
    } else if (action==='board') {
      index=platform(held,s);
      elapsed=0;
      const car=held.ride(index,0,'north');
      phase='boarding';
      const line={e:car.e,n:car.n+6.45,y:car.y+eyeHeight()};
      if (!way.begin({from:eyeOf(walker),nodes:[line,{...line,n:car.n+3.7},{...aisle(car),y:line.y},seat(car)],endBearing:CABIN.face_deg})) top();
    } else {
      // Finish skips the remaining turns, never the safe landing.
      const car=held.ride(index,held.duration,'south');
      if (phase!=='arrived') inCar(car);
      afoot.stop();
      phase='leaving';
      const end=landing();
      if (!way.begin({dir:'off',from:eyeOf(walker),nodes:[{...aisle(car),y:end.y},{...end,n:car.n-3.65},end]})) cancel();
    }
    return true;
  }

  function update(dt) {
    if (phase==='idle') return false;
    const seconds=Number.isFinite(dt) ? Math.max(0,dt) : 0;
    clock+=seconds;
    const w=wheel();
    if (phase==='ticket') {
      const h=hour() ?? 9.25;
      if (h<7.5 || h>=23) { cancel(); return false; }
      // Don't keep the attraction stopped if the visitor walks away.
      if (held!==w || !w || !near(w) || s.flying) release();
      if (w && near(w) && !s.flying) {
        held=w;
        if (dock<1) {
          dock=reduce() ? 1 : Math.min(1,dock+seconds/dockSeconds);
          held.dock(dock);
        }
      }
      return false;
    }
    if (s.flying || held!==w) { cancel(); return false; }
    if (phase==='boarding' || phase==='leaving') {
      const on=phase==='boarding';
      if (reduce()) { if (on) top(); else cancel(); return true; }
      const q=way.place();
      eyeTo(walker,q,eyeHeight());
      if (q.done) {
        if (!on) cancel();
        else {
          phase='riding';
          held.ride(index,0,null);
        }
      }
    } else {
      if (phase==='riding') {
        if (reduce()) { top(); return true; }
        elapsed=Math.min(held.duration,elapsed+seconds*held.duration/tourSeconds);
        if (elapsed===held.duration) phase='arrived';
      }
      inCar(held.ride(index,elapsed,phase==='arrived' ? 'south' : null));
    }
    return true;
  }

  const nearWheel = () => held && Math.hypot(s.e-held.e,s.n-held.n)<50;
  return { nearWheel, waypoint, walk, get walking() {return afoot.walking;}, get active() {return active();}, get phase() {return phase;}, prompt, act, update, cancel };
}
// A nearby action in the same quick column as Interact. The ticket is
// simulated and stays with this visit. No account or payment service.
export function mountFerris({ ride, canUse, hud, column, menuOpen }) {
  const button = document.createElement('button');
  button.id = 'ferris-action';
  button.type = 'button';
  button.className = 'chip ride-action';
  button.hidden = true;
  button.setAttribute('aria-live','polite');
  column?.prepend(button);
  const prompt = () => canUse() ? ride.prompt() : null;
  let offered = null;
  function paint() {
    const p = menuOpen() ? null : prompt();
    const text = p?.label ?? '';
    if (button.textContent !== text) button.textContent = text;
    button.hidden = !p;
    offered = p?.action;
    button.disabled = !offered;
  }
  function choose(action) {
    if (!action || prompt()?.action !== action || !ride.act(action)) return false;
    if (action === 'booth') hud.say('North entrance. Choose Pay 50¢ to buy a ticket for two turns.');
    if (action === 'pay') hud.say('Climb any north staircase or choose Go to boarding gate.');
    if (action === 'gate') hud.say('Choose Board when the car stops.');
    if (action === 'board') hud.say('Walk about the car as you ride. Step off on the south side.');
    paint();
    return 'close';
  }
  button.addEventListener('click',()=>choose(offered));
  const row = () => {
    const p = prompt();
    if (!p?.action) return null;
    return { id:'ferris/'+p.action, title:p.label, icon:'explore',
      detail:p.action==='pay' ? 'Two turns · Simulated fare' : 'Ferris Wheel', run:()=>choose(p.action) };
  };
  return {paint, row};
}
