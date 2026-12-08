// Optional staff view in an explicitly configured isolated preview.
import { el } from '../vendor/polecat-shell-0.6.3/ui.js';
import { card, h } from './console-kit.js';
import { configured, visitorSourceSession } from './sign-in.js';
import { listVisitors, listVisits, listVisitorIdentityLinks } from './visitor-store.js';
import { destinationOf } from './visit-destination.js';
import { DAY, saveFile, stamp, toCsv, when } from './visitors.js';

const columns = ['type', 'project', 'document', 'person', 'site', 'surface', 'destination', 'at', 'status', 'entries'];
const documentName = (project, collection, id) => 'projects/' + project + '/databases/(default)/documents/' + collection + '/' + id;
const safeId = id => typeof id === 'string' && id.length > 0 && id.length <= 1500 && !id.includes('/');
const button = (text, click) => el('button', { type: 'button', class: 'btn', text, onclick: click });

function linkedPeople(sources) {
  const [canonical, dev] = sources;
  const mapped = new Map();
  if (!sources.every(s => s.available)) return mapped;
  const known = new Set(canonical.profiles.map(p => p.id));
  const targets = new Map();
  for (const row of dev.links) {
    if (row.canonicalProject !== canonical.project || !safeId(row.id) || !safeId(row.canonicalUid)) continue;
    const uids = targets.get(row.canonicalUid) || [];
    uids.push(row.id);
    targets.set(row.canonicalUid, uids);
  }
  for (const [uid, ids] of targets) {
    if (ids.length === 1 && known.has(uid)) mapped.set(ids[0], documentName(canonical.project, 'visitors', uid));
  }
  return mapped;
}

function visitorRows(sources, site, surface) {
  const linked = linkedPeople(sources), people = new Map(), entries = new Map();
  for (const source of sources.filter(s => s.available)) {
    const personKey = uid => (source.kind === 'dev' && linked.get(uid)) || documentName(source.project, 'visitors', uid);
    for (const v of source.visits) {
      if (!safeId(v.id) || !safeId(v.uid)) continue;
      const dest = destinationOf(v);
      const recordedSite = ['dev', 'live', 'local'].includes(v.site) ? v.site : 'unknown';
      if ((site !== 'both' && recordedSite !== site) || (surface !== 'all' && dest.surface !== surface)) continue;
      const document = documentName(source.project, 'visits', v.id);
      entries.set(document, { type: 'entry', project: source.project, document, person: personKey(v.uid),
        site: recordedSite, ...dest, at: v.at || '' });
    }
  }
  for (const row of entries.values()) people.set(row.person, (people.get(row.person) || 0) + 1);
  return [...sources.map(s => ({ type: 'source', project: s.project, status: s.status, site, surface })),
    ...Array.from(people, ([person, entries]) => ({ type: 'person', person, entries })),
    ...Array.from(entries.values()).sort((a,b) => b.at.localeCompare(a.at) || a.document.localeCompare(b.document))];
}

export async function openVisitorSources(config) {
  const sources = ['canonical','dev'].map(kind => {
    const firebase = config.visitorSources[kind];
    if (!configured(firebase) || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebase.projectId)) throw new Error('Invalid project');
    return { kind, firebase, project: firebase.projectId, status: 'Starting', version: 0, links: [] };
  });
  if (sources[0].project === sources[1].project || config.firebase.projectId !== sources[1].project) throw new Error('Expected two visitor projects');
  const host = el('main', { class:'console-view visitor-sources' }), content = el('div', { class:'view-in' });
  host.append(content); document.body.replaceChildren(host);
  document.title = 'Visitor entries · 4D Chicago';
  let site = 'both', surface = 'all', selected = '', page = 0;
  function render() {
    const rows = visitorRows(sources, site, surface);
    const entries = rows.filter(r => r.type === 'entry'), people = rows.filter(r => r.type === 'person');
    const unavailable = sources.some(s => !s.available);
    if (!people.some(p => p.person === selected)) selected = '';
    const status = sources.map(s => el('section', {}, [
      h('h3', null, s.kind === 'dev' ? 'Isolated dev project' : 'Canonical project'),
      h('p', 'muted', [s.project, s.status, s.session?.auth.currentUser?.email].filter(Boolean).join(' · ')),
      ...(s.session ? [button(s.session.auth.currentUser ? 'Sign out of ' + s.project : 'Sign in to ' + s.project, async () => {
        const { auth, authMod } = s.session;
        try {
          if (auth.currentUser) { clear(s, 'Signing out'); render(); await authMod.signOut(auth); }
          else { await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider()); }
        } catch { clear(s, 'Sign-in change failed'); render(); }
      })] : []),
    ]));
    const filter = (name, options, value, change) => {
      const input = el('select', { class:'input', 'aria-label':name }, options.map(([v,label]) => el('option', {value:v,text:label})));
      input.value = value; input.onchange = () => { change(input.value); selected = ''; page = 0; render(); content.querySelector('[aria-label="' + name + '"]').focus(); };
      return el('label', {}, [document.createTextNode(name + ' '), input]);
    };
    const filters = el('div', {class:'toolbar'}, [
      filter('Environment', [['both','All'],['dev','Dev'],['live','Prod']], site, v => {site=v;}),
      filter('Visitor surface', [['all','All'],['years','4D Years'],['places','Places']], surface, v => {surface=v;}),
    ]);
    const download = format => {
      // Source coverage travels with the data, including when the matching entry count is zero.
      const records = rows.filter(row => !selected || row.type === 'source' || row.person === selected).map(row => Object.fromEntries(columns.map(key => [key, row[key] ?? ''])));
      saveFile('4d-visitor-entries-' + stamp() + '.' + format,
        format === 'csv' ? toCsv(records, columns) : JSON.stringify(records, null, 2),
        format === 'csv' ? 'text/csv' : 'application/json');
    };
    const buttons = ['csv','json'].map(fmt => button(fmt.toUpperCase(), () => download(fmt)));
    for (const b of buttons) b.disabled = !sources.some(s => s.available);
    const filtered = selected ? entries.filter(e => e.person === selected) : entries;
    const pages = Math.max(1, Math.ceil(filtered.length / 50)); page = Math.min(page,pages-1);
    const list = el('ul', {class:'mini'}, filtered.slice(page*50,(page+1)*50).map(r =>
      el('li', {}, [el('details', {}, [el('summary', {text:(r.destination || 'Unattributed entry') + ' · ' + when(r.at)}),
        h('p', null, [r.site,r.surface,r.project].join(' · ')), h('p', null, r.document), h('p', null, r.person)])])));
    const profileNames = new Map(sources.filter(s => s.available).flatMap(s => s.profiles
      .filter(p => safeId(p.id)).map(p => [documentName(s.project, 'visitors', p.id), p.name || p.email || ''])));
    const picker = el('select', {'aria-label':'Person',class:'input'}, [el('option',{value:'',text:'All people'}),
      ...people.map(p => el('option',{value:p.person,text:[profileNames.get(p.person),p.person,p.entries].filter(value=>value!=='').join(' · ')}))]);
    picker.value = selected; picker.onchange = () => {selected=picker.value; page=0; render(); content.querySelector('[aria-label="Person"]').focus();};
    const prev=button('Previous entries',()=>{page--;render();}), next=button('Next entries',()=>{page++;render();});
    prev.disabled=page===0; next.disabled=page+1>=pages;
    content.replaceChildren(el('header', {}, [h('h1',null,'Visitor entries'),
      el('a',{href:'#overview',text:'Management console',onclick:e=>{e.preventDefault();location.hash='overview';location.reload();}})]),
      card('Project access',status,{actions:[button('Refresh sources',()=>void Promise.all(sources.map(read)))]}),
      card('Last 30 days',[filters,h('p','note',unavailable ? 'Partial results. Unavailable sources are excluded.' : 'Both sources available.'),
        h('p',null,sources.some(s => s.available) ? (selected ? 1 : people.length)+(selected || people.length===1 ? ' person' : ' people')+' · '+filtered.length+' entries' : 'Counts unavailable'),picker,
        filtered.length ? list : h('p','muted','No matching entries in the available records.'),
        ...(pages>1?[el('div',{class:'toolbar'},[prev,h('span',null,(page+1)+' / '+pages),next])]:[])],{actions:buttons}));
  }
  function clear(s,status) {
    s.version++; s.available=false; s.status=status; s.profiles=[]; s.visits=[]; s.links=[];
  }
  async function read(s) {
    clear(s,'Reading'); render();
    const version=s.version, user=s.session?.auth.currentUser;
    if (!user || user.isAnonymous) {s.status=s.session?'Signed out':'Session unavailable';render();return;}
    try {
      const args={projectId:s.project,idToken:await user.getIdToken()};
      const [profiles,visits,links]=await Promise.all([listVisitors(args),listVisits({...args,since:new Date(Date.now()-30*DAY)}),
        s.kind==='dev'?listVisitorIdentityLinks(args).catch(()=>null):[]]);
      if(version!==s.version || s.session.auth.currentUser!==user)return;
      Object.assign(s,{profiles,visits,links:links||[],available:true,status:['Available',
        links===null?'identity links unavailable':'',visits.length===10000?'showing the latest 10,000 entries':''].filter(Boolean).join(' · ')});
    }catch(e){if(version===s.version)s.status=e.code==='denied'?'Staff access denied':'Read unavailable';}
    render();
  }
  await Promise.all(sources.map(async s=>{
    try{s.session=await visitorSourceSession(s.firebase);s.session.authMod.onAuthStateChanged(s.session.auth,()=>void read(s));}
    catch{clear(s,'Session unavailable');}
    render();
  }));
}
