import { isRoad, LIMIT } from '../world/Layout.js';

const cellSize = 2;
const furthest = Math.floor(LIMIT/cellSize);
const distance = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const gridKey = (x,z)=>(x+furthest)*(furthest*2+1)+z+furthest;

function queue() {
  const heap=[];
  return {
    get length(){return heap.length;},
    push(entry){
      let i=heap.push(entry)-1;
      while(i>0){
        const parent=(i-1)>>1;
        if(heap[parent].score<=entry.score)break;
        heap[i]=heap[parent];
        i=parent;
      }
      heap[i]=entry;
    },
    pop(){
      const first=heap[0],last=heap.pop();
      if(!heap.length)return first;
      let i=0;
      while(i*2+1<heap.length){
        let child=i*2+1;
        if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++;
        if(heap[child].score>=last.score)break;
        heap[i]=heap[child];
        i=child;
      }
      heap[i]=last;
      return first;
    }
  };
}

export function findRoute(start,goal,{blocks,world,driving=false,radius=driving?.8:.36}) {
  if(goal.some(n=>Math.abs(n)>LIMIT))return null;
  const valid=(x,z)=>!blocks(x,z,radius,world,driving);
  const line=(a,b)=>{
    const steps=Math.ceil(distance(a,b)/.75);
    for(let i=1;i<=steps;i++){
      const t=i/steps;
      if(!valid(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))return false;
    }
    return true;
  };
  function snap(point,allowNearby) {
    const x=Math.round(point[0]/cellSize),z=Math.round(point[1]/cellSize);
    const candidates=[];
    for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){
      const a=x+dx,b=z+dz,p=[a*cellSize,b*cellSize];
      if(Math.abs(a)>furthest||Math.abs(b)>furthest||!valid(...p))continue;
      if(line(p,point)||allowNearby)candidates.push({x:a,z:b,p,d:distance(p,point)});
    }
    return candidates.sort((a,b)=>a.d-b.d)[0];
  }
  const begin=snap(start,false), end=snap(goal,valid(...goal)===false&&driving===false);
  if(!begin||!end)return null;
  const first=gridKey(begin.x,begin.z), last=gridKey(end.x,end.z);
  const open=queue(), records=new Map();
  const root={...begin,id:first,g:0,score:distance(begin.p,end.p),previous:null};
  records.set(first,root);
  open.push(root);
  while(open.length){
    const current=open.pop();
    if(records.get(current.id)!==current)continue;
    if(current.id===last){
      const result=[];
      for(let it=current;it;it=it.previous)result.push(it.p);
      result.reverse();
      if(line(end.p,goal))result.push(goal);
      return [start,...result].filter((p,index,array)=>index===0||distance(p,array[index-1])>.05);
    }
    for(const [dx,dz] of directions){
      const x=current.x+dx,z=current.z+dz,p=[x*cellSize,z*cellSize];
      if(Math.abs(x)>furthest||Math.abs(z)>furthest||!line(current.p,p))continue;
      const roadCost=driving&&!isRoad(...p)?3.6:1;
      const g=current.g+Math.hypot(dx,dz)*cellSize*roadCost;
      const id=gridKey(x,z);
      if(g>=(records.get(id)?.g??Infinity))continue;
      const node={x,z,p,id,g,score:g+distance(p,end.p),previous:current};
      records.set(id,node);
      open.push(node);
    }
  }
  return null;
}

export function navigationInstruction(route,heading) {
  if(!route?.length)return null;
  const target=route.find(p=>distance(p,route[0])>3.5)||route.at(-1);
  const angle=Math.atan2(target[0]-route[0][0],target[1]-route[0][1]);
  const turn=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));
  const direction=Math.abs(turn)>2.3?'Turn around':turn<-.45?'Bear right':turn>.45?'Bear left':'Continue';
  const meters=route.slice(1).reduce((sum,p,i)=>sum+distance(p,route[i]),0);
  return {turn,direction,meters:Math.round(meters)};
}
