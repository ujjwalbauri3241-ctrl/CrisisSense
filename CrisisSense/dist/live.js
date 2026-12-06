// The simulation is finite and never changes an operator's assignments.
import {report} from './scenario.js';
const events=[
  ['Bridge access blocked','Ranichak','A fallen tree has blocked the road near the bridge.','Radio',null],
  ['Shelter supply request','Khanjanchak','The relief camp needs blankets and food for twelve people.','SMS',12],
  ['Smoke near loading bay','Chiranjibpur','Smoke is coming from the rear of a warehouse.','Phone',null],
  ['Water entering homes','Sutahata','River water is rising and two residents are stranded on the roof.','Web',2],
  ['Power line damage','Hatiberia','The storm damaged an electricity line near the market.','Radio',null],
  ['Assistance at ferry terminal','City Centre','An injured passenger needs an ambulance.','Phone',1]
];
export const period=90;
export const remaining=state=>events.length-(state.eventIndex||0);
export function advance(state,now=Date.now()){
  const index=state.eventIndex||0;
  if(!events[index]||state.next>=1189)return null;
  const [title,area,text,channel,count]=events[index];
  const event=report({id:state.next++,title,area,text,channel,count,time:now});
  state.incidents.unshift(event);
  state.log.unshift({id:event.id,time:now,message:'Simulated report · '+title});
  state.eventIndex=index+1;
  return event;
}
export const englishText=value=>!Array.from(value).some(c=>/\p{L}/u.test(c)&&!/[a-z]/i.test(c));
