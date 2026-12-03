import { useMemo, useRef, useState } from "react";

type P = {x:number;y:number};
type Board = {id:string;name:string;t:number;w:number;q:number;a:number};
const initial:Board[]=[{id:"a",name:"50 × 150",t:50,w:150,q:4,a:3},{id:"b",name:"25 × 100",t:25,w:100,q:6,a:3}];
const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.y-b.y);
const bounds=(p:P[])=>({minX:Math.min(...p.map(x=>x.x)),maxX:Math.max(...p.map(x=>x.x)),minY:Math.min(...p.map(x=>x.y)),maxY:Math.max(...p.map(x=>x.y))});
function xsAt(poly:P[],y:number){const xs:number[]=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if((a.y<=y&&b.y>y)||(b.y<=y&&a.y>y))xs.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y));}return xs.sort((a,b)=>a-b);}
function widthAt(poly:P[],y:number){const xs=xsAt(poly,y);let w=0;for(let i=0;i+1<xs.length;i+=2)w=Math.max(w,xs[i+1]-xs[i]);return w;}
function inside(p:P,poly:P[]){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))yes=!yes;}return yes;}
function overlap(a:P[],b:P[]){if(a.some(p=>inside(p,b))||b.some(p=>inside(p,a)))return true;const cross=(p:P,q:P,r:P)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);return a.some((p,i)=>b.some((q,j)=>cross(p,a[(i+1)%a.length],q)*cross(p,a[(i+1)%a.length],b[(j+1)%b.length])<=0&&cross(q,b[(j+1)%b.length],p)*cross(q,b[(j+1)%b.length],a[(i+1)%a.length])<=0));}
type Cut={pass:number;name:string;top:number;bottom:number;width:number;id:string};
function plan(log:P[],bad:P[][],scale:number,kerf:number,boards:Board[]){const box=bounds(log);let bottom=box.maxY,pass=1;const cuts:Cut[]=[],failed:string[]=[];for(const b of boards){let n=0;while(n<b.q){const top=bottom-(b.t+b.a)*scale;if(top<box.minY)break;let min=Infinity,ok=true;for(let i=0;i<=12;i++){const y=top+(bottom-top)*i/12;if(xsAt(log,y).length<2){ok=false;break;}min=Math.min(min,widthAt(log,y));}const slab=[{x:box.minX,y:top},{x:box.maxX,y:top},{x:box.maxX,y:bottom},{x:box.minX,y:bottom}];const hit=bad.some(d=>overlap(slab,d));const w=min/scale;if(ok&&!hit&&w>=b.w){cuts.push({pass,name:b.name,top,bottom,width:w,id:b.id});n++;pass++;bottom=top-kerf*scale;}else{failed.push(b.name+": "+(hit?"defect intersects layer":!ok?"outside boundary":"only "+(isFinite(w)?w.toFixed(0):"0")+" mm wide"));break;}}}return {cuts,failed,remaining:Math.max(0,(bottom-box.minY)/scale),box};}

export default function App(){
 const [url,setUrl]=useState(""),[size,setSize]=useState({w:0,h:0}),[mode,setMode]=useState("scale"),[cal,setCal]=useState<P[]>([]),[values,setValues]=useState(["100","500"]),[log,setLog]=useState<P[]>([]),[bad,setBad]=useState<P[][]>([]),[draft,setDraft]=useState<P[]>([]),[kerf,setKerf]=useState("3.2"),[boards,setBoards]=useState(initial),[msg,setMsg]=useState("Load a log-end photo with the ruler visible in the same plane."),[lines,setLines]=useState(true);
 const img=useRef<HTMLImageElement>(null),file=useRef<HTMLInputElement>(null);
 const scale=cal.length===2&&Number(values[0])!==Number(values[1])?dist(cal[0],cal[1])/Math.abs(Number(values[1])-Number(values[0])):0;
 const ready=scale>0&&log.length>=3;
 const result=useMemo(()=>ready?plan(log,bad,scale,Math.max(0,Number(kerf)||0),boards):null,[ready,log,bad,scale,kerf,boards]);
 function load(f?:File){if(!f)return;setUrl(URL.createObjectURL(f));setCal([]);setLog([]);setBad([]);setDraft([]);setMode("scale");setMsg("Photo loaded. Tap two known ruler marks.");}
 function point(e:React.PointerEvent<HTMLDivElement>):P|null{const el=img.current;if(!el||!size.w)return null;const r=e.currentTarget.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*size.w,y:(e.clientY-r.top)/r.height*size.h};}
 function tap(e:React.PointerEvent<HTMLDivElement>){const p=point(e);if(!p)return;if(mode==="scale"){setCal(v=>v.length>=2?[p]:[...v,p]);setMsg(cal.length?"Both marks selected. Enter their millimetre values.":"First mark selected. Tap the second mark.");}else if(mode==="log"){setLog(v=>[...v,p]);}else if(mode==="defect"){setDraft(v=>[...v,p]);}}
 function finish(){if(mode==="log"&&log.length>=3){setMode("plan");setMsg("Log boundary saved.");}if(mode==="defect"&&draft.length>=3){setBad(v=>[...v,draft]);setDraft([]);setMode("plan");setMsg("Defect area excluded.");}}
 function edit(id:string,p:Partial<Board>){setBoards(v=>v.map(b=>b.id===id?{...b,...p}:b));}
 const planned=boards.map(b=>({ ...b,n:result?.cuts.filter(c=>c.id===b.id).length||0 }));
 return <div className="app-shell">
  <header><div className="logo">SL</div><div><b>SAWMILL PLANNER</b><small>PHOTO · MEASURE · CUT</small></div><span className="top-note">FIELD TOOL</span></header>
  <main>
   <section className="hero"><span className="eyebrow">LOG-TO-PLANK CUT CALCULATOR</span><h1>Make every cut<br/><em>count.</em></h1><p>Measure a log from a photo, map usable wood and test a cutting list before the blade starts.</p><div className="steps"><span>01 CALIBRATE</span><span>02 TRACE</span><span>03 PLAN</span></div></section>
   <div className="columns">
    <section className="panel photo-panel"><div className="heading"><div><span className="eyebrow">01 / LOG PHOTO</span><h2>Cross-section</h2></div><button className="outline" onClick={()=>file.current?.click()}>{url?"Change photo":"＋ Add photo"}</button><input ref={file} hidden type="file" accept="image/*" capture="environment" onChange={e=>load(e.target.files?.[0])}/></div>
     {!url?<button className="empty-photo" onClick={()=>file.current?.click()}><b>◎</b><strong>Take or choose a log photo</strong><small>Keep the camera square to the log end. Include the mill ruler close to the wood face.</small></button>:<>
      <div className="photo"><div className="stage" onPointerDown={tap}><img ref={img} src={url} alt="Log end" onLoad={e=>setSize({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})}/><svg viewBox={"0 0 "+size.w+" "+size.h} preserveAspectRatio="none">
       {cal.map((p,i)=><g key={"c"+i}><circle cx={p.x} cy={p.y} r="12" className="calpoint"/><text x={p.x+14} y={p.y-12}>{i+1}</text></g>)}
       {log.length>0&&<><polygon points={log.map(p=>p.x+","+p.y).join(" ")} className="logpoly"/>{log.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="8" className="logpoint"/>)}</>}
       {bad.map((d,i)=><polygon key={i} points={d.map(p=>p.x+","+p.y).join(" ")} className="badpoly"/>)}
       {draft.length>0&&<polygon points={draft.map(p=>p.x+","+p.y).join(" ")} className="badpoly"/>}
       {lines&&result?.cuts.map(c=><g key={c.pass}><line x1="0" x2={size.w} y1={c.top} y2={c.top} className="cutline"/><text x="12" y={c.top-8} className="cuttext">{c.name} · pass {c.pass}</text></g>)}
      </svg></div><div className="caption"><span>{size.w} × {size.h}px</span><span>{scale?scale.toFixed(3)+" px/mm":"NOT CALIBRATED"}</span></div></div>
      <nav className="tabs">{[["scale","Scale"],["log","Boundary"],["defect","Defects"],["plan","Plan"]].map((x,i)=><button key={x[0]} className={mode===x[0]?"active":""} onClick={()=>setMode(x[0])}><small>0{i+1}</small>{x[1]}</button>)}</nav>
      <div className="instructions">
       {mode==="scale"&&<><b>Calibrate the photo scale</b><p>Tap two ruler marks in the image. Enter the actual millimetre value for each mark.</p><div className="two"><label>First mark (mm)<input type="number" value={values[0]} onChange={e=>setValues([e.target.value,values[1]])}/></label><label>Second mark (mm)<input type="number" value={values[1]} onChange={e=>setValues([values[0],e.target.value])}/></label></div><div className="actions"><span>{cal.length}/2 points · {scale?scale.toFixed(3)+" px/mm":"awaiting calibration"}</span><button onClick={()=>setCal([])}>Reset</button></div></>}
       {mode==="log"&&<><b>Trace the usable wood boundary</b><p>Tap around the solid wood edge. Use at least three points, keeping loose bark outside the outline.</p><div className="actions"><span>{log.length} points</span><button onClick={()=>setLog([])}>Clear</button><button className="primary" disabled={log.length<3} onClick={finish}>Finish boundary</button></div></>}
       {mode==="defect"&&<><b>Mark unusable areas</b><p>Trace rot, large checks or damaged wood. Each polygon excludes board layers it intersects.</p><div className="actions"><span>{bad.length} excluded · {draft.length} current points</span><button onClick={()=>setDraft([])}>Clear</button><button className="primary" disabled={draft.length<3} onClick={finish}>Save defect</button></div></>}
       {mode==="plan"&&<><b>Review the cut plan</b><p>Change plank sizes, kerf or allowance and the cut overlay recalculates. This is a planning estimate, not a saw-control instruction.</p><div className="actions"><button onClick={()=>setMode("log")}>Edit boundary</button><button onClick={()=>setMode("defect")}>Add defect</button><button onClick={()=>setLines(v=>!v)}>{lines?"Hide lines":"Show lines"}</button></div></>}
      </div>
     </>}
     <p className="status">{msg}</p>
    </section>
    <aside className="panel settings"><div className="heading"><div><span className="eyebrow">02 / MILL SETTINGS</span><h2>Cut list</h2></div><span className="tag">LIVE</span></div>
     <label className="kerf">Blade kerf · mm<input type="number" min="0" step=".1" value={kerf} onChange={e=>setKerf(e.target.value)}/></label><small className="help">Material lost between consecutive cuts.</small>
     <div className="board-head"><b>Target plank sizes</b><button onClick={()=>setBoards(v=>[...v,{id:String(Date.now()),name:"New size",t:25,w:100,q:4,a:3}])}>＋ Add size</button></div>
     {boards.map((b,i)=><article className="board" key={b.id}><div className="board-title"><span>0{i+1}</span><input aria-label="Plank label" value={b.name} onChange={e=>edit(b.id,{name:e.target.value})}/><button onClick={()=>setBoards(v=>v.filter(x=>x.id!==b.id))}>×</button></div><div className="board-fields">
      <label>Thickness mm<input type="number" min="1" value={b.t} onChange={e=>edit(b.id,{t:Number(e.target.value)})}/></label><label>Width mm<input type="number" min="1" value={b.w} onChange={e=>edit(b.id,{w:Number(e.target.value)})}/></label><label>Quantity<input type="number" min="0" value={b.q} onChange={e=>edit(b.id,{q:Number(e.target.value)})}/></label><label>Allowance mm<input type="number" min="0" value={b.a} onChange={e=>edit(b.id,{a:Number(e.target.value)})}/></label></div><small className="planned">{planned[i].n} / {b.q} planned</small></article>)}
     <p className="help">Rows are priority order. Allowance is added to cutting thickness.</p>
    </aside>
   </div>
   <section className="panel output"><div className="heading"><div><span className="eyebrow">03 / OUTPUT</span><h2>Cut plan</h2></div><span className="tag">{result?result.cuts.length+" BOARDS":"AWAITING MEASUREMENTS"}</span></div>
    {!ready?<div className="result-empty"><b>Measurements needed</b><p>Add a photo, calibrate the scale and trace the usable log boundary.</p></div>:<>
     <div className="summary"><div><b>{result?.cuts.length}</b><small>PLANKS PLANNED</small></div><div><b>{planned.reduce((s,b)=>s+b.n,0)} / {boards.reduce((s,b)=>s+b.q,0)}</b><small>REQUESTED QUANTITY</small></div><div><b>{result?.remaining.toFixed(0)} mm</b><small>REMAINING HEIGHT</small></div></div>
     <div className="cut-table"><div className="cut-row table-head"><span>PASS</span><span>PLANK SIZE</span><span>HEIGHT FROM BOTTOM</span><span>WIDTH</span></div>{result?.cuts.map(c=><div className="cut-row" key={c.pass}><span>{String(c.pass).padStart(2,"0")}</span><b>{c.name}</b><span>{((result.box.maxY-c.top)/scale).toFixed(0)} mm</span><span>{c.width.toFixed(0)} mm</span></div>)}</div>
     {result?.failed.length?<div className="warnings"><b>Not fitted</b>{result.failed.map((x,i)=><p key={i}>{x}</p>)}</div>:null}
    </>}
    <p className="disclaimer">Planning estimate only. Confirm dimensions, log stability, defects and safe mill setup at the machine. Perspective distortion and an uneven log face can introduce error.</p>
   </section>
   <footer><b>SAWMILL PLANNER</b><span>Photos and measurements stay in this browser.</span></footer>
  </main>
 </div>;
}
