export const ORES = [
 {id:'stone', name:'Stone', value:3, next:120, color:'#d6d7d8'},
 {id:'coal', name:'Coal',value:8,next:480,color:'#a7a5a9'},
 {id:'copper',name:'Copper',value:22,next:1900,color:'#e89a68'},
 {id:'iron',name:'Iron',value:65,next:7500,color:'#b6ccd2'},
 {id:'gold',name:'Gold',value:180,next:30000,color:'#ffca45'},
 {id:'emerald',name:'Emerald',value:500,next:120000,color:'#6fe09f'},
 {id:'diamond',name:'Diamond',value:1450,next:450000,color:'#a6e9ff'},
 {id:'voidstone',name:'Voidstone',value:4200,next:null,color:'#bb9eff'},
];
export const fresh=()=>({cash:0,ore:0,power:0,workers:0,speed:0,mined:0,manual:0,total:0,remainder:0});
export const tapValue=s=>ORES[s.ore].value*(1+s.power*.5);
export const frequency=s=>1+s.speed*.2;
export const perSecond=s=>s.workers*ORES[s.ore].value*.35*frequency(s);
export const costs=s=>({manual:Math.ceil(18*Math.pow(1.62,s.power)),crew:Math.ceil(30*Math.pow(1.105,s.workers)),speed:Math.ceil(85*Math.pow(1.75,s.speed)),ore:ORES[s.ore].next});
export function tap(s){const cash=tapValue(s);s.cash+=cash;s.total+=cash;s.mined++;s.manual++;return cash;}
export function advance(s,seconds){ if(seconds<=0||!Number.isFinite(seconds)||!s.workers)return 0;const output=s.workers*frequency(s)*seconds+s.remainder;const strikes=Math.floor(output+1e-9);s.remainder=output-strikes;const v=strikes*ORES[s.ore].value*.35;s.cash+=v;s.total+=v;s.mined+=strikes;return strikes; }
export function buy(s,kind){const c=costs(s)[kind];if(c==null||!(c>=0)||s.cash+1e-8<c||kind==='speed'&&s.workers<1)return false;s.cash-=c;if(kind==='manual')s.power++;else if(kind==='crew')s.workers++;else if(kind==='speed')s.speed++;else if(kind==='ore'){s.ore++;s.remainder=0;}else return false;return true;}
