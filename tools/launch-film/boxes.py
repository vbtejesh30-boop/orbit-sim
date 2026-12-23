# boxes.py film.mp4 : for every picture, the part of each layer that has anything in it (in 1/32 of the layer)
import sys,subprocess,json,numpy as np
def boxes(path):
    q=json.loads(subprocess.run(['ffprobe','-v','error','-select_streams','v','-show_entries','stream=width,height','-of','json',path],capture_output=True,text=True).stdout)['streams'][0];w,h=q['width'],q['height'];s=4;W,H=w//s,h//s
    raw=subprocess.run(['ffmpeg','-v','error','-i',path,'-vf',f'scale={W}:{H}:flags=area:in_range=tv:out_range=pc,format=gray','-f','rawvideo','-'],capture_output=True).stdout;a=np.frombuffer(raw,np.uint8).reshape(-1,H,W).astype(int);hw,hh=W//2,H//2;out=[]
    for f in a:
        row=[]
        for l in (0,1):
            c=f[l*hh:(l+1)*hh,:hw];t=f[l*hh:(l+1)*hh,hw:2*hw];m=(c>4)|(t<244);m[[0,-1]]&=(c[[0,-1]]>12)|(t[[0,-1]]<235);m[:,[0,-1]]&=(c[:,[0,-1]]>12)|(t[:,[0,-1]]<235)
            if not m.any(): row+=[0,0,0,0];continue
            ys=np.where(m.any(1))[0];xs=np.where(m.any(0))[0];row+=[int(xs[0]*32/hw),int(ys[0]*32/hh),min(32,int(np.ceil((xs[-1]+1)*32/hw))),min(32,int(np.ceil((ys[-1]+1)*32/hh)))]
        out.append(row)
    n=len(out);res=[]       # a little slack, and the neighbours' boxes too, so nothing is ever cut
    for i in range(n):
        r=[]
        for l in (0,4):
            g=[out[k][l:l+4] for k in range(max(0,i-2),min(n,i+3)) if out[k][l+2]>out[k][l]]
            r+=[0,0,0,0] if not g else [max(0,min(x[0] for x in g)-1),max(0,min(x[1] for x in g)-1),min(32,max(x[2] for x in g)+1),min(32,max(x[3] for x in g)+1)]
        res.append(r)
    return res
if __name__=='__main__':
    for p in sys.argv[1:]:
        b=boxes(p);area=lambda r:((r[2]-r[0])*(r[3]-r[1])+(r[6]-r[4])*(r[7]-r[5]))/2048;print(p,len(b),'average share drawn',round(sum(map(area,b))/len(b),2),[b[i] for i in (20,90,200,330,450)])
