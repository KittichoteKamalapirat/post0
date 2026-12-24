import cv2,numpy as np,subprocess,sys,json
k=sys.argv[1]
CFG={'ip':dict(f='/mnt/project-files/demo-videos/final/post0-iphone-demo-final.mp4',c=633,r=633,e=698,ef=705,hat=(720,382,838,460),dark=False,vo='/mnt/project-files/demo-videos/voice/iphone-tessa.mp3',off=0.5,split=21.0),
     'l1':dict(f='/mnt/project-files/launch-kit/staub-c/videos/post0-launch-1-walkthrough.mp4',c=1358,r=1366,e=1374,ef=1380,flat=True,hat=(726,388,842,464),dark=False,vo='/mnt/project-files/launch-kit/source/vo1.mp3',off=0.3,split=45.2),
     'l2':dict(f='/mnt/project-files/launch-kit/staub-c/videos/post0-launch-2-announcement.mp4',c=580,r=592,e=596,ef=605,flat=True,hat=(634,369,790,471),dark=True,vo='/mnt/project-files/launch-kit/source/vo2.mp3',off=0.3,split=19.25)}[k]
W,H=1920,1080; FPS=30; INS=72; MOVE=18; XF=3; S0=0.6
c,r,e=CFG['c'],CFG['r'],CFG['e']; hx0,hy0,hx1,hy1=CFG['hat']
ink=np.array([251,251,251] if CFG['dark'] else [0,0,0],np.float32)
# sting frames (alpha only), scaled about frame centre
def sting_alpha(i):
    a=cv2.imread(f'/tmp/rnd/f{min(i,135):03d}.png',-1)[:,:,3]
    s=cv2.resize(a,None,fx=S0,fy=S0,interpolation=cv2.INTER_AREA)
    out=np.zeros((H,W),np.uint8); y=(H-s.shape[0])//2; x=(W-s.shape[1])//2
    out[y:y+s.shape[0],x:x+s.shape[1]]=s; return out
last=cv2.imread('/tmp/rnd/f135.png',-1)[:,:,3]; ys,xs=np.nonzero(last>8)
lx0,lx1,ly0,ly1=xs.min(),xs.max()+1,ys.min(),ys.max()+1; hatA=last[ly0:ly1,lx0:lx1]
# start box (scaled about centre) and target box
def sbox(v,cen): return cen+(v-cen)*S0
B0=np.array([sbox(lx0,W/2),sbox(ly0,H/2),sbox(lx1,W/2),sbox(ly1,H/2)]); B1=np.array([hx0,hy0,hx1,hy1],float)
ease=lambda t: 4*t**3 if t<.5 else 1-(-2*t+2)**3/2
def draw_hat(plate,box,alpha_mul=1.0):
    x0,y0,x1,y1=box; w=x1-x0; h=y1-y0
    # render at subpixel: resize to ceil size then warp
    M=np.array([[w/hatA.shape[1],0,x0],[0,h/hatA.shape[0],y0]],np.float32)
    a=cv2.warpAffine(hatA,M,(W,H),flags=cv2.INTER_AREA if w<hatA.shape[1] else cv2.INTER_LINEAR).astype(np.float32)/255*alpha_mul
    return (plate*(1-a[...,None])+ink*a[...,None])
def comp(plate,a):
    a=a.astype(np.float32)[...,None]/255; return plate*(1-a)+ink*a
dec=subprocess.Popen(['ffmpeg','-v','error','-i',CFG['f'],'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-crf','16','-preset','medium','-pix_fmt','yuv420p',f'out/{k}_v.mp4'],stdin=subprocess.PIPE)
rd=lambda: np.frombuffer(dec.stdout.read(W*H*3),np.uint8).reshape(H,W,3) if True else None
# need end frame (after e) region: read on the fly; keep frames list small
pad=6; R=(slice(hy0-pad,hy1+pad),slice(hx0-pad,hx1+pad))
subprocess.run(['ffmpeg','-v','error','-y','-i',CFG['f'],'-vf',f"select=eq(n\\,{CFG['ef']})",'-vsync','0','-frames:v','1',f'end_{k}.png'],check=True)
endf=cv2.cvtColor(cv2.imread(f'end_{k}.png'),cv2.COLOR_BGR2RGB).astype(np.float32)
i=0; plate=None; land=r+MOVE; stop=max(e,land)+XF
while True:
    buf=dec.stdout.read(W*H*3)
    if len(buf)<W*H*3: break
    fr=np.frombuffer(buf,np.uint8).reshape(H,W,3)
    if c<=i<r: i+=1; continue
    if i==r:
        plate=fr.astype(np.float32)
        if CFG.get('flat'): plate[:]=np.median(fr.reshape(-1,3),0)
        for j in range(INS):
            a=sting_alpha(int(j/FPS*48))
            if j<4: a=(a.astype(np.float32)*(j+1)/5).astype(np.uint8)
            enc.stdin.write(np.clip(comp(plate,a),0,255).astype(np.uint8).tobytes())
    if r<=i<stop:
        f=fr.astype(np.float32); f[R]=plate[R]
        if i<land:
            t=ease((i-r+1)/MOVE); out=draw_hat(f,B0+(B1-B0)*t)
        else:
            out=f.copy(); out[R]=endf[R]
            if i<land+XF:
                mine=draw_hat(f,B1); w=(i-land+1)/(XF+1); out=mine*(1-w)+out*w
        if i>=e and i>=land+XF: out=fr
        fr=np.clip(out,0,255).astype(np.uint8)
    enc.stdin.write(np.ascontiguousarray(fr).tobytes()); i+=1
enc.stdin.close(); enc.wait()
VD=(i-(r-c)+INS)/FPS
D=(INS-(r-c))/FPS; S=CFG['split']; o=CFG['off']
# voice-only: vo delayed by off, split at S (video time), insert D silence
subprocess.run(['ffmpeg','-v','error','-y','-i',CFG['vo'],'-filter_complex',
 f"[0:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(o*1000)}:all=1,asplit[a][b];[a]atrim=0:{S}[p];[b]atrim={S},asetpts=PTS-STARTPTS,adelay={int(D*1000)}:all=1[q];[p][q]concat=n=2:v=0:a=1,apad=whole_dur={VD}[o]",
 '-map','[o]','-c:a','pcm_s16le','-t',str(VD),f'out/{k}_vo.wav'],check=True)
subprocess.run(['ffmpeg','-v','error','-y','-i',f'out/{k}_v.mp4','-i',f'out/{k}_vo.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-shortest',f'out/{k}_vv.mp4'],check=True)
print(k,'frames',i,'done')
