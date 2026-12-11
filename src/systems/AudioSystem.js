export function createAudio() {
  let context, thunder = 0, engine, motor, ambience, air, filter, nextNote = 0, note = 0, foot = 0;
  function tone(frequency, length, gain, type = 'sine', when = context.currentTime) {
    if (!gain) return;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(.0001, when);
    envelope.gain.exponentialRampToValueAtTime(gain, when + .035);
    envelope.gain.exponentialRampToValueAtTime(.0001, when + length);
    oscillator.connect(envelope).connect(context.destination);
    oscillator.start(when);
    oscillator.stop(when + length);
  }
  return {
    resume() {
      if (!context) {
        context = new AudioContext();
        engine = context.createOscillator();
        engine.type = 'triangle';
        motor = context.createGain();
        motor.gain.value = 0;
        engine.connect(motor).connect(context.destination);
        engine.start();
        ambience = context.createBufferSource();
        const samples = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const channel = samples.getChannelData(0);
        for (let i=0; i<channel.length; i++) channel[i] = Math.random() * 2 - 1;
        ambience.buffer = samples;
        ambience.loop = true;
        filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        air = context.createGain();
        air.gain.value = 0;
        ambience.connect(filter).connect(air).connect(context.destination);
        ambience.start();
      }
      context.resume().catch(() => {});
    },
    cue(kind, volume) {
      if (!context || !volume) return;
      const notes = kind === 'complete' ? [392, 523, 659] : kind === 'vehicle' ? [86, 61] : kind==='horn'?[272,338]:kind==='impact'?[53,46]:[330];
      notes.forEach((frequency, i) => tone(frequency,.21,volume*.11,'triangle',context.currentTime+i*.12));
    },
    update({speed, driving, moving, indoors, weather, settings, vehicle, river, night}) {
      if (!context) return;
      const time = context.currentTime;
      motor.gain.setTargetAtTime(driving&&!indoors ? settings.effects*.047 : 0,time,.12);
      const pitch={bike:[69,9.5],scooter:[83,10],tractor:[31,4],electric:[87,4.5]}[vehicle]||[45,6];
      engine.frequency.setTargetAtTime(pitch[0]+Math.abs(speed)*pitch[1],time,.10);
      air.gain.setTargetAtTime(indoors?0:settings.ambience*(weather.rain>.5?.19:river?.17:night?.065:.10),time,.4);
      filter.frequency.setTargetAtTime(weather.rain>.5?950:river?610:night?230:310,time,.5);
      if(!indoors&&weather.name==='Storm'&&time>=thunder){
        tone(46,1.5,settings.ambience*.055,'triangle');
        thunder=time+12;
      }
      if (!indoors && time >= nextNote) {
        const pitch=[130.81,196,261.63,293.66,164.81,196,329.63,261.63][note++%8];
        tone(pitch,2.3,settings.music*.06);
        if (note%4===0 && weather.rain<.5 && !night) tone(1520,.16,settings.ambience*.03);
        nextNote=time+.8;
      }
      if (moving && !driving && !indoors && time>=foot) {
        tone(67,.12,settings.effects*.045,'triangle');
        foot=time+.31;
      }
    }
  };
}
