export type Point = { x: number; y: number };
export type BoardSpec = { id: string; name: string; t: number; w: number; q: number; a: number };
export type Cut = { pass: number; name: string; top: number; bottom: number; width: number; id: string };
export type PlanAxis = "vertical" | "horizontal";
export type PlanResult = { cuts: Cut[]; failed: string[]; remaining: number; axis: PlanAxis; box: { minX: number; maxX: number; minY: number; maxY: number } };
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function polygonBounds(points: Point[]) { return { minX: Math.min(...points.map(p => p.x)), maxX: Math.max(...points.map(p => p.x)), minY: Math.min(...points.map(p => p.y)), maxY: Math.max(...points.map(p => p.y)) }; }
export function isValidPolygon(points: Point[]) { if (points.length < 3 || points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false; let area = 0; for (let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a.x*b.y-b.x*a.y;} if(Math.abs(area)<=1e-6)return false; for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){if(j===i+1||(i===0&&j===points.length-1))continue;if(segmentsIntersect(points[i],points[(i+1)%points.length],points[j],points[(j+1)%points.length]))return false;} return true; }
function intersectionsAtY(poly: Point[], y: number) { const xs:number[]=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if((a.y<=y&&b.y>y)||(b.y<=y&&a.y>y))xs.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y));}xs.sort((a,b)=>a-b);const spans:Array<[number,number]>=[];for(let i=0;i+1<xs.length;i+=2)spans.push([xs[i],xs[i+1]]);return spans; }
function sampleRows(poly:Point[],top:number,bottom:number){const span=bottom-top,eps=Math.max(1e-5,span*1e-7),ys=[top+eps,bottom-eps];for(const p of poly)if(p.y>top&&p.y<bottom)ys.push(Math.max(top+eps,p.y-eps),Math.min(bottom-eps,p.y+eps));ys.sort((a,b)=>a-b);return [...new Set(ys)];}
export function minimumUsableWidth(poly:Point[],top:number,bottom:number){if(!isValidPolygon(poly)||!(bottom>top))return 0;let left=-Infinity,right=Infinity;for(const y of sampleRows(poly,top,bottom)){const spans=intersectionsAtY(poly,y).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));if(!spans.length)return 0;left=Math.max(left,spans[0][0]);right=Math.min(right,spans[0][1]);if(right<=left)return 0;}return right-left;}
function onSegment(p:Point,a:Point,b:Point){const cross=(p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x),dot=(p.x-a.x)*(p.x-b.x)+(p.y-a.y)*(p.y-b.y);return Math.abs(cross)<1e-8&&dot<=1e-8;}
function inPolygon(p:Point,poly:Point[]){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(onSegment(p,a,b))return true;if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;}
function orient(a:Point,b:Point,c:Point){const v=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);return Math.abs(v)<1e-8?0:v>0?1:-1;}
function segmentsIntersect(a:Point,b:Point,c:Point,d:Point){const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);if(o1*o2<0&&o3*o4<0)return true;return(o1===0&&onSegment(c,a,b))||(o2===0&&onSegment(d,a,b))||(o3===0&&onSegment(a,c,d))||(o4===0&&onSegment(b,c,d));}
export function polygonsOverlap(a:Point[],b:Point[]){if(!isValidPolygon(a)||!isValidPolygon(b))return false;if(a.some(p=>inPolygon(p,b))||b.some(p=>inPolygon(p,a)))return true;return a.some((p,i)=>b.some((q,j)=>segmentsIntersect(p,a[(i+1)%a.length],q,b[(j+1)%b.length])));}
function segmentCrossingPoint(a:Point,b:Point,c:Point,d:Point):Point|null{
 const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,den=rx*sy-ry*sx;
 if(Math.abs(den)<1e-8)return null;
 const t=((c.x-a.x)*sy-(c.y-a.y)*sx)/den,u=((c.x-a.x)*ry-(c.y-a.y)*rx)/den;
 if(t<-1e-8||t>1+1e-8||u<-1e-8||u>1+1e-8)return null;
 return{x:a.x+t*rx,y:a.y+t*ry};
}
function pointInAll(p:Point,polys:Point[][]){return polys.every(poly=>inPolygon(p,poly));}
function polygonsTripleOverlap(a:Point[],b:Point[],c:Point[]){
 const polys=[a,b,c];
 for(let k=0;k<3;k++){
  const p=polys[k],others=polys.filter((_,i)=>i!==k);
  if(p.some(v=>pointInAll(v,others)))return true;
 }
 for(let k=0;k<3;k++)for(let m=k+1;m<3;m++){
  const p=polys[k],q=polys[m],other=polys[3-k-m];
  for(let i=0;i<p.length;i++)for(let j=0;j<q.length;j++){
   const hit=segmentCrossingPoint(p[i],p[(i+1)%p.length],q[j],q[(j+1)%q.length]);
   if(hit&&inPolygon(hit,other))return true;
  }
 }
 return false;
}
export function buildCutPlan(log:Point[],defects:Point[][],pixelsPerMm:number,kerfMm:number,boards:BoardSpec[],axis:PlanAxis="vertical"):PlanResult|null{
 if(!isValidPolygon(log)||!Number.isFinite(pixelsPerMm)||pixelsPerMm<=0)return null;
 const box=polygonBounds(log);
 const swap=(poly:Point[])=>poly.map(p=>axis==="horizontal"?{x:p.y,y:p.x}:p);
 const workLog=swap(log),workDefects=defects.map(swap),workBox=polygonBounds(workLog);
 let bottom=workBox.maxY,pass=1;const cuts:Cut[]=[],failed:string[]=[];
 for(const board of boards){const t=Number(board.t),w=Number(board.w),q=Math.max(0,Math.floor(Number(board.q))),a=Math.max(0,Number(board.a));if(!Number.isFinite(t)||!Number.isFinite(w)||!Number.isFinite(a)||t<=0||w<=0||q===0)continue;let made=0;
  while(made<q){
   const layerHeight=(t+a)*pixelsPerMm,step=Math.max(0.25,pixelsPerMm),minimumBottom=workBox.minY+layerHeight;
   let candidateBottom=bottom,chosen:{top:number;bottom:number;width:number}|null=null,maxWidth=0,sawDefect=false;
   while(candidateBottom-layerHeight>=workBox.minY-1e-7){
    const top=candidateBottom-layerHeight,widthMm=minimumUsableWidth(workLog,top,candidateBottom)/pixelsPerMm;
    if(Number.isFinite(widthMm))maxWidth=Math.max(maxWidth,widthMm);
    if(widthMm+1e-6>=w){
     const slab=[{x:workBox.minX,y:top},{x:workBox.maxX,y:top},{x:workBox.maxX,y:candidateBottom},{x:workBox.minX,y:candidateBottom}];
     if(workDefects.some(d=>polygonsTripleOverlap(workLog,d,slab)))sawDefect=true;
     else{chosen={top,bottom:candidateBottom,width:widthMm};break;}
    }
    candidateBottom-=step;
   }
   if(!chosen){failed.push(board.name+(sawDefect?": usable layer intersects a marked defect":maxWidth>0?": maximum usable width "+maxWidth.toFixed(0)+" mm":": insufficient remaining height"));break;}
   cuts.push({pass,name:board.name,top:chosen.top,bottom:chosen.bottom,width:chosen.width,id:board.id});made++;pass++;bottom=chosen.top-Math.max(0,kerfMm)*pixelsPerMm;
  }
 }
 return{cuts,failed,remaining:Math.max(0,(bottom-workBox.minY)/pixelsPerMm),axis,box};
}