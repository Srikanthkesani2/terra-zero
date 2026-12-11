// Entirely fictional, optional market encounter. Reporting always resolves the
// confrontation and keeps the same recovery objective available.
const trail=[[12,-9],[7,-7],[5.6,-11],[5.6,-20],[5.6,-23]];
export const startIncident=()=>({phase:'chase',distance:0,age:0,pressure:3,health:100,stamina:100,lastHit:-1,spot:[...trail[0]]});
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function chaseSpot(length){
  for(let i=1;i<trail.length;i++){
    const a=trail[i-1],b=trail[i],side=distance(a,b);
    if(length<side)return {at:a.map((n,j)=>n+(b[j]-n)*length/side),heading:Math.atan2(b[0]-a[0],b[1]-a[1])};
    length-=side;
  }
  return {at:[...trail.at(-1)],done:true};
}
export function stepIncident(incident,dt,player,guard) {
  if(!incident)return;
  if(incident.phase==='chase'){
    incident.distance+=dt*2.10;
    const next=chaseSpot(incident.distance);
    incident.spot=next.at;
    incident.heading=next.heading;
    if(next.done)incident.phase='recover';
    else if(incident.distance>4&&distance(next.at,player)<2.6)incident.phase='confront';
    return;
  }
  if(incident.phase!=='confront')return;
  const before=incident.age;
  incident.age+=dt;
  incident.stamina=Math.min(100,incident.stamina+dt*5);
  if(incident.age%2.6>=1.74&&before%2.6<1.74&&distance(incident.spot,player)<2.25){
    incident.health=Math.max(15,incident.health-(guard?2:14));
    if(incident.health===15)incident.phase='recover';
  }
}
export function incidentAction(incident,kind,player,dodged=false){
  if(!incident||distance(incident.spot,player)>2.7)return false;
  if(kind==='report'&&['chase','confront'].includes(incident.phase)){
    incident.phase='recover';
    return true;
  }
  if(kind==='defend'&&incident.phase==='confront'&&incident.stamina>=22&&incident.age-incident.lastHit>.44){
    incident.lastHit=incident.age;
    incident.stamina-=22;
    incident.pressure--;
    if(incident.pressure<=0)incident.phase='recover';
    return true;
  }
  if(kind==='recover'&&incident.phase==='recover'){
    incident.phase='return';
    return true;
  }
  return dodged&&incident.phase==='confront';
}
