import numpy as np, wave, subprocess, os
sr=22050
def song(out,chords,tempo,lead):
    beat=60/tempo; dur=beat*4*len(chords)*2; n=round(dur*sr); mix=np.zeros((n,2))
    def tone(note,at,length,volume,pan,kind):
        count=round(length*sr); t=np.arange(count)/sr; f=440*2**((note-69)/12)
        if kind=="pad":
            env=np.minimum(1,t/.45)*np.minimum(1,(length-t)/.7); sig=(np.sin(2*np.pi*f*t)+.32*np.sin(2*np.pi*f*2.003*t)+.15*np.sin(2*np.pi*f*.5*t))*env
        else:
            env=(1-np.exp(-t*32))*np.exp(-t*2.0)*np.minimum(1,(length-t)/.15);sig=(np.sin(2*np.pi*f*t)+.23*np.sin(2*np.pi*f*2*t))*env
        indices=(np.arange(count)+round(at*sr))%n
        mix[indices,0]+=sig*volume*(1-pan)*.8;mix[indices,1]+=sig*volume*pan*.8
    for k,ch in enumerate(chords*2):
        pos=k*beat*4
        for i,note in enumerate(ch):tone(note,pos,beat*5,.12,.25+i*.24,"pad")
        for j,note in enumerate(lead[k%len(lead)]):
            tone(note,pos+j*beat,beat*1.8,.17,.3+.3*(j%2),"pluck")
    mix*=.78/max(np.max(np.abs(mix)),.78)
    temp='/tmp/v8_track.wav'
    with wave.open(temp,'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((mix*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',temp,'-c:a','libvorbis','-q:a','4',out],check=True)
song('assets/surface-journey.ogg',[(48,55,60),(50,57,62),(45,52,57),(46,53,58)],76,[[72,76,79,76],[74,77,81,77],[69,72,76,72],[70,74,77,74]])
song('assets/mission-control.ogg',[(45,52,57),(41,48,53),(48,55,60),(43,50,55)],88,[[69,72,76,72],[65,69,72,69],[67,72,76,79],[67,71,74,71]])
