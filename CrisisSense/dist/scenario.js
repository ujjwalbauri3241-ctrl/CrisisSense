import {analyze} from './triage.js';
export const areas = {
  'Durgachak':[495,103], 'Haldia Dock Complex':[510,320], 'Brajalalchak':[196,93],
  'Haldia Township':[390,288], 'City Centre':[325,158], 'Chiranjibpur':[449,371],
  'Basudevpur':[114,244], 'Khanjanchak':[391,79], 'Balughata':[209,352],
  'Hatiberia':[266,245], 'Ranichak':[495,217], 'Sutahata':[647,86]
};
export const teams = [
  ['Rescue 01','Water rescue','Waves'],['Rescue 02','Water rescue','Waves'],
  ['Fire 01','Fire service','Flame'],['Fire 02','Fire service','Flame'],
  ['Medic 01','Medical support','Ambulance'],['Medic 02','Medical support','Ambulance'],
  ['Works 01','Infrastructure','Zap'],['Relief 01','Relief supplies','House']
];
export const symbols = {Fire:'Flame', Flood:'Waves', Medical:'HeartPulse', Collision:'CarFront',
  Infrastructure:'Zap', Relief:'House', Unclassified:'CircleHelp'};
export const channels = ['Phone','SMS','Radio','Web'];
export function report({id,title,text,count,area,channel,time = Date.now()}) {
  const {type,priority} = analyze(text);
  return {id, title, area, priority, type, time, status:'Pending', team:'',
    sources:[{id,text,count,time,channel}]};
}
const drill = [
  ['Flooding in residential area','Durgachak','Water rising fast in the lane beside the school. Six people trapped upstairs.','SMS',6,2,'Pending',''],
  ['Warehouse fire','Haldia Dock Complex','Warehouse fire with heavy smoke. Workers may be trapped inside the building.','Phone',3,5,'Assigned','Fire 01'],
  ['Rooftop rescue request','Durgachak','Flood water is rising near the school. Eight people are trapped on the roof.','Phone',8,8,'On scene','Rescue 01'],
  ['Multi-vehicle collision','Brajalalchak','Bus and car collision on the highway. Two passengers injured.','Radio',2,12,'Assigned','Medic 01'],
  ['Medical assistance needed','Haldia Township','A patient at the community hall is sick and needs an ambulance.','Phone',1,17,'Pending',''],
  ['Road blocked by fallen tree','Basudevpur','A fallen tree has blocked the road to the market.','Web',null,21,'Assigned','Works 01'],
  ['Power outage','City Centre','Transformer failure and power outage near the shopping complex.','SMS',null,26,'Pending',''],
  ['Relief supplies requested','Balughata','The relief shelter needs food and blankets for twenty-four people.','SMS',24,35,'Pending',''],
  ['Road cleared','Ranichak','Debris on the road after the storm.','Radio',null,58,'Resolved',''],
  ['Shelter restocked','Hatiberia','Shelter needs blankets and food supplies.','Web',14,64,'Resolved','']
];
export function createState(now = Date.now()) {
  const log = [];
  const incidents = drill.map(([title,area,text,channel,count,age,status,team],index) => {
    const time = now - age * 60000, id = 1048-index;
    const item = report({id,title,text,count,area,channel,time});
    log.push({time, message:'Report received · ' + title, id});
    if (status !== 'Pending') log.push({time: time + (status === 'Resolved' ? 43 : 2)*60000,
      message:status + (team ? ' · '+team : '') + ' · ' + title,id});
    return {...item,team,status};
  });
  return {incidents,log:log.sort((a,b)=>b.time-a.time), dismissed:[],next:1049};
}
