# haze.py : cuts the leftover-haze pictures out of three plates, plate_450.raw, plate_498.raw and plate_546.raw (see README.md)
import numpy as np,io,base64,json;from PIL import Image
W,H=1200,320;out=[];sm=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
for f in (450,498,546):
    a=np.fromfile(f'plate_{f}.raw',np.uint8).reshape(2*H,2*W,3).astype(np.float32)/255
    C=a[:H,:W]+a[H:,:W]*a[:H,W:];T=(a[:H,W:]*a[H:,W:]).mean(2)
    for x0,x1 in ((60,482),(782,1140)):
        c,t=C[:,x0:x1],T[:,x0:x1];h,w=t.shape;x=np.linspace(0,1,w)[None];y=np.linspace(0,1,h)[:,None];m=sm(x/.3)*sm((1-x)/.3)*sm(y/.45)*sm((1-y)/.10);al=1-t;col=c/np.maximum(al[...,None],.02)*(al[...,None]>.02)
        l=col.mean(2);al=al*m*(.22+.78*sm((l-.42)/.42));lum=l[...,None];col=(lum*.7+col*.3)*np.array([.86,.82,.765])*.94
        im=Image.fromarray((np.clip(np.dstack([col,al]),0,1)*255).astype(np.uint8),'RGBA');b=io.BytesIO();im.save(b,'WEBP',quality=72,method=6);out.append(base64.b64encode(b.getvalue()).decode())
json.dump(out,open('haze.json','w'));print([len(o)//1024 for o in out],'KB')
