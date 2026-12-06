import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,findMatches,linkReports,assign} from '../dist/triage.js';
import {createState,areas} from '../dist/scenario.js';
import {mapMarkup} from '../dist/map.js';

for(const [message,type,priority] of [
  ['Flood water rising. People trapped.','Flood','Critical'],
  ['স্কুলের পাশে জল উঠছে। ছাদে আটকে আছে।','Flood','Critical'],
  ['पानी में लोग फंसे हैं।','Flood','Critical'],
  ['আশ্রয় শিবিরে খাবার দরকার','Relief','Moderate'],
  ['धुआं और आग','Fire','High'],
  ['A bus accident with injured passengers','Collision','High'],
  ['The patient is unconscious','Medical','Critical'],
  ['Electricity outage near a faulty transformer','Infrastructure','Moderate'],
  ['Unfamiliar message','Unclassified','Review'],
  ['someone is trapped','Unclassified','Critical'],
  ['','Unclassified','Review']
]) test('Triage · '+(message||'empty input'),()=>{
  const result=analyze(message);
  assert.equal(result.type,type);assert.equal(result.priority,priority);
});
const {incidents}=createState(1700000000000);
const [a,fire,b]=incidents;
test('Every seeded area is mapped and every active assignment is unique',()=>{
  const busy=incidents.filter(i=>i.team).map(i=>i.team);
  assert.equal(busy.length,new Set(busy).size);
  assert.ok(incidents.every(i=>Object.hasOwn(areas,i.area)));
});
test('One seeded pair has conflicting headcounts',()=>{
  const pairs=findMatches(incidents);
  assert.equal(pairs.length,1);assert.equal(pairs[0].conflict,true);
  assert.equal(findMatches(incidents,[pairs[0].id]).length,0);
});
test('Echo Check excludes resolved, distant, unrelated and stale reports',()=>{
  for (const override of [{status:'Resolved'},{area:'Balughata'},{type:'Fire'},{time:a.time-2700001}])
    assert.equal(findMatches([a,{...b,...override}]).length,0);
});
test('Unknown counts are not mistaken for zero',()=>{
  const other={...b,sources:[{...b.sources[0],count:null}]};
  assert.equal(findMatches([a,other])[0].conflict,false);
});
test('Links preserve original text, both estimates, highest priority and team',()=>{
  const linked=linkReports(a,{...b,priority:'Moderate'});
  assert.equal(linked.priority,'Critical');assert.equal(linked.team,b.team);
  assert.deepEqual(linked.sources,[a.sources[0],b.sources[0]]);
});
test('Two assigned cases require a manual release before linking',()=>{
  assert.throws(()=>linkReports({...a,team:'Rescue 02'},b));
});
test('Team cannot be double-booked',()=>assert.throws(()=>assign(incidents,a.id,fire.team,'Assigned')));
test('On scene requires a team',()=>assert.throws(()=>assign(incidents,a.id,'','On scene')));
test('Invalid status is rejected',()=>assert.throws(()=>assign(incidents,a.id,'','abc')));
test('Resolve and reuse a team without mutating the previous snapshot',()=>{
  const resolved=assign(incidents,b.id,b.team,'Resolved');
  const next=assign(resolved,a.id,b.team,'Assigned');
  assert.equal(next[2].team,'');assert.equal(next[0].team,b.team);assert.equal(a.team,'');
});
test('Map provides a named button for each case',()=>{
  const markup=mapMarkup(incidents,s=>s);
  assert.equal((markup.match(/aria-label=/g)||[]).length,incidents.length);
});
