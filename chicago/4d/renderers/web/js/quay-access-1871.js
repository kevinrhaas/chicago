import { WALK } from "./travel-settings.js";

// T-4019: access waypoints on the existing 1871 riverfront. This changes
// neither decks nor the walker's collision/floor rules.
function point(p) {
  return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
}

function path(p) {
  return Array.isArray(p) && p.length >= 2 && p.every(point);
}

function samePath(a,b) {
  return path(a) && a.length===b.length
    && a.every((p,i)=>p[0]===b[i][0]&&p[1]===b[i][1]);
}

function inside(p,pts) {
  let yes=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const [x,y]=pts[i],[xx,yy]=pts[j];
    if ((y>p[1]) !== (yy>p[1]) && p[0]<(xx-x)*(p[1]-y)/(yy-y)+x) yes=!yes;
  }
  return yes;
}

export function applyQuayAccess(doc, overlay, terrain) {
  const decks=doc.walk_decks ?? [];
  if (overlay?.version!==1 || !Array.isArray(overlay.routes)) throw Error('invalid quay access manifest');
  const byId=new Map(decks.map(d=>[d.id,d])), corrections=new Map();
  for(const row of overlay.routes) {
    const deck=byId.get(row?.id);
    const original=row?.original, revised=row?.revised;
    // The guard prevents stale waypoint records from being applied to reshaped
    // or renamed docks. Fail closed rather than silently count a bad route.
    if(deck?.kind!=='quay'||corrections.has(deck.id)||!path(original)||!path(revised)
      ||!samePath(deck.access_path,original)||!Array.isArray(deck.pts)||deck.pts.length<3
      ||!deck.pts.every(point)||!inside(revised.at(-1),deck.pts)
      ||terrain.isWater(...revised[0])||terrain.surfaceHeight(...revised[0])<deck.y-WALK.stepUp) {
      throw Error(`stale or invalid quay access: ${row?.id ?? '(unknown)'}`);
    }
    corrections.set(deck.id,revised);
  }
  return { doc:{...doc,walk_decks:decks.map(d=>corrections.has(d.id)?{...d,access_path:corrections.get(d.id)}:d)}, corrections };
}
