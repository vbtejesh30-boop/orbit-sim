// 3D smoke and fire simulation of the Orbit Sim pad. Metres and seconds. Output: one compressed cube per frame.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <zlib.h>
#include <omp.h>
typedef float F;
static int NX,NY,NZ,N; static F h; static const F X0=-120,Y0=0,Z0=-24;
#define ID(i,j,k) ((size_t)(k)*NX*NY+(size_t)(j)*NX+(i))
#define PF _Pragma("omp parallel for schedule(dynamic,2)")
static F *u,*v,*w,*T,*S,*K,*p,*dv,*a1,*a2,*wx,*wy,*wz; static unsigned char *sol;
static F *ex,*cu[3];static F *D[6],*Dt; static int HX,HY,HZ;
static F cl(F x,F a,F b){return x<a?a:x>b?b:x;} static F sm(F x){x=cl(x,0,1);return x*x*(3-2*x);} static F ramp(F t,F a,F b){return sm((t-a)/(b-a));}
static unsigned rs=7; static F rnd(){rs=rs*1664525u+1013904223u;return (rs>>8)/16777216.f;}
static F *al(size_t n){F*q=calloc(n,4);if(!q)exit(9);return q;}
static inline F tri(const F*f,F x,F y,F z,int nx,int ny,int nz){x=cl(x,0,nx-1.001f);y=cl(y,0,ny-1.001f);z=cl(z,0,nz-1.001f);int i=x,j=y,k=z;F a=x-i,b=y-j,c=z-k;const F*q=f+(size_t)k*nx*ny+(size_t)j*nx+i;size_t sy=nx,sz=(size_t)nx*ny;
 F q0=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[sy]*(1-a)+q[sy+1]*a)*b;q+=sz;F q1=(q[0]*(1-a)+q[1]*a)*(1-b)+(q[sy]*(1-a)+q[sy+1]*a)*b;return q0*(1-c)+q1*c;}
static F hash3(int i,int j,int k){unsigned n=i*374761393u+j*668265263u+k*2147483647u;n=(n^(n>>13))*1274126177u;return ((n^(n>>16))&0xffffff)/16777216.f;}
static F vn(F x,F y,F z){int i=floorf(x),j=floorf(y),k=floorf(z);F a=sm(x-i),b=sm(y-j),c=sm(z-k),r=0;for(int q=0;q<8;q++)r+=hash3(i+(q&1),j+(q>>1&1),k+(q>>2))*((q&1)?a:1-a)*((q>>1&1)?b:1-b)*((q>>2)?c:1-c);return r;}
// MacCormack advection with limiter
static unsigned char*act,*act0;static int AX,AY,AZ;
#define ACT(i,j,k) act[((size_t)((k)>>3)*AY+((j)>>3))*AX+((i)>>3)]
static void mark(){PF for(int k=0;k<AZ;k++)for(int j=0;j<AY;j++)for(int i=0;i<AX;i++){int g=0;for(int z=8*k;z<8*k+8&&!g;z++)for(int y=8*j;y<8*j+8&&!g;y++)for(int x=8*i;x<8*i+8;x++){size_t o=ID(x,y,z);if(S[o]+K[o]>1e-3f||T[o]>1e-2f){g=1;break;}}act0[((size_t)k*AY+j)*AX+i]=g;}
 PF for(int k=0;k<AZ;k++)for(int j=0;j<AY;j++)for(int i=0;i<AX;i++){int g=0;for(int z=k-1;z<=k+1;z++)for(int y=j-1;y<=j+1;y++)for(int x=i-1;x<=i+1;x++)if(x>=0&&y>=0&&z>=0&&x<AX&&y<AY&&z<AZ)g|=act0[((size_t)z*AY+y)*AX+x];act[((size_t)k*AY+j)*AX+i]=g;}}
static void adv(F**f,F dt,int mac){F*s=*f;const F c=dt/h;
 PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k);if(!ACT(i,j,k)){a1[o]=0;continue;}a1[o]=tri(s,i-c*u[o],j-c*v[o],k-c*w[o],NX,NY,NZ);}
 if(!mac){F*t=*f;*f=a1;a1=t;return;}
 PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k);if(a1[o]==0&&s[o]==0){a2[o]=0;continue;}F bk=tri(a1,i+c*u[o],j+c*v[o],k+c*w[o],NX,NY,NZ),r=a1[o]+.5f*(s[o]-bk);
  F x=cl(i-c*u[o],0,NX-1.001f),y=cl(j-c*v[o],0,NY-1.001f),z=cl(k-c*w[o],0,NZ-1.001f);const F*q=s+ID((int)x,(int)y,(int)z);F lo=1e9,hi=-1e9;for(int m=0;m<8;m++){F g=q[(m&1)+(m>>1&1)*(size_t)NX+(m>>2)*(size_t)NX*NY];if(g<lo)lo=g;if(g>hi)hi=g;}a2[o]=(r<lo||r>hi)?a1[o]:r;}
 F*t=*f;*f=a2;a2=t;}
// Multigrid
#define LV 4
static int mx[LV],my[LV],mz[LV];static F*mp[LV],*mr[LV],*mt[LV];static unsigned char*ms[LV];
static void smooth(int l,int n){int X=mx[l],Y=my[l],Z=mz[l];F*P=mp[l],*R=mr[l];unsigned char*s=ms[l];size_t sy=X,sz=(size_t)X*Y;
 for(int it=0;it<n;it++)for(int c=0;c<2;c++){PF for(int k=0;k<Z;k++)for(int j=0;j<Y;j++)for(int i=(j+k+c)&1;i<X;i+=2){size_t o=k*sz+j*sy+i;if(s[o])continue;F a=0;int m=0;
  if(i>0){if(!s[o-1]){a+=P[o-1];m++;}}else m++; if(i<X-1){if(!s[o+1]){a+=P[o+1];m++;}}else m++;
  if(j>0){if(!s[o-sy]){a+=P[o-sy];m++;}} if(j<Y-1){if(!s[o+sy]){a+=P[o+sy];m++;}}else m++;
  if(k>0){if(!s[o-sz]){a+=P[o-sz];m++;}}else m++; if(k<Z-1){if(!s[o+sz]){a+=P[o+sz];m++;}}else m++;
  if(m)P[o]=(a-R[o])/m;}}}
static void vcyc(int l){smooth(l,l==LV-1?24:2);if(l==LV-1)return;int X=mx[l],Y=my[l],Z=mz[l],A=mx[l+1],B=my[l+1],C=mz[l+1];F*P=mp[l],*R=mr[l];unsigned char*s=ms[l];size_t sy=X,sz=(size_t)X*Y;
 PF for(int k=0;k<C;k++)for(int j=0;j<B;j++)for(int i=0;i<A;i++){size_t q=((size_t)k*B+j)*A+i;F r=0;if(!ms[l+1][q])for(int m=0;m<8;m++){int x=2*i+(m&1),y=2*j+(m>>1&1),z=2*k+(m>>2);size_t o=z*sz+y*sy+x;if(s[o])continue;F e=0;
   if(x>0){if(!s[o-1])e+=P[o-1]-P[o];}else e-=P[o]; if(x<X-1){if(!s[o+1])e+=P[o+1]-P[o];}else e-=P[o]; if(y>0){if(!s[o-sy])e+=P[o-sy]-P[o];} if(y<Y-1){if(!s[o+sy])e+=P[o+sy]-P[o];}else e-=P[o]; if(z>0){if(!s[o-sz])e+=P[o-sz]-P[o];}else e-=P[o]; if(z<Z-1){if(!s[o+sz])e+=P[o+sz]-P[o];}else e-=P[o]; r+=R[o]-e;}
   mr[l+1][q]=r*.5f;mp[l+1][q]=0;}
 vcyc(l+1);F*Q=mp[l+1];
 PF for(int k=0;k<Z;k++)for(int j=0;j<Y;j++)for(int i=0;i<X;i++){size_t o=k*sz+j*sy+i;if(!s[o])P[o]+=tri(Q,i*.5f-.25f,j*.5f-.25f,k*.5f-.25f,A,B,C);}
 smooth(l,2);}
static F rocketY(F t){static F y=0,vv=0,tt=5.9;while(tt+1/240.f<=t){vv+=(1.7f+.24f*(tt-5.9f))/240;y+=vv/240;tt+=1/240.f;}return y;}
static void solids(F ry){PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){F x=X0+(i+.5f)*h,y=Y0+(j+.5f)*h,z=Z0+(k+.5f)*h;int s=0;
  if(y>8.4f&&y<11&&x>-23&&x<35&&fabsf(z)<20&&!(fabsf(x)<7.5f&&fabsf(z)<7.5f))s=1;
  if(y<7.2f*powf(cl(1-fabsf(x)/9.5f,0,1),1.5f)&&fabsf(z)<9)s=1;
  if(fabsf(z)>9.5f&&fabsf(z)<11.5f&&fabsf(x)<20&&y<8.5f)s=1;
  if(x*x+z*z<25&&y>13.6f+ry+2.4f)s=2;
  sol[ID(i,j,k)]=s;}
 memcpy(ms[0],sol,N);for(int l=1;l<LV;l++){int A=mx[l],B=my[l],C=mz[l],X=mx[l-1],Y=my[l-1];PF for(int k=0;k<C;k++)for(int j=0;j<B;j++)for(int i=0;i<A;i++){int c=0;for(int m=0;m<8;m++)c+=ms[l-1][((size_t)(2*k+(m>>2))*Y+2*j+(m>>1&1))*X+2*i+(m&1)]>0;ms[l][((size_t)k*B+j)*A+i]=c>4;}}}
int main(int ac,char**av){h=atof(av[1]);F dt=1/(F)atof(av[2]);int sub=atoi(av[3]);F tEnd=atof(av[4]);const char*out=av[5];
 NX=((int)(240/h+.5f))&~7;NY=((int)(128/h+.5f))&~7;NZ=((int)(48/h+.5f))&~7;N=NX*NY*NZ;HX=NX/2;HY=NY/2;HZ=NZ/2;size_t HN=(size_t)HX*HY*HZ;
 F**all[]={&u,&v,&w,&T,&S,&K,&p,&dv,&a1,&a2,&wx,&wy,&wz};for(int i=0;i<13;i++)*all[i]=al(N);sol=calloc(N,1);AX=NX/8;AY=NY/8;AZ=NZ/8;act=calloc(AX*AY*AZ,1);act0=calloc(AX*AY*AZ,1);ex=al(N);for(int i=0;i<6;i++)D[i]=al(HN);Dt=al(HN);
 for(int l=0;l<LV;l++){mx[l]=NX>>l;my[l]=NY>>l;mz[l]=NZ>>l;size_t n=(size_t)mx[l]*my[l]*mz[l];mp[l]=l?al(n):p;mr[l]=l?al(n):dv;ms[l]=calloc(n,1);}
 unsigned char*buf=malloc((size_t)N*3+HN*12);uLongf zc=compressBound((size_t)N*3+HN*12);unsigned char*zb=malloc(zc+65536);
 F t=0;int steps=tEnd/dt,frame=0;double T0=omp_get_wtime();F phA=0,phB=.8f;const F PER=1.6f;
 for(int st=0;st<=steps;st++,t+=dt){F ry=rocketY(t),pw=ramp(t,.6f,2.7f),rim=13.6f+ry,vr=(ry>0?(ry-rocketY(t))/dt:0);solids(ry);
  F fb=ramp(t,.25f,.5f)*(1-ramp(t,1.7f,2.4f)),rich=1-ramp(t,2.3f,3.4f),near=expf(-ry/70),wet=ramp(t,.9f,2.2f)*(1-ramp(t,12,17));
  if(!cu[0])for(int m=0;m<3;m++)cu[m]=al(HN);
  PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){size_t o=((size_t)k*HY+j)*HX+i;if(!ACT(2*i,2*j,2*k)){cu[0][o]=cu[1][o]=cu[2][o]=0;continue;}F x=X0+(2*i+1)*h,y=Y0+(2*j+1)*h,z=Z0+(2*k+1)*h,a=0,b=0,d=0;
   for(int oc=0;oc<2;oc++){F e=oc?.5f:.9f,c=oc?.40f:.13f,q=t*(oc?1.6f:.55f),g=(oc?1.25f:1.f)/(c*e*2);
    #define P1(a,b,d) vn((a)*c+7,(b)*c-q,(d)*c+q)
    #define P2(a,b,d) vn((a)*c+31,(b)*c-q+9,(d)*c-q)
    #define P3(a,b,d) vn((a)*c-13,(b)*c-q+21,(d)*c+3)
    a+=g*(P3(x,y+e,z)-P3(x,y-e,z)-P2(x,y,z+e)+P2(x,y,z-e));b+=g*(P1(x,y,z+e)-P1(x,y,z-e)-P3(x+e,y,z)+P3(x-e,y,z));d+=g*(P2(x+e,y,z)-P2(x-e,y,z)-P1(x,y+e,z)+P1(x,y-e,z));}
   cu[0][o]=a;cu[1][o]=b;cu[2][o]=d;}
  // sources
  PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k);if(sol[o]){u[o]=w[o]=0;v[o]=0;if(sol[o]==2)T[o]=S[o]=K[o]=0;ex[o]=0;continue;}F grow=0;F x=X0+(i+.5f)*h,y=Y0+(j+.5f)*h,z=Z0+(k+.5f)*h,r=sqrtf(x*x+z*z);
   if(y>rim-6&&y<rim+.5f&&r<5.2f&&pw>.01f){F n=vn(x*.5f+t*9,y*.5f+t*37,z*.5f),g=sm((5.2f-r)/1.4f)*pw;F V=-95*(.35f+.65f*pw)*(.85f+.3f*n);v[o]+=(V-v[o])*g*.9f;u[o]*=1-g*.6f;w[o]*=1-g*.6f;T[o]+=(1.65f*(.8f+.4f*n)-T[o])*g*.8f;K[o]+=((.05f+.8f*rich)*n-K[o])*g*.6f;}
   if(fb>.01f&&y>10.5f&&y<15.5f&&r>3&&r<9.5f){F n=vn(x*.35f+3,y*.35f-t*7,z*.35f+t*3),g=fb*sm((n-.38f)*5);F ir=1/(r+.1f);v[o]+=(24*(.6f+n)-v[o])*g*.35f;u[o]+=(x*ir*22-u[o])*g*.25f;w[o]+=(z*ir*17-w[o])*g*.25f;T[o]+=(1.9f*(.7f+.6f*n)-T[o])*g*.5f;K[o]+=(1.7f-K[o])*g*.45f;}
   if(fb>.01f&&y<7&&fabsf(x)>9&&fabsf(x)<13&&fabsf(z)<8){F n=vn(x*.35f+3,y*.35f-t*7,z*.35f+t*3),g=fb*.5f*sm((n-.3f)*4);u[o]+=((x>0?38:-38)-u[o])*g;T[o]+=(1.5f-T[o])*g*.6f;K[o]+=(1.6f-K[o])*g*.4f;}
   if(t<3&&y>9&&K[o]>.15f)grow+=6.f*sm((T[o]-.55f)*1.6f)*(1-ramp(t,2.0f,2.9f));
   // water turns to steam where hot gas reaches it
   F Tq=T[o];if(Tq>.12f&&wet>0){F rate=0;if(y<13&&fabsf(x)>13)rate=3.2f*sm((fabsf(x)-24)/22);if(y>=11&&y<14.5f&&fabsf(x)<36&&r>8)rate=1.6f*ramp(t,7.5f,10);if(rate>0){F q=rate*wet*(Tq-.1f)*dt;if(q>Tq-.1f)q=Tq-.1f;S[o]+=q*13;grow+=q/dt*2.2f;T[o]-=q;K[o]*=1-dt*2.5f*rate*wet;}}
   // fires left burning after lift-off
   if(t>8&&t<25){static const F fx[6]={-15,-10.5f,11,16.5f,24,-19},fz[6]={3,-6,5,-3,2,-8};for(int m=0;m<6;m++){F d=hypotf(x-fx[m],z-fz[m]);if(d<1.5f&&y>11&&y<12.6f){F n=vn(x+m*9,t*3,z);T[o]+=(1.2f*n*1.6f-T[o])*.3f*(1-ramp(t,18+m,24+m*.3f));K[o]+=.5f*dt*n*6;v[o]+=2*n*dt*20;}}}
   {F m=S[o]+K[o]*1.2f;if(m>.02f){if(grow>0){F n=.55f*vn(x*.24f+5,y*.24f-t*1.7f,z*.24f+t*.8f)+.45f*vn(x*.62f,y*.62f-t*3.f,z*.62f+9);grow*=2.8f*sm((n-.38f)*4.4f);}
     // rolling turbulence, strongest where the cloud is young and fast
     {F A=(K[o]>S[o]?42:17)*cl(m*3,0,1)*(.35f+1.6f*cl(T[o]*2.5f,0,1))*(t>14?.6f:1)*dt;size_t q=((size_t)(k>>1)*HY+(j>>1))*HX+(i>>1);u[o]+=A*cu[0][q];v[o]+=A*cu[1][q];w[o]+=A*cu[2][q];}}}
   ex[o]=grow;T[o]-=dt*1.5f*T[o]*T[o]*T[o]; if(T[o]<0)T[o]=0; T[o]*=1-dt*(.05f+(y>12.5f&&r>6&&t<6?1.7f*ramp(t,2.2f,3.4f):0));
   S[o]=cl(S[o]*(1-dt*(.012f+.02f*(t>14)))-dt*.006f,0,3);K[o]=cl(K[o]*(1-dt*(.05f+.14f*ramp(t,4.4f,7.5f)+.28f*ramp(t,8,12)+1.5f*ramp(t,3.9f,5.3f)*sm((36-y)/14)*sm((24-r)/10)))-dt*(.006f+.02f*ramp(t,5,9)+.05f*ramp(t,9,12)+.12f*ramp(t,4.2f,5.4f)*sm((36-y)/14)*sm((24-r)/10)),0,3);
   v[o]+=dt*((S[o]>K[o]?17:25)*T[o]-.35f*S[o]);
   F sp0=sqrtf(u[o]*u[o]+v[o]*v[o]+w[o]*w[o]),d=dt*(.10f+(S[o]>.02f&&fabsf(x)>20?.028f*sp0:0));if(d>.4f)d=.4f;u[o]*=1-d;w[o]*=1-d;v[o]*=1-d;u[o]+=dt*(.10f+(y>14?.16f:0))*(1.6f+5.2f*sm((y-14)/60));if(y>14)u[o]*=1-dt*.16f;}
  // vorticity confinement
  PF for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)for(int i=1;i<NX-1;i++){size_t o=ID(i,j,k),sy=NX,sz=(size_t)NX*NY;F q=.5f/h;wx[o]=((w[o+sy]-w[o-sy])-(v[o+sz]-v[o-sz]))*q;wy[o]=((u[o+sz]-u[o-sz])-(w[o+1]-w[o-1]))*q;wz[o]=((v[o+1]-v[o-1])-(u[o+sy]-u[o-sy]))*q;a1[o]=sqrtf(wx[o]*wx[o]+wy[o]*wy[o]+wz[o]*wz[o]);}
  PF for(int k=2;k<NZ-2;k++)for(int j=2;j<NY-2;j++)for(int i=2;i<NX-2;i++){size_t o=ID(i,j,k),sy=NX,sz=(size_t)NX*NY;if(sol[o]||S[o]+K[o]+T[o]<.02f)continue;F gx=a1[o+1]-a1[o-1],gy=a1[o+sy]-a1[o-sy],gz=a1[o+sz]-a1[o-sz],l=1/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-4f);gx*=l;gy*=l;gz*=l;F e=.16f*h*dt*2;u[o]+=e*(gy*wz[o]-gz*wy[o]);v[o]+=e*(gz*wx[o]-gx*wz[o]);w[o]+=e*(gx*wy[o]-gy*wx[o]);}
  // projection
  PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k),sy=NX,sz=(size_t)NX*NY;if(sol[o]){dv[o]=0;continue;}F s=0;
   #define FC(f,c,q,sg) if(c){if(!sol[q])s+=sg*.5f*(f[o]+f[q]);}else s+=sg*f[o];
   FC(u,i<NX-1,o+1,1)FC(u,i>0,o-1,-1)FC(v,j<NY-1,o+sy,1)if(j>0&&!sol[o-sy])s-=.5f*(v[o]+v[o-sy]);FC(w,k<NZ-1,o+sz,1)FC(w,k>0,o-sz,-1)
   dv[o]=s-ex[o]*h;}
  vcyc(0);vcyc(0);
  PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k),sy=NX,sz=(size_t)NX*NY;if(sol[o])continue;F c=p[o];
   #define PR(b,q) ((b)?(sol[q]?c:p[q]):0)
   u[o]-=.5f*(PR(i<NX-1,o+1)-PR(i>0,o-1));v[o]-=.5f*(PR(j<NY-1,o+sy)-(j>0?(sol[o-sy]?c:p[o-sy]):c));w[o]-=.5f*(PR(k<NZ-1,o+sz)-PR(k>0,o-sz));
   if(j==0&&v[o]<0)v[o]=0;
   // calm layer at the open edges: gas may leave, nothing rushes in
   int e=i<NX-1-i?i:NX-1-i,ez=k<NZ-1-k?k:NZ-1-k,ey=NY-1-j,ed=e<ez?e:ez;if(ey<ed)ed=ey;if(ed<6){F q=.80f+.03f*ed;if((i<6&&u[o]>0)||(NX-1-i<6&&u[o]<0))u[o]*=q;if((k<6&&w[o]>0)||(NZ-1-k<6&&w[o]<0))w[o]*=q;if(ey<6&&v[o]<0)v[o]*=q;if(ed==0){u[o]*=.9f;v[o]*=.9f;w[o]*=.9f;}}
   F sp=sqrtf(u[o]*u[o]+v[o]*v[o]+w[o]*w[o]);if(sp>115){sp=115/sp;u[o]*=sp;v[o]*=sp;w[o]*=sp;}}
  // advect
  memcpy(wx,u,N*4ul);memcpy(wy,v,N*4ul);memcpy(wz,w,N*4ul);
  mark();adv(&T,dt,1);adv(&S,dt,1);adv(&K,dt,1);
  phA+=dt;phB+=dt;if(phA>=PER){phA-=PER;for(int i=0;i<3;i++)memset(D[i],0,HN*4);}if(phB>=PER){phB-=PER;for(int i=3;i<6;i++)memset(D[i],0,HN*4);}
  for(int m=0;m<6;m++){F*f=D[m];const F*V=m%3==0?u:m%3==1?v:w;PF for(int k=0;k<HZ;k++)for(int j=0;j<HY;j++)for(int i=0;i<HX;i++){size_t o=((size_t)k*HY+j)*HX+i,q=ID(2*i,2*j,2*k);F c=dt/(2*h);Dt[o]=tri(f,i-c*u[q],j-c*v[q],k-c*w[q],HX,HY,HZ)+V[q]*dt;}F*x=D[m];D[m]=Dt;Dt=x;}
  {F*nu=al(N),*nv=al(N),*nw=al(N);F*f0[3]={wx,wy,wz},*f1[3]={nu,nv,nw};F c=dt/h;for(int m=0;m<3;m++){F*s=f0[m],*d=f1[m];PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k);a1[o]=tri(s,i-c*u[o],j-c*v[o],k-c*w[o],NX,NY,NZ);}
    PF for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t o=ID(i,j,k);if(!ACT(i,j,k)){d[o]=a1[o];continue;}F bk=tri(a1,i+c*u[o],j+c*v[o],k+c*w[o],NX,NY,NZ),e=a1[o]+.45f*(s[o]-bk);F x=cl(i-c*u[o],0,NX-1.001f),y=cl(j-c*v[o],0,NY-1.001f),z=cl(k-c*w[o],0,NZ-1.001f);const F*q=s+ID((int)x,(int)y,(int)z);F lo=1e9,hi=-1e9;for(int g=0;g<8;g++){F r=q[(g&1)+(g>>1&1)*(size_t)NX+(g>>2)*(size_t)NX*NY];if(r<lo)lo=r;if(r>hi)hi=r;}d[o]=cl(e,lo,hi);}}
  // take out ripples of one cell, which the pressure step cannot see
  for(int m=0;m<3;m++){F*q=m==0?nu:m==1?nv:nw;PF for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)for(int i=1;i<NX-1;i++){size_t o=ID(i,j,k),sy=NX,sz=(size_t)NX*NY;if(sol[o]||sol[o-1]||sol[o+1]||sol[o-sy]||sol[o+sy]||sol[o-sz]||sol[o+sz]){a1[o]=q[o];continue;}a1[o]=q[o]*.88f+.02f*(q[o-1]+q[o+1]+q[o-sy]+q[o+sy]+q[o-sz]+q[o+sz]);}PF for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)memcpy(q+ID(1,j,k),a1+ID(1,j,k),(NX-2)*4ul);}free(u);free(v);free(w);u=nu;v=nv;w=nw;}
  if(st%sub==0){size_t q=0;PF for(int i=0;i<N;i++){buf[i]=cl(T[i]*127+.5f,0,255);buf[N+i]=cl(sqrtf(S[i]/3)*255+.5f,0,255);buf[2ul*N+i]=cl(sqrtf(K[i]/3)*255+.5f,0,255);}q=3ul*N;short*sd=(short*)(buf+q);for(int m=0;m<6;m++)for(size_t i=0;i<HN;i++){F e=S[0]*0+D[m][i];size_t kk=i/((size_t)HX*HY),jj=(i/HX)%HY,ii=i%HX,oo=ID(2*ii,2*jj,2*kk);sd[m*HN+i]=(S[oo]+K[oo]+T[oo]>.004f)?(short)cl(e*100,-32000,32000)&~15:0;}q+=HN*12;uLongf zs[4];size_t cz=zc/4+4096;
#pragma omp parallel for schedule(dynamic,1)
   for(int b=0;b<4;b++){size_t a0=q/4*b,a1x=b==3?q:q/4*(b+1);zs[b]=cz;compress2(zb+cz*b,&zs[b],buf+a0,a1x-a0,1);}
   size_t z=zs[0]+zs[1]+zs[2]+zs[3];char fn[300];sprintf(fn,"%s/%04d.z",out,frame);FILE*fp=fopen(fn,"wb");int hd[4]={NX,NY,NZ,0};F hf[4]={h,t,phA/PER,phB/PER};fwrite(hd,4,4,fp);fwrite(hf,4,4,fp);fwrite(zs,8,4,fp);for(int b=0;b<4;b++)fwrite(zb+cz*b,1,zs[b],fp);fclose(fp);
   if(frame%24==0){F mv=0,ss=0;for(int i=0;i<N;i++){if(fabsf(u[i])>mv)mv=fabsf(u[i]);ss+=S[i];}printf("t %.2f f %d %.0fs maxu %.0f steam %.0f m3 file %.1f MB\n",t,frame,omp_get_wtime()-T0,mv,ss*h*h*h,z/1e6);fflush(stdout);}frame++;}
 }}
