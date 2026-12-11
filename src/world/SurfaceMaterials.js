import * as THREE from 'three';

const paths=import.meta.glob('../assets/surfaces/*.jpg',{eager:true,query:'?url',import:'default'});
const textures=new Map(), loader=new THREE.TextureLoader();
function texture(name,color){
  if(!textures.has(name)){
    const result=loader.load(paths[`../assets/surfaces/${name}.jpg`]);
    result.wrapS=result.wrapT=THREE.RepeatWrapping;
    result.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
    result.anisotropy=4;
    textures.set(name,result);
  }
  return textures.get(name);
}
export function surface(name,color,roughness=.85){
  return new THREE.MeshStandardMaterial({
    color,roughness,map:texture(name+'-albedo',true),
    normalMap:texture(name+'-normal',false),normalScale:new THREE.Vector2(.43,.43)
  });
}
