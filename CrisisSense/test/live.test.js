import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,areas} from '../dist/scenario.js';
import {advance,remaining,englishText,period} from '../dist/live.js';
import {camera,rotate,mapMarkup} from '../dist/map.js';
const view={yaw:.32,tilt:.72,zoom:1,panX:0,panY:0};

test('Visible dashboard templates and seeded reports use English text',()=>{
  for (const name of ['app.js','scenario.js','index.html','map.js','live.js']){
    const contents=readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
    assert.doesNotMatch(contents,/[\u0900-\u09ff]/);
  }
  const state=createState();
  while(remaining(state))advance(state);
  for(const i of state.incidents){
    assert.ok(englishText(i.title));
    for(const s of i.sources)assert.ok(englishText(s.text));
  }
});
test('Intake accepts English punctuation and blocks non-Latin scripts',()=>{
  assert.ok(englishText('We’re at Gate 4, between A & B.'));
  assert.equal(englishText('School \u0995'),false);
  assert.equal(englishText('\u0905'),false);
});
test('Six simulated events advance exactly once and then stop',()=>{
  const state=createState();
  const baseline=state.incidents.length;
  assert.equal(remaining(state),6);assert.equal(period,90);
  for(let n=0;n<6;n++){
    const event=advance(state,100000+n*period*1000);
    assert.equal(state.log[0].id,event.id);
    assert.ok(Object.hasOwn(areas,event.area));
    assert.equal(event.status,'Pending');
    assert.equal(remaining(state),5-n);
  }
  assert.equal(advance(state),null);
  assert.equal(new Set(state.incidents.map(i=>i.id)).size,baseline+6);
});
test('Fresh reports leave existing teams unchanged and respect the drill cap',()=>{
  const state=createState();
  const assigned=state.incidents.filter(i=>i.team);
  advance(state);
  assert.deepEqual(state.incidents.filter(i=>i.team),assigned);
  state.next=1189;
  assert.equal(advance(state),null);
});
test('Camera rotation changes the projection and height lifts rooftops',()=>{
  const initial=camera(820,430,view);
  const rotated={...view};
  rotate(rotated,70,0);
  const second=camera(820,430,rotated);
  assert.notDeepEqual(initial.project(100,200),second.project(100,200));
  assert.ok(initial.project(100,200,50)[1]<initial.project(100,200,0)[1]);
});
test('Camera inclination stays within a usable range',()=>{
  const v={...view};
  rotate(v,0,-100000);assert.equal(v.tilt,.48);
  rotate(v,0,100000);assert.equal(v.tilt,1.46);
});
test('Initial active markers fall inside phone and desktop map frames',()=>{
  const reports=createState().incidents.filter(i=>i.status!=='Resolved');
  const matches=[...mapMarkup(reports,s=>s).matchAll(/data-x="([^"]+)" data-y="([^"]+)"/g)];
  assert.equal(matches.length,8);
  for(const [w,h] of [[340,300],[730,410],[1100,700]]){
    const cam=camera(w,h,view);
    for(const [,x,y] of matches){
      const [u,v]=cam.project(+x,+y);
      assert.ok(u>16&&u<w-16&&v>55&&v<h-20);
    }
  }
});
