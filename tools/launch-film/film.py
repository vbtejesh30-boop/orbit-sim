# film.py near.mp4 wide.mp4 : lights every cube once, films it from both cameras, encodes both films
# full rate until 8 s after ignition, then every second frame with the one between made by optical flow
import sys,subprocess,threading,queue,numpy as np,cv2
OUT=sys.argv[1:3];SEG=[int(x) for x in sys.argv[3:5]];CRF=['14','14'] if SEG else ['29','28'];VIEW=[(840,[-46,54,0,50]),(900,[-120,120,0,128])];FULL,END=42+8*24,570
DIM=[(W,int(W*(v[3]-v[2])/(v[1]-v[0])/2+.5)*2) for W,v in VIEW];log=open(OUT[0]+'.log','w')
def encoder(W,H,out,crf): return subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{2*W}x{2*H}','-r','24','-i','-','-vf','gblur=sigma=0.4,hqdn3d=1.2:1:2.5:2.5,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','medium','-aq-mode','3','-crf',crf,'-g','24','-bf','2','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-movflags','+faststart',out],stdin=subprocess.PIPE)
enc=[encoder(*DIM[i],OUT[i],CRF[i]) for i in (0,1)];qs=[queue.Queue(6) for _ in OUT]
def worker(i):
  W,H=DIM[i];dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST);yy,xx=np.mgrid[0:2*H,0:2*W].astype(np.float32);prev=None
  def mid(a,b):
    f=dis.calc(cv2.cvtColor(a,cv2.COLOR_RGB2GRAY),cv2.cvtColor(b,cv2.COLOR_RGB2GRAY),None)
    A=cv2.remap(a,xx-.5*f[...,0],yy-.5*f[...,1],cv2.INTER_LINEAR);B=cv2.remap(b,xx+.5*f[...,0],yy+.5*f[...,1],cv2.INTER_LINEAR);return cv2.addWeighted(A,.5,B,.5,0)
  while True:
    it=qs[i].get()
    if it is None: break
    k,d=it;d=np.frombuffer(d,np.uint8).reshape(2*H,2*W,3)
    if k>FULL and prev is not None: enc[i].stdin.write(mid(prev,d).tobytes())
    if not (SEG and k==SEG[1]): enc[i].stdin.write(d.tobytes())   # a patch ends just before the next full picture
    prev=d
  enc[i].stdin.close();enc[i].wait()
th=[threading.Thread(target=worker,args=(i,)) for i in (0,1)];[t.start() for t in th]
for a,b,st in (((0,FULL,1),(FULL,END+1,2)) if not SEG else ((SEG[0],SEG[1]+1,2),)):
  p=subprocess.Popen(['./rend','cubes',str(a),str(b),str(st),'-46','54','0','50','840','.8','900'],stdout=subprocess.PIPE,stderr=log);k=a
  while True:
    d=[p.stdout.read(W*H*12) for W,H in DIM]
    if len(d[1])<DIM[1][0]*DIM[1][1]*12: break
    for i in (0,1): qs[i].put((k,d[i]))
    k+=st
[q.put(None) for q in qs];[t.join() for t in th];log.close();print('done')
