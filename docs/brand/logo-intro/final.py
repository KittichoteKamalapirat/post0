import cv2,numpy as np,json,subprocess,os,glob
src='/home/user/anim/d1ink/d61.mp4'; os.makedirs('/tmp/ffin2',exist_ok=True)
subprocess.run(['ffmpeg','-v','error','-y','-i',src,'-vf','fps=24,format=gray','/tmp/ffin2/f%03d.png'],check=True)
ims=[cv2.imread(f,0) for f in sorted(glob.glob('/tmp/ffin2/f*.png'))]
H,W=ims[0].shape
def load(p): return cv2.resize(cv2.imread(p,0),(W,H),interpolation=cv2.INTER_AREA)
def mask(a):
    a=cv2.GaussianBlur(a,(0,0),1.3); m=(a<128).astype(np.uint8)
    n,lab,st,_=cv2.connectedComponentsWithStats(m,8)
    keep=np.zeros(n,np.uint8); keep[1:]=(st[1:,4]>=30); m=keep[lab]
    inv=1-m; n,lab,st,_=cv2.connectedComponentsWithStats(inv,8)   # fill specks of white
    small=np.zeros(n,np.uint8); small[1:]=(st[1:,4]<20); m=m|small[lab]
    return m
ms=[]
f=[x.astype(np.float32) for x in ims]
for i in range(len(f)):
    a=f[max(0,i-1)]*0.25+f[i]*0.5+f[min(len(f)-1,i+1)]*0.25
    ms.append(mask(a.astype(np.uint8)))
mS,mE=mask(load('start.png')),mask(load('end.png'))
iou=lambda a,b:(a&b).sum()/max(1,(a|b).sum())
ds=[iou(m,mS) for m in ms]; de=[iou(m,mE) for m in ms]
print('S',[round(x,2) for x in ds[:10]]); print('E',[round(x,2) for x in de[-30:]])
a=0
while ds[a]>0.88: a+=1
b=len(ms)-1
while de[b]>0.95: b-=1
print('start hold',a,'end hold from',b+1)
seq=[mS]*a+ms[a:b+1]+[mE]*(len(ms)-b-1)+[mE]*12   # extra half-second hold on the logo
def contours(m):
    cs,_=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); out=[]
    for c in cs:
        if abs(cv2.contourArea(c))<12: continue
        p=c[:,0,:].astype(float)
        if len(p)>10:
            k=4; pp=np.concatenate([p[-k:],p,p[:k]]); ker=np.ones(2*k+1)/(2*k+1)
            p=np.stack([np.convolve(pp[:,0],ker,'valid'),np.convolve(pp[:,1],ker,'valid')],1)
        p=p[::6]
        if len(p)>=3: out.append(np.round(p,1))
    return out
frames=[contours(m) for m in seq]
json.dump({'w':W,'h':H,'fps':24,'frames':[[c.tolist() for c in fr] for fr in frames]},open('pts.json','w'))
print(len(frames),'frames', W,H)
