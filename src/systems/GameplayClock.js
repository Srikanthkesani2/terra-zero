// Sample the previous interval with its own active flag and speed. Sampling
// at input boundaries excludes paused, hidden and menu time from both clocks.
export function createGameplayClock(initialTime) {
  let boundary=initialTime;
  let scale=0;
  return {
    sample(now,active,speed=1){
      const delta=Math.max(0,now-boundary)*.001*scale;
      boundary=Math.max(boundary,now);
      scale=active?speed:0;
      return delta;
    },
    reset(now,active,speed=1){
      boundary=now;
      scale=active?speed:0;
    }
  };
}
