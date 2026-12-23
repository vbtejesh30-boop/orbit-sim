// Lights a cube of smoke and fire and films it from the side: a layer behind the rocket and one in front.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <zlib.h>
#include <omp.h>
#include <immintrin.h>
typedef float F;
#define PF _Pragma("omp parallel for schedule(dynamic,4)")
static const F X0=-120,Z0=-24;static int NX,NY,NZ,HX,HY,HZ;static F h;static F *T,*S,*K,*D[6],*so,*tau,*sky,*em,*e2,*sg;
static F cl(F x,F a,F b){return x<a?a:x>b?b:x;} static F sm(F x){x=cl(x,0,1);return x*x*(3-2*x);} static F ramp(F t,F a,F b){return sm((t-a)/(b-a));}
static inline F tri(const F*f,F x,F y,F z,int nx,int ny,int nz){x=cl(x,0,nx-1.001f);y=cl(y,0,ny-1.001f);z=cl(z,0,nz-1.001f);int i=x,j=y,k=z;F a=x-i,b=y-j,c=z-k;const F*q=f+(size_t)k*nx*ny+(size_t)j*nx+i;size_t sy=nx,sz=(size_t)nx*ny;
 F q0=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[sy]*(1-a)+q[sy+1]*a)*b;q+=sz;F q1=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[sy]*(1-a)+q[sy+1]*a)*b;return q0*(1-c)+q1*c;}
typedef float v4 __attribute__((vector_size(16)));typedef float v8 __attribute__((vector_size(32)));static v4*GV;static unsigned*NV;static v8*HV;
#define VTRI(NAME,VT) static inline VT NAME(const VT*f,F x,F y,F z,int nx,int ny,int nz){x=cl(x,0,nx-1.001f);y=cl(y,0,ny-1.001f);z=cl(z,0,nz-1.001f);int i=x,j=y,k=z;F a=x-i,b=y-j,c=z-k;const VT*q=f+(size_t)k*nx*ny+(size_t)j*nx+i;size_t sy=nx,sz=(size_t)nx*ny;VT q0=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[sy]*(1-a)+q[sy+1]*a)*b;q+=sz;VT q1=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[sy]*(1-a)+q[sy+1]*a)*b;return q0*(1-c)+q1*c;}
VTRI(tri4,v4) VTRI(tri8,v8)
#define NN 128
static F *noi; // tiling billow noise, period 32 m at scale 4
static unsigned hsh(int a,int b,int c){unsigned n=a*374761393u+b*668265263u+c*1440662683u;n=(n^(n>>13))*1274126177u;return n^(n>>16);}
static void mknoise(){noi=malloc(NN*NN*NN*4ul);F*q=noi;static const int fr[4]={8,16,32,64};static const F am[4]={.46f,.28f,.17f,.09f};
 PF for(int k=0;k<NN;k++)for(int j=0;j<NN;j++)for(int i=0;i<NN;i++){F s=0;for(int o=0;o<4;o++){int f=fr[o];F x=(F)i*f/NN,y=(F)j*f/NN,z=(F)k*f/NN;int a=x,b=y,c=z;F m=9;for(int n=0;n<27;n++){int A=a+n%3-1,B=b+n/3%3-1,C=c+n/9-1;unsigned g=hsh((A+f)%f,(B+f)%f,(C+f)%f+o*77);F dx=A+(g&1023)/1023.f-x,dy=B+(g>>10&1023)/1023.f-y,dz=C+(g>>20&1023)/1023.f-z,d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}s+=am[o]*(1-cl(sqrtf(m)*1.05f,0,1));}q[((size_t)k*NN+j)*NN+i]=s;}
 // even spread 0..1
 double m=0,v=0;size_t n=NN*NN*NN;for(size_t i=0;i<n;i++)m+=q[i];m/=n;for(size_t i=0;i<n;i++)v+=(q[i]-m)*(q[i]-m);v=sqrt(v/n);for(size_t i=0;i<n;i++)q[i]=cl(.5+(q[i]-m)/v*.22,0,1);}
static inline F nz3(F x,F y,F z){F s=4;x*=s;y*=s;z*=s;F fx=floorf(x),fy=floorf(y),fz=floorf(z),a=x-fx,b=y-fy,c=z-fz;int i=(int)fx&127,j=(int)fy&127,k=(int)fz&127,i1=(i+1)&127,j1=(j+1)&127,k1=(k+1)&127;
 #define Q(I,J,L) noi[((size_t)(L)*NN+(J))*NN+(I)]
 return ((Q(i,j,k)*(1-a)+Q(i1,j,k)*a)*(1-b)+(Q(i,j1,k)*(1-a)+Q(i1,j1,k)*a)*b)*(1-c)+((Q(i,j,k1)*(1-a)+Q(i1,j,k1)*a)*(1-b)+(Q(i,j1,k1)*(1-a)+Q(i1,j1,k1)*a)*b)*c;}
static inline v4 nv(F x,F y,F z){x*=4;y*=4;z*=4;F fx=floorf(x),fy=floorf(y),fz=floorf(z),a=x-fx,b=y-fy,c=z-fz;int i=(int)fx&127,j=(int)fy&127,k=(int)fz&127,i1=(i+1)&127,j1=(j+1)&127,k1=(k+1)&127;
 #define QV(I,J,L) (v4)_mm_cvtepi32_ps(_mm_cvtepu8_epi32(_mm_cvtsi32_si128(NV[((size_t)(L)*NN+(J))*NN+(I)])))
 return (1/255.f)*(((QV(i,j,k)*(1-a)+QV(i1,j,k)*a)*(1-b)+(QV(i,j1,k)*(1-a)+QV(i1,j1,k)*a)*b)*(1-c)+((QV(i,j,k1)*(1-a)+QV(i1,j,k1)*a)*(1-b)+(QV(i,j1,k1)*(1-a)+QV(i1,j1,k1)*a)*b)*c);}
static void mkvec(){NV=malloc(NN*NN*NN*4ul);PF for(int k=0;k<NN;k++)for(int j=0;j<NN;j++)for(int i=0;i<NN;i++){F X=i*.25f,Y=j*.25f,Z=k*.25f;v4 q={nz3(X,Y,Z),nz3(X+17,Y+5,Z+9),nz3(X+7,Y+23,Z+1),nz3(X+.56f*.8f*.42f,Y+.62f*.8f*.42f,Z+.55f*.8f*.42f)};unsigned w=0;for(int m=0;m<4;m++)w|=(unsigned)(cl(q[m],0,1)*255+.5f)<<(8*m);NV[((size_t)k*NN+j)*NN+i]=w;}}
static F film(F x){x=x<0?0:x;return cl((x*(2.51f*x+.03f))/(x*(2.43f*x+.59f)+.14f),0,1);} static F gam(F x){return powf(cl(x,0,1),1/2.2f);}
// ---- water: every drop flies its own path. Two sheets: in front of the rocket (z = +13) and behind it (z = -13).
#define PRE 42      // film pictures before ignition: the pumps start first
#define ZW 13.f
typedef struct{F x,y,a,v,fat;int front;F fl;}Jet;
static const Jet JETS[]={{-21.6f,12.5f,51,12.6f,.72f,1,11},{-11.6f,12.3f,118,9.4f,.5f,0,11},{-13,12.2f,60,8.4f,.5f,1,11},{18.2f,12.5f,130,11.8f,.72f,1,11},{11.4f,12.3f,60,9.4f,.5f,0,11},{12.8f,12.2f,119,8.2f,.5f,1,11},
 {-51,1.8f,50,17.4f,1.25f,1,0},{-45,1.6f,63,16.8f,1.1f,0,0},{-37,1.4f,41,13.4f,.95f,1,0},{62,1.8f,130,17.4f,1.25f,1,0},{56,1.6f,117,16.8f,1.1f,0,0},{48,1.4f,139,13.4f,.95f,1,0}};
static F *wD[2],*wH[2];static int hw,hh;
static inline F h1(unsigned a,unsigned k){a^=k*2654435761u;a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;a^=a>>16;return (a&0xffffff)/16777216.f;}
static F lat(int i,int j,int k){return h1((unsigned)(i*73856093)^(unsigned)(j*19349663)^(unsigned)(k*83492791),7);}
static F v3(F x,F y,F z){int i=floorf(x),j=floorf(y),k=floorf(z);F a=sm(x-i),b=sm(y-j),c=sm(z-k);F q00=lat(i,j,k)*(1-a)+lat(i+1,j,k)*a,q10=lat(i,j+1,k)*(1-a)+lat(i+1,j+1,k)*a,q01=lat(i,j,k+1)*(1-a)+lat(i+1,j,k+1)*a,q11=lat(i,j+1,k+1)*(1-a)+lat(i+1,j+1,k+1)*a;return ((q00*(1-b)+q10*b)*(1-c)+(q01*(1-b)+q11*b)*c)*2-1;}
static inline void put1(F*b,int W,int H,F x,F y,F w){x-=.5f;y-=.5f;int i=floorf(x),j=floorf(y);if(i<0||j<0||i>=W-1||j>=H-1)return;F a=x-i,c=y-j;F*p=b+(size_t)j*W+i;p[0]+=w*(1-a)*(1-c);p[1]+=w*a*(1-c);p[W]+=w*(1-a)*c;p[W+1]+=w*a*c;}
static F hotAt(F x,F y,F z){if(!T)return 0;return tri(T,(x-X0)/h-.5f,y/h-.5f,(z-Z0)/h-.5f,NX,NY,NZ);}
static void water(F tw,F ax,F by,F px,int W,int H,int gas){ // tw: seconds since the pumps started
 hw=W/4+2;hh=H/4+2;if(!wD[0])for(int l=0;l<2;l++){wD[l]=malloc(1100ul*700*4);wH[l]=malloc(400ul*400*4);}
 for(int l=0;l<2;l++){memset(wD[l],0,(size_t)W*H*4);memset(wH[l],0,(size_t)hw*hh*4);} if(tw<=0)return;
 #pragma omp parallel for schedule(dynamic,1)
 for(int l=0;l<2;l++){F*D=wD[l],*M=wH[l];const F s0=.0017f,W0=s0/(px*px),zz=l?-ZW:ZW;
  for(int q=0;q<12;q++){const Jet*J=&JETS[q];if(J->front==l)continue;F ca=cosf(J->a*.0174533f),sa=sinf(J->a*.0174533f),vx=J->v*ca,vy=J->v*sa,hh0=J->y-J->fl,life=(vy+sqrtf(vy*vy+19.6f*hh0))/9.8f;int N=5.2f*J->fat*J->v*life/s0;F rate=N/life;long first=floorf(tw*rate);int tot=N*1.55f;
   for(int i=0;i<tot;i++){long id=first-i;if(id<0)break;F born=id/rate,age=tw-born;unsigned g=(unsigned)id*2+q*7919u*4096u;F on=sm(born/.7f);if(h1(g,1)>.25f+.75f*on)continue;F p1=h1(g,2)*6.2832f,rr=sqrtf(h1(g,3)),cx=cosf(p1)*rr,sx=sinf(p1)*rr;
    F B=born*(9+3/J->fat)+q*31,n1=v3(B,cx*1.1f,sx*1.1f),n2=v3(B*2.9f+7,cx*2.3f+5,sx*2.3f),n3=v3(B*2.3f+50,cx*2+9,sx*2),n4=v3(B*7,cx*5+3,sx*5+q),ga=h1(g,4)-.5f,gb=h1(g,5)-.5f,small=h1(g,6);small=small*small*small*small;
    F pw=J->v*(.62f+.38f*on)*(1+.060f*n1+.075f*n3+.045f*n4+.05f*ga),sd=J->v*(.050f*n2+.045f*n4+.040f*gb*(.4f+small)),kd=.03f+.55f*small,dd=(1-expf(-kd*age))/kd,off=cx*J->fat*.42f;
    F ux=ca*pw-sa*sd,uy=sa*pw+ca*sd,x=J->x-sa*off+ux*dd,y=J->y+ca*off+uy*dd-4.9f*age*age*(1-.3f*kd),e=expf(-kd*age),wx=ux*e,wy=uy*e-9.8f*age*(1-.35f*kd),wt=W0;
    {F far=age/life,tear=v3(born*26+q*9,cx*2.2f,sx*2.2f)*.55f+v3(born*61+3,cx*4.6f+q,sx*4.6f)*.45f;wt*=sm((tear+.62f-.55f*sm(far*1.5f))*2.6f)*(1+.5f*far);F hv=h1(g,14);wt*=.42f+4.2f*hv*hv*hv*hv*hv*hv;}
    if(y<J->fl){ // it has landed: some of it leaps up again
     if(h1(g,8)>.42f)continue;F hx=J->fl+.02f,disc=uy*uy+19.6f*(J->y-hx),tl=(uy+sqrtf(disc>0?disc:0))/9.8f,a2=age-tl;if(a2<0||a2>.95f)continue;F r1=h1(g,9)-.5f,r2=h1(g,10);wx=ux*.22f+r1*7.5f;wy=1.2f+4.4f*r2*r2*(.55f+.55f*J->fat);x=J->x+ux*tl*.985f+wx*a2;y=hx+wy*a2-4.9f*a2*a2;wy-=9.8f*a2;if(y<hx)continue;wt*=.8f;}
    if(gas&&(i&3)==0){}
    if(gas){F hot=hotAt(x,y,zz*.6f);if(hot>.16f+.25f*h1(g,11))continue;}
    F X=(x-ax)/px,Y=(by-y)/px,bx=wx*.016f/px,byy=-wy*.016f/px;put1(D,W,H,X,Y,wt*.34f);put1(D,W,H,X-bx,Y-byy,wt*.33f);put1(D,W,H,X-2*bx,Y-2*byy,wt*.33f);
    if((id&15)==0){F mx=J->x+(x-J->x)*.93f+.9f*age,my=y+.35f*age;put1(M,hw,hh,(mx+(h1(g,12)-.5f)*(.6f+1.6f*age)-ax)/px/4,(by-(my+(h1(g,13)-.4f)*(.5f+1.3f*age)))/px/4,W0*(.10f+.16f*age));}
   }
   // mist hanging where it lands
   F xl=J->x+vx*life*.95f;for(int i=0;i<2600;i++){unsigned g=i*13u+q*977u;F L2=2.6f+1.8f*h1(g,1),c=tw/L2+h1(g,2);if(tw-life<.1f)break;int cy=floorf(c);F f=c-cy;unsigned k=g+cy*7717u;if((cy-h1(g,2))*L2+0<life-L2*f&&tw<life+L2)if(f*L2>tw-life)continue;F a=f*L2,x=xl+(h1(k,3)-.5f)*(2.5f+3.5f*J->fat)+(h1(k,4)-.5f)*2.6f*a+1.1f*a,y=J->fl+.2f+(.4f+2.1f*h1(k,5)*J->fat)*sqrtf(a);put1(M,hw,hh,(x-ax)/px/4,(by-y)/px/4,W0*11*J->fat*(1-f)*sm(f*6)*(J->fl==0?1-ramp(tw,PRE/24.f+.6f,PRE/24.f+1.5f):1));}
  }
  // the curtain under the platform, and water running off its edges
  int NC=52000;for(int i=0;i<NC;i++){unsigned g=i*3u+l*999983u;F a=h1(g,1),x,top;int edge=i<NC*.30f;if(edge){x=(a<.5f?-23.15f-.5f*a:34.95f+.5f*a)+.0f;top=10.9f;}else{F b=h1(g,2);int m=(int)(a*68);F pipe=m<25?-21.5f+m*.54f:8.5f+(m-25)*.585f;x=pipe+(b-.5f)*.30f;top=7.7f;if(h1(m*31u+l,9)<h1(g,15)*.75f)continue;}
   F Tt=sqrtf(2*top/9.8f),c=tw/Tt+h1(g,3);int cy=floorf(c);F f=c-cy,born=tw-f*Tt;if(born<.35f+.5f*h1(g,4))continue;unsigned k=g+cy*7717u;F ag=f*Tt,n=v3(born*5+(edge?0:floorf(x*1.0f)*3.1f),x*.7f,l*9),x1=x+(h1(k,5)-.5f)*.55f*ag+.30f*n*ag+(edge?(a<.5f?-1:1)*.5f*ag:0),y=top-4.9f*ag*ag-h1(k,6)*.4f;F tr=v3(born*13+x*2.3f,x*3.1f,l*5+2);if(y<.05f||tr<-.25f+.35f*h1(k,16))continue;
   if(gas){F hot=hotAt(x1,y,zz*.6f);if(hot>.12f+.2f*h1(k,7))continue;} F wy=-9.8f*ag,X=(x1-ax)/px,Y=(by-y)/px,b2=-wy*.018f/px;put1(D,W,H,X,Y,W0*.75f);put1(D,W,H,X,Y-b2,W0*.75f);if((i&31)==0&&y<2.5f)put1(M,hw,hh,X/4,Y/4,W0*7);}
  // soften the mist
  static F tmp[2][400*400];for(int it=0;it<3;it++){for(int j=1;j<hh-1;j++)for(int i=1;i<hw-1;i++){size_t o=(size_t)j*hw+i;tmp[l][o]=(M[o]*4+(M[o-1]+M[o+1]+M[o-hw]+M[o+hw])*2+M[o-hw-1]+M[o-hw+1]+M[o+hw-1]+M[o+hw+1])/16;}for(int j=1;j<hh-1;j++)memcpy(M+(size_t)j*hw+1,tmp[l]+(size_t)j*hw+1,(hw-2)*4);}
 }}
/** Colour and cover of the water at one picture point. */
static inline F wet(int l,int x,int y,int W,int H,F px,F*shade){F d=wD[l][(size_t)y*W+x],hx=cl((x+.5f)/4-.5f,0,hw-1.01f),hy=cl((y+.5f)/4-.5f,0,hh-1.01f);int i=hx,j=hy;F a=hx-i,b=hy-j;const F*p=wH[l]+(size_t)j*hw+i;F m=(p[0]*(1-a)+p[1]*a)*(1-b)+(p[hw]*(1-a)+p[hw+1]*a)*b;
 F tow=0;for(int k=1;k<=4;k++){int X=x+(int)(.56f*.33f*k/px+.5f),Y=y-(int)(.62f*.33f*k/px+.5f);if(X<W&&Y>=0)tow+=wD[l][(size_t)Y*W+X];}*shade=expf(-.24f*tow);return 1-expf(-(1.15f*d+m*.55f));}
static F rocketY(F t){F y=0,v=0;for(F q=5.9f;q<t;q+=1/240.f){v+=(1.7f+.24f*(q-5.9f))/240;y+=v/240;}return y;}
int main(int ac,char**av){ // dir f0 f1 stepf  cx0 cx1 cy0 cy1 W out(- = raw to stdout) 
 const char*dir=av[1];int f0=atoi(av[2]),f1=atoi(av[3]),fs=atoi(av[4]);F ax=atof(av[5]),bx=atof(av[6]),ay=atof(av[7]),by=atof(av[8]);int W=atoi(av[9]),H=(int)(W*(by-ay)/(bx-ax)/2+.5f)*2;F px=(bx-ax)/W;int two=ac>11;F V2[4]={-120,120,0,128};int W2=two?atoi(av[11]):0;
 F SIG=ac>10?atof(av[10]):.80f;mknoise();mkvec();unsigned char*out=malloc((size_t)1100*700*4*3);fprintf(stderr,"size %d %d\n",W,H);
 for(int f=f0;f<f1;f+=fs){char fn[300];sprintf(fn,"%s/%04d.z",dir,f<PRE?0:f-PRE);FILE*fp=fopen(fn,"rb");if(!fp)break;int gas=f>=PRE;int hd[4];F hf[4];fread(hd,4,4,fp);fread(hf,4,4,fp);fseek(fp,0,2);long zl=ftell(fp)-64;fseek(fp,32,0);uLongf zs[4];fread(zs,8,4,fp);unsigned char*zb=malloc(zl);fread(zb,1,zl,fp);fclose(fp);
  size_t N,HN;if(!T){NX=hd[0];NY=hd[1];NZ=hd[2];h=hf[0];HX=NX/2;HY=NY/2;HZ=NZ/2;N=(size_t)NX*NY*NZ;HN=N/8;T=malloc(N*4);S=malloc(N*4);K=malloc(N*4);for(int m=0;m<6;m++)D[m]=malloc(HN*4);so=malloc(HN*4);tau=malloc(HN*4);sky=malloc(HN*4);em=malloc(HN*4);e2=malloc(HN*4);sg=malloc(HN*4);}
  N=(size_t)NX*NY*NZ;HN=N/8;uLongf ul=N*3+HN*12;unsigned char*b=malloc(ul);{size_t q=ul;size_t off[4]={0,zs[0],zs[0]+zs[1],zs[0]+zs[1]+zs[2]};
#pragma omp parallel for schedule(dynamic,1)
   for(int g=0;g<4;g++){size_t a0=q/4*g,a1=g==3?q:q/4*(g+1);uLongf w=a1-a0;uncompress(b+a0,&w,zb+off[g],zs[g]);}}free(zb);F t=gas?hf[1]:(f-PRE)/24.f;
  PF for(int k=0;k<NZ;k++)for(size_t i=(size_t)k*NX*NY;i<(size_t)(k+1)*NX*NY;i++){T[i]=b[i]/127.f;F a=b[N+i]/255.f,c=b[2*N+i]/255.f;S[i]=1.15f*(1-expf(-a*a*3/1.15f));K[i]=c*c*3;}
  {short*sd=(short*)(b+3*N);for(int m=0;m<6;m++)for(size_t i=0;i<HN;i++)D[m][i]=sd[m*HN+i]*.01f;}free(b);
  // The wind takes the black smoke: it leans away downwind and tears into wisps, first around the rocket.
  if(gas&&t>1.2f){F go=ramp(t,3.4f,9.f),lean=go*25*(.35f+.65f*go);static F*ln=0;
   PF for(int k=0;k<NZ;k++){F row[1024];for(int j=0;j<NY;j++){F y=(j+.5f)*h,sh=lean*sm((y-25)/56)/h;if(sh<.02f)continue;size_t o=((size_t)k*NY+j)*NX;int any=0;for(int i=0;i<NX;i+=2)if(K[o+i]>.002f){any=1;break;}if(!any)continue;memcpy(row,K+o,NX*4);for(int i=0;i<NX;i++){F q=i-sh;int a=(int)floorf(q);F c=q-a;K[o+i]=(a<0||a>=NX-1)?0:row[a]*(1-c)+row[a+1]*c;}}}
   F th0=-.35f+1.05f*ramp(t,3.6f,11.2f),thin=expf(-3.2f*ramp(t,4.8f,11.2f)),nearR=.42f*ramp(t,3.8f,5.6f)*(1-.5f*ramp(t,7,9));
   PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++){F y=(j+.5f)*h,z=Z0+(k+.5f)*h,sh=lean*sm((y-25)/56);for(int i=0;i<NX;i++){size_t o=((size_t)k*NY+j)*NX+i;if(K[o]<.002f)continue;F x=X0+(i+.5f)*h-sh,n=.62f*nz3(x*.13f+3,y*.13f-t*.10f,z*.13f)+.38f*nz3(x*.36f,y*.36f-t*.2f,z*.36f+5),cap=sm((y-(74+44*n))/16),th=th0+nearR*expf(-(x+sh)*(x+sh)/120)*sm((y-10)/12);F f=sm((n-th)/.30f)*thin*(1-cap);if(t<3.4f)f=1-cap;K[o]*=f;}}}
  // the simulated space ends 24 m in front of the rocket: round the cloud off there in billows, not a flat wall
  {F ex=1/(1+.05f*t);PF for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){F x=(X0+(i+.5f)*h)*ex,y=(j+.5f)*h*ex;F b1=nz3(x*.20f+5,y*.20f-t*.05f,t*.10f),b2=nz3(x*.42f+11,y*.42f-t*.12f,7+t*.22f),zl=24-9.5f*(1-b1)*(1-b1)*1.5f-5.5f*(1-b2);for(int k=0;k<NZ;k++){F z=Z0+(k+.5f)*h;if(z<zl-3)continue;F f=1-sm((z-zl+3)/3);size_t o=((size_t)k*NY+j)*NX+i;S[o]*=f;K[o]*=f;T[o]*=.4f+.6f*f;}}}
  // half-size light grids
  static unsigned char*busy=0,*b1=0;{if(!busy){busy=malloc(HN);b1=malloc(HN);}
   PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){int g=0;for(int m=0;m<8;m++){size_t o=((size_t)(2*k+(m>>2))*NY+2*j+(m>>1&1))*NX+2*i+(m&1);g|=S[o]+K[o]>.004f||T[o]>.22f;}busy[((size_t)k*HY+j)*HX+i]=g;}
   int R=(int)ceilf(1.2f/h/1.f*.5f+.5f)+1;for(int ax_=0;ax_<3;ax_++){PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){int g=0;for(int d=-R;d<=R&&!g;d++){int a=i+(ax_==0)*d,b=j+(ax_==1)*d,c=k+(ax_==2)*d;if(a<0||b<0||c<0||a>=HX||b>=HY||c>=HZ)continue;g=busy[((size_t)c*HY+b)*HX+a];}b1[((size_t)k*HY+j)*HX+i]=g;}unsigned char*q=busy;busy=b1;b1=q;}}
  #define BUSY(i,j,k) busy[((size_t)(k)*HY+(j))*HX+(i)]
  F H2=2*h;PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){size_t o=((size_t)k*HY+j)*HX+i;F s=0,c=0,e=0;for(int m=0;m<8;m++){size_t q=((size_t)(2*k+(m>>2))*NY+2*j+(m>>1&1))*NX+2*i+(m&1);s+=S[q];c+=K[q];F q2=T[q]*T[q];e+=q2*q2;}sg[o]=(s*SIG+c*SIG*1.85f)*.125f;so[o]=c*.125f;em[o]=e*.125f;}
  static const F L[3]={.56f,.62f,.55f};
  PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){size_t o=((size_t)k*HY+j)*HX+i;if(!BUSY(i,j,k)){tau[o]=0;sky[o]=1;continue;}F a=0,st=1.2f,d=.8f;for(int m=0;m<13;m++){F x=i+L[0]*d,y=j+L[1]*d,z=k+L[2]*d;if(x>HX||y>HY||z>HZ)break;a+=tri(sg,x,y,z,HX,HY,HZ)*st*H2;d+=st;st*=1.22f;if(a>14)break;}tau[o]=a;
    static const F U[4][3]={{0,1,0},{-.75f,.55f,.35f},{.7f,.5f,.5f},{-.1f,.35f,.93f}};static const F wt[4]={.4f,.2f,.15f,.25f};F s=0;for(int q=0;q<4;q++){F c=0;d=.9f;st=1.6f;for(int m=0;m<7;m++){F x=i+U[q][0]*d,y=j+U[q][1]*d,z=k+U[q][2]*d;if(x<0||x>HX||y>HY||z>HZ)break;c+=tri(sg,x,y,z,HX,HY,HZ)*st*H2;d+=st;st*=1.5f;}s+=wt[q]*(.55f*expf(-c)+.45f*expf(-c*.25f));}sky[o]=s;}
  // firelight soaking through the smoke
  F*src=e2;static F*ea=0,*eb=0;if(!ea){ea=malloc(HN*4);eb=malloc(HN*4);}memcpy(ea,em,HN*4);
  for(int it=0;it<26;it++){PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){size_t o=((size_t)k*HY+j)*HX+i,sy=HX,sz=(size_t)HX*HY;F n=(i?ea[o-1]:0)+(i<HX-1?ea[o+1]:0)+(j?ea[o-sy]:ea[o])+(j<HY-1?ea[o+sy]:0)+(k?ea[o-sz]:0)+(k<HZ-1?ea[o+sz]:0);eb[o]=em[o]*.32f+n*.1645f/(1+(.10f*sg[o]+.35f*so[o])*H2*.5f);}F*q=ea;ea=eb;eb=q;}src=ea;
  if(!GV){GV=aligned_alloc(32,N*sizeof(v4));HV=aligned_alloc(32,HN*sizeof(v8));}PF for(int k=0;k<NZ;k++)for(size_t i=(size_t)k*NX*NY;i<(size_t)(k+1)*NX*NY;i++)GV[i]=(v4){S[i],K[i],T[i],0};
  PF for(int k=0;k<HZ;k++)for(size_t i=(size_t)k*HX*HY;i<(size_t)(k+1)*HX*HY;i++)HV[i]=(v8){D[0][i],D[1][i],D[2][i],D[3][i],D[4][i],D[5][i],tau[i],sky[i]};
  F keep[6]={ax,bx,ay,by,px,0};int kW=W,kH=H;static double tt[4];double q0=omp_get_wtime();for(int view=0;view<1+two;view++){if(view){ax=V2[0];bx=V2[1];ay=V2[2];by=V2[3];W=W2;H=(int)(W*(by-ay)/(bx-ax)/2+.5f)*2;px=(bx-ax)/W;}
  static int plain=-1;if(plain<0)plain=getenv("PLAIN")!=0;water(plain?-1.f:(f+.0f)/24.f,ax,by,px,W,H,gas&&t>.2f);
  F rimY=14.6f+rocketY(t);F ballK=20/cl(7+22*sqrtf(cl(t-.25f,0,3)),8,40);F wA=1-fabsf(2*hf[2]-1),wB=1-wA;F stp0=.40f;
  double lum=0;PF for(int y=0;y<H;y++)for(int x=0;x<W;x++){F wx=ax+(x+.5f)*px,wy=by-(y+.5f)*px;F seen=1;for(int l=0;l<2;l++){ // l=0 front (z>0), 1 back
    F stp=l&&seen<.03f?1.2f:stp0;F Tr=1,C[3]={0,0,0},E[3]={0,0,0};F jit=(hsh(x,y,f)&255)/255.f;F z=l?0:23.5f,ze=l?-23.5f:0,zw=l?-ZW:ZW,shw=0,aw=wet(l,x,y,W,H,px,&shw)*(1-ramp(t,.5f,1.4f)*(1-sm((fabsf(wx)-7.5f)/4))*sm((wy-9)/2.5f));int due=aw>.004f;
    #define DIP {due=0;v8 q=tri8(HV,(wx-X0)/h*.5f-.5f,wy/h*.5f-.5f,(zw-Z0)/h*.5f-.5f,HX,HY,HZ);F fl=tri(src,(wx-X0)/h*.5f-.5f,wy/h*.5f-.5f,(zw-Z0)/h*.5f-.5f,HX,HY,HZ),sun=3.3f*(.20f+.80f*shw)*expf(-q[6]*.45f),sy=1.15f*q[7]*(.65f+.35f*shw),g=fl*3.2f;C[0]+=Tr*aw*(sun+sy*.82f+g);C[1]+=Tr*aw*(sun*.965f+sy*.96f+g*.50f);C[2]+=Tr*aw*(sun*.90f+sy*1.12f+g*.16f);Tr*=1-aw;}
    for(z-=jit*stp;z>ze&&Tr>.025f;z-=stp){if(due&&z<=zw)DIP F gx=(wx-X0)/h-.5f,gy=wy/h-.5f,gz=(z-Z0)/h-.5f;{int ii=cl(gx+.5f,1,NX-2),jj=cl(gy+.5f,0,NY-1),kk=cl(gz+.5f,1,NZ-2);if(!busy[((size_t)(kk>>1)*HY+(jj>>1))*HX+(ii>>1)])continue;}F s,c,q;
      F ex=gx*.5f-.25f,ey=gy*.5f-.25f,ez=gz*.5f-.25f,n=0,n2=0,q1=0,q2=0,q3=0;v8 hv=tri8(HV,ex,ey,ez,HX,HY,HZ);for(int m=0;m<2;m++){F ww=m?wB:wA;if(ww<.04f)continue;F X=wx-hv[m*3]+m*13,Y=wy-hv[m*3+1]+m*7,Zz=z-hv[m*3+2]+m*5;v4 l1=nv(X*.42f,Y*.42f,Zz*.42f),l2=nv(X*.95f+3,Y*.95f,Zz*.95f);n+=ww*(.55f*l1[0]+.45f*l2[0]);n2+=ww*l1[3];q1+=ww*l2[0];q2+=ww*l2[1];q3+=ww*l2[2];}
      v4 g1=tri4(GV,gx,gy,gz,NX,NY,NZ);F dK1=g1[1],dS1=g1[0],con=1/sqrtf(wA*wA+wB*wB);
      if(t<4.2f&&wy>10.8f){F dK=dK1,dS=dS1,bl=sm(dK*6)*(1-sm((dS-dK)*3))*(1-sm(t-3.2f));if(bl>.02f){F k0=ballK,X=wx*k0,Y=(wy-11)*k0-t*1.3f,Zz=z*k0+t*.8f;v4 l1=nv(X*.42f+3,Y*.42f,Zz*.42f),l2=nv(X*.8f,Y*.8f+9,Zz*.8f);F m1=.52f*l1[0]+.48f*l2[0];n=n*(1-bl)+bl*(.5f+(m1-.5f)/con*1.25f);n2=n2*(1-bl)+bl*l1[3];q1=q1*(1-bl)+bl*l2[0];q2=q2*(1-bl)+bl*l2[1];q3=q3*(1-bl)+bl*l2[2];}}n=cl(.5f+(n-.5f)*con*1.15f,0,1);n2=cl(.5f+(n2-.5f)*con,0,1);{F A=(.95f+1.35f*sm((dS1-dK1)*4))*con/h;F gx2=gx+(q1-.5f)*A,gy2=gy+(q2-.5f)*A,gz2=gz+(q3-.5f)*A;v4 g2=tri4(GV,gx2,gy2,gz2,NX,NY,NZ);s=g2[0];c=g2[1];q=g2[2];if(s+c<.004f&&q<.22f)continue;}
      // the noise eats into thin edges and leaves the thick middle alone
      F bite=(1-n)*.62f;F s1=s<.0015f?0:cl((s-bite*sm(1.35f-s)*.75f)/(1-bite*.75f),0,3)+.05f*s,c1=c<.0015f?0:cl((c-bite*sm(1.3f-c)*.6f)/(1-bite*.6f),0,3)+.12f*c;F Q=q*(c>.05f?.56f+.88f*n:.74f+.52f*n);
      F msk=1;{F rr=sqrtf(wx*wx+z*z);if(t>2.2f&&wy>12.5f&&wy<rimY+2)msk=1-.97f*sm((7.6f-rr)/2.2f)*sm((wy-12.5f)/2.5f)*sm((t-2.2f)*2);}
      F mk2=msk+(1-msk)*sm((c+s)*4-.25f);F ss=s1*SIG*mk2,sc=c1*SIG*1.85f*mk2*(1-.80f*sm((q-.45f)*1.5f)),wj=(1-sm((c-.12f)*4))*sm((t-1.8f)*1.5f),sfl=(t>14.f&&wy>17?0:.85f)*msk*wj*sm((Q-.46f)*2.6f),sx=ss+sc,tt=expf(-(sx+sfl)*stp),a=(1-tt)*sx/(sx+sfl+1e-6f);F ta=hv[6],sk=hv[7],fl=plain?0:tri(src,ex,ey,ez,HX,HY,HZ);
      ta+=sx*.9f*(.25f+1.5f*n2); // fine self-shadow
      F alb=(ss*.97f+sc*.05f)/(sx+1e-5f),mul=ss/(sx+1e-5f);F sun=(.70f*expf(-ta)+.26f*expf(-ta*.30f)*mul+.09f*expf(-ta*.08f)*mul)*3.1f*alb,sy=sk*.85f*alb*(.72f+.5f*n),g=fl*(.03f+.95f*alb)*3.6f;
      C[0]+=Tr*a*(sun*1.f+sy*.80f+g*1.f);C[1]+=Tr*a*(sun*.94f+sy*.94f+g*(.20f+.24f*alb));C[2]+=Tr*a*(sun*.84f+sy*1.14f+g*(.02f+.08f*alb));
      
      if(t>13.2f&&wy>17)Q*=1-ramp(t,13.2f,14.4f)*sm((wy-17)/4); // the last of the jet dies with the rocket gone
      if(Q>.25f){F q4=Q*Q;q4*=q4;F I=msk*msk*(q4*15.f*(1-wj)+wj*(q4*4.6f+1.7f*sm((Q-.40f)*2.6f)))*sm((Q-.36f)*2.2f)*stp*(.35f+.65f*cl(Q*1.2f-.2f,0,1));F G=cl(.30f*Q*Q,.02f+.05f*wj,.80f),B=cl(.045f*Q*Q*Q*Q-.015f,.0f,.5f);I*=Tr*(a>0?.55f+.45f*tt:1);E[0]+=I;E[1]+=I*G;E[2]+=I*B;}
      Tr*=tt;}
    if(due)DIP
    if(!l)seen=Tr;
    {F f1=sm((119-fabsf(wx))/22)*sm((127-wy)/16);Tr=1-(1-Tr)*f1;for(int c=0;c<3;c++){C[c]*=f1;E[c]*=f1;}}
    if(plain)E[0]=E[1]=E[2]=0;
    E[2]+=.11f*E[1]*E[1]/(.5f+E[1]);
    F A=1-Tr;if(l==0||1){
#pragma omp atomic
    lum+=cl(E[0],0,3);}unsigned char*p0=out+((size_t)(y+(l?H:0))*W*2+x)*3,*p1=p0+W*3; // left colour, right transmission; top front, bottom back
    for(int c=0;c<3;c++){F v=A>.003f?gam(film(C[c]/A*.47f))*A:0;F e=gam(film(E[c]*.62f));p0[c]=cl((v+e*(1-v*.55f))*255,0,255);p1[c]=cl(Tr*255+.5f,0,255);}}}
  if(!view)fprintf(stderr,"L %d %.3f %.1f\n",f,t,lum*px*px);fwrite(out,1,(size_t)W*H*4*3,stdout);}
  ax=keep[0];bx=keep[1];ay=keep[2];by=keep[3];px=keep[4];W=kW;H=kH;fflush(stdout);}
}
