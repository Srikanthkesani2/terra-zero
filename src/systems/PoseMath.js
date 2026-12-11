const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

// The joint lies on the intersection circle between the two link lengths.
export function bendJoint(origin,target,pole,a,b,joint,tip) {
  const direction=tip.copy(target).sub(origin);
  const length=clamp(direction.length(),Math.abs(a-b)+.002,a+b-.001);
  if(direction.lengthSq()<.000001)direction.set(0,-1,0);
  direction.normalize();
  joint.copy(pole).sub(origin);
  joint.addScaledVector(direction,-joint.dot(direction));
  if(joint.lengthSq()<.000001){
    joint.set(0,0,1);
    if(Math.abs(direction.z)>.95)joint.set(1,0,0);
    joint.addScaledVector(direction,-joint.dot(direction));
  }
  joint.normalize();
  const along=(a*a-b*b+length*length)/(2*length);
  const across=Math.sqrt(Math.max(0,a*a-along*along));
  joint.multiplyScalar(across).addScaledVector(direction,along).add(origin);
  tip.multiplyScalar(length).add(origin);
}
