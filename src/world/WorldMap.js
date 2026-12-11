import { locations } from '../systems/MissionSystem.js';
import { bridges, LIMIT, points, river, roads } from './Layout.js';

export const destinations = [
  ...Object.entries(points).map(([id,point])=>({id,...point})),
  ...Object.entries({
    home:'Home',depot:'Supply depot',recycle:'Recycling',garden:'Community garden',pump:'Pump station',
    farm:'Creekside farm',market:'Local market',bridge:'Bridge construction',power:'Power station',park:'Future district'
  }).map(([id,name])=>({id,name,position:locations[id],kind:id==='power'||id==='park'?'locked':'site'})),
  ...bridges.filter(b=>!b.unlock).map(b=>({id:b.id,name:b.name,position:[river.x,b.z],kind:'bridge'}))
];
const palette={shop:'#ffd79c',farm:'#d2e2a1',park:'#92d7a6',bridge:'#a2d0e4',site:'#e6e7d1',locked:'#b8aaa0'};
export function createWorldMap(canvas,read,choose) {
  const context=canvas.getContext('2d');
  const large=Boolean(choose);
  let center=[0,0], zoom=1, wanted=1, scale=1, origin=[0,0], pointer=null, cachedFrame=0;
  const point=(x,z)=>[canvas.width/2+(x-origin[0])*scale,canvas.height/2+(z-origin[1])*scale];
  const world=(x,y)=>[(x-canvas.width/2)/scale+origin[0],(y-canvas.height/2)/scale+origin[1]];
  function render() {
    const { active, player, vehicle, heading, state, obj, route }=read();
    const {width,height}=canvas;
    const w=state.world;
    origin=large?center:active;
    scale=large?Math.min(width,height)/(LIMIT*2+12)*zoom:width/55;
    const field=(x,z,width,depth,color)=>{
      context.fillStyle=color;
      context.fillRect(...point(x-width/2,z-depth/2),width*scale,depth*scale);
    };
    const dot=(pos,color,r)=>{
      context.fillStyle=color;
      context.beginPath();
      context.arc(...pos,r,0,Math.PI*2);
      context.fill();
    };
    context.fillStyle='#172b26';
    context.fillRect(0,0,width,height);
    field(0,0,LIMIT*2,LIMIT*2,'#45634b');
    field(-43,-36,72,81,'#395641');
    field(19,29,25,29,'#5d7150');
    field(60,1.5,43,53,w.road?'#597153':'#36423f');
    field(river.x,0,river.half*2,166,'#54898d');
    const space=large?10:20;
    context.globalAlpha=.055;
    for(let i=-80;i<=80;i+=space){
      field(i,0,.15,166,'white');
      field(0,i,166,.15,'white');
    }
    context.globalAlpha=1;
    for(const [x,z,a,b] of roads)field(x,z,a,b,x>38&&z>-25&&z<28&&!w.road?'#656b5d':'#b0aa93');
    for(const bridge of bridges)if(!bridge.unlock||w.road)field(river.x,bridge.z,9,bridge.width,'#d6ac80');
    if(route?.length>1){
      context.beginPath();
      context.lineJoin='round';
      context.lineCap='round';
      route.forEach(([x,z],i)=>i?context.lineTo(...point(x,z)):context.moveTo(...point(x,z)));
      context.strokeStyle='#1d433a';
      context.lineWidth=large?7:5;
      context.stroke();
      context.strokeStyle='#79e0c5';
      context.lineWidth=large?3.5:2.5;
      context.stroke();
    }
    const labels=[];
    for(const destination of destinations){
      if(!large&&destination.kind!=='shop'&&destination.id!=='home')continue;
      const [x,y]=point(...destination.position);
      if(x<0||y<0||x>width||y>height)continue;
      const locked=destination.kind==='locked'&&!w.road;
      dot([x,y],locked?palette.locked:palette[destination.kind]||palette.site,large?4:2.7);
      if(large&&(zoom>1.15||['shop','farm','park','bridge'].includes(destination.kind)||locked||destination.id==='home')){
        context.font='12px system-ui';
        context.lineWidth=3;
        context.strokeStyle='#182921';
        const label=locked?destination.name+' · locked':destination.name;
        const widthLabel=context.measureText(label).width;
        const lx=Math.min(width-widthLabel-4,x+7);
        const ly=[y-5,y+14,y-19,y+28].find(ty=>ty>12&&ty<height-4&&
          !labels.some(([a,b,w])=>Math.abs(ty-b)<13&&lx<a+w+4&&a<lx+widthLabel+4));
        if(ly!==undefined){
          labels.push([lx,ly,widthLabel]);
          context.strokeText(label,lx,ly);
          context.fillStyle='#f5ecd9';
          context.fillText(label,lx,ly);
        }
      }
    }
    dot(point(...vehicle),'#c0d7fb',large?5:3);
    if(obj)dot(point(...obj.position),'#f7c560',large?6:4);
    if(state.waypoint)dot(point(...state.waypoint.position),'#77ead0',large?7:4);
    context.save();
    context.translate(...point(...(state.driving?active:player)));
    context.rotate(-heading);
    context.fillStyle='#fff8e8';
    context.beginPath();
    context.moveTo(0,9);
    context.lineTo(6,-6);
    context.lineTo(0,-2);
    context.lineTo(-6,-6);
    context.fill();
    context.restore();
  }
  function animate() {
    cachedFrame=0;
    if(!canvas.isConnected)return;
    zoom+=(wanted-zoom)*.28;
    render();
    if(Math.abs(wanted-zoom)>.005)cachedFrame=requestAnimationFrame(animate);
  }
  if(large){
    const coord=event=>{
      const b=canvas.getBoundingClientRect();
      return [(event.clientX-b.left)*canvas.width/b.width,(event.clientY-b.top)*canvas.height/b.height];
    };
    canvas.addEventListener('pointerdown',event=>{
      pointer={start:coord(event),last:coord(event),moved:false};
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove',event=>{
      if(!pointer)return;
      const p=coord(event);
      if(Math.hypot(p[0]-pointer.start[0],p[1]-pointer.start[1])>5)pointer.moved=true;
      if(pointer.moved){
        center=center.map((n,i)=>Math.max(-LIMIT,Math.min(LIMIT,n-(p[i]-pointer.last[i])/scale)));
        render();
      }
      pointer.last=p;
    });
    canvas.addEventListener('pointerup',event=>{
      if(!pointer?.moved){
        const [x,y]=coord(event);
        const target=destinations.find(destination=>{
          const [a,b]=point(...destination.position);
          return Math.hypot(a-x,b-y)<9;
        });
        const goal=read().obj;
        const mission=goal&&Math.hypot(point(...goal.position)[0]-x,point(...goal.position)[1]-y)<10;
        if(mission)choose({name:'Current objective',position:goal.position});
        else choose(target||{name:'Custom waypoint',position:world(x,y)});
      }
      pointer=null;
    });
    canvas.addEventListener('pointercancel',()=>{pointer=null;});
    canvas.addEventListener('wheel',event=>{
      event.preventDefault();
      wanted=Math.max(.82,Math.min(5,wanted*Math.exp(-event.deltaY*.0016)));
      if(!cachedFrame)cachedFrame=requestAnimationFrame(animate);
    },{passive:false});
  }
  return {render};
}
