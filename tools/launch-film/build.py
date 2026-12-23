# build.py wide.mp4 near.mp4 light.txt page.template.html page.html
# Puts both films into a page, with an index so the page can decode them itself. Needs ffmpeg and numpy.
import base64,re,sys,json,subprocess,struct
from boxes import boxes
def nals(b,o,n):
    e=o+n
    while o<e:
        yield o;o+=4+int.from_bytes(b[o:o+4],'big')
def pack(path):
    b=open(path,'rb').read();q=json.loads(subprocess.run(['ffprobe','-v','error','-select_streams','v','-show_packets','-show_entries','packet=pos,size,pts_time,flags:stream=width,height','-show_streams','-of','json',path],capture_output=True,text=True).stdout)
    P=q['packets'];st=q['streams'][0];size=[int(p['size']) for p in P];pos=[int(p['pos']) for p in P];assert all(pos[i]+size[i]==pos[i+1] for i in range(len(P)-1)),'not contiguous'
    K=[i for i,p in enumerate(P) if 'K' in p['flags']]+[len(P)];show=[]     # order inside each closed group of pictures, so a splice cannot upset it
    for a0,a1 in zip(K,K[1:]):
        t=[float(p['pts_time']) for p in P[a0:a1]];assert len(set(t))==len(t);o=sorted(t);show+=[a0+o.index(x) for x in t]
    assert sorted(show)==list(range(len(P)))
    i=b.index(b'avcC');n=struct.unpack('>I',b[i-4:i])[0];a=b[i+4:i-4+n]
    return json.dumps(dict(data=base64.b64encode(b).decode(),setup=base64.b64encode(a).decode(),codec='avc1.%02x%02x%02x'%(a[1],a[2],a[3]),pw=st['width'],ph=st['height'],start=pos[0],sizes=size,show=show,keys=[i for i,p in enumerate(P) if 'K' in p['flags']],spare=[i for i,p in enumerate(P) if all(((b[o+4]>>5)&3)==0 for o in nals(b,int(p['pos']),int(p['size'])) if b[o+4]&31 in (1,5))],box=boxes(path)),separators=(',',':'))
w,n,log=sys.argv[1:4]
L=[float(m.group(1)) for m in re.finditer(r'^L \d+ -?[\d.]+ ([\d.]+)',open(log).read(),re.M)]
if len(L)<571: L=L[:234]+[x for v in L[234:] for x in (v,v)][1:338]     # after 10 s only every second frame was lit
L=(L+[0]*571)[:571];pk=sorted(L)[int(len(L)*.97)]
src,dst=sys.argv[4:6];s=open(src).read()
s=s.replace('@@HAZE@@',','.join('"'+x+'"' for x in json.load(open('haze.json'))))
for k,v in {'WIDE':pack(w),'NEAR':pack(n),'LIGHT':','.join('%.2f'%min(1.2,x/pk) for x in L)}.items(): s=s.replace('@@'+k+'@@',v)
assert '@@' not in s; open(dst,'w').write(s);print('built %.1f MB'%(len(s)/1e6),'light at each second',[round(x/pk,2) for x in L[::24]])
