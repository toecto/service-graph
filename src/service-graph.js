(() => {
'use strict'
const colors = {web:'#589eff', folder:'#ffb55c', socket:'#ae8bff', sftp:'#40d6b1', database:'#ec86c6', queue:'#f48368', other:'#97a6ba'}
const labels = {web:'HTTP',folder:'Folder',socket:'Socket',sftp:'SFTP',database:'Database',queue:'Queue',other:'Other'}
const modes = ['Collapse','Show connectors','Show details']
const paths = {
 copy:'M9 9h12v12H9zM5 15H3V3h12v2',
 check:'M4 12l5 5L20 6',
 save:'M4 3h12l5 5v13H3V3h1M7 3v6h9V3M7 21v-8h10v8',
 comment:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 9h8M8 13h5',
 doc:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h6',
 order:'M12 20V4M5 11l7-7 7 7',
 graph:'M5 6l14 6-14 6z M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
 moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
 fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M18 6L6 18',
 service:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 process:'M4 5h16v14H4zM8 9l3 3-3 3m5 0h3',
 down:'M5 9l7 7 7-7',
 all:'M3 3h18v18H3zM7 12l3 3 7-7',
}
const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[key]+'"/></svg>'
function el(parent,tag,cls,content){
 const e=document.createElement(tag)
 e.className=cls
 if(content!=null)e.textContent=content
 parent.append(e)
 return e
}
function button(parent,key,title,fn){
 const b=el(parent,'button','sg-btn')
 b.type='button'
 b.innerHTML=icon(key)
 b.title=title
 b.setAttribute('aria-label',title)
 b.onclick=fn
 return b
}
function protocol(address){
 const scheme=address.split(':')[0].toLowerCase()
 if(['http','https'].includes(scheme))return 'web'
 if(['ftp','ftps','sftp'].includes(scheme))return 'sftp'
 if(['tcp','udp','ws','wss','socket'].includes(scheme))return 'socket'
 if(['amqp','amqps','kafka','mqtt','queue','rabbitmq'].includes(scheme))return 'queue'
 if(/^(postgres(ql)?|mysql|mongodb|redis|jdbc|mssql|sqlserver|oracle)$/.test(scheme)||/^(server|data source)=/i.test(address))return 'database'
 if(scheme==='file'||/^(?:[a-z]:)?[\\/]/i.test(address))return 'folder'
 return 'other'
}
function normalize(address){
 const path=address.replaceAll('\\','/').replace(/\/+$/,'')
 try {
  const u=new URL(path)
  if(u.host)return u.protocol+'//'+u.host.toLowerCase()+u.pathname.replace(/\/+$/,'')
 }catch{}
 return path
}
// Explore both glob automata together. A star can consume a character or advance.
function overlap(a,b){
 const todo=[[0,0]],seen=new Set()
 while(todo.length){
  const [i,j]=todo.pop(),key=i+','+j
  if(seen.has(key))continue
  seen.add(key)
  const x=a[i],y=b[j]
  if(!x&&!y)return true
  if(x==='*')todo.push([i+1,j])
  if(y==='*')todo.push([i,j+1])
  if(x&&y&&(x===y||'*?'.includes(x)||'*?'.includes(y)))
   todo.push([i+(x!=='*'),j+(y!=='*')])
 }
 return false
}
const clean=value=>typeof value==='string'?value.trim():''
function nodeKey(server,name){
 return JSON.stringify([clean(server),clean(name)])
}
function lineKey(a,b){
 return JSON.stringify([a,b].sort())
}
function endpointKey(id,name){
 return JSON.stringify([id,clean(name)])
}
function parseReports(text){
 const nodes=new Map(),connectors=new Map(),routes=[],comments=[],diagnostics=[]
 function merge(target,row,fields,report){
  for(const field of fields){
   let value=row[field]
   if(value==null||value==='')continue
   if(field==='external'){
    if(typeof value!=='boolean'){report('Expected a boolean for external');continue}
   }else if(field==='masks'||field==='data'){
    if(![value].flat().every(v=>typeof v==='string')){report('Invalid '+field);continue}
    if(field==='masks'){
     target.masks=[...new Set([...(target.masks||[]),...[value].flat()])]
     continue
    }
   }else{
    if(!clean(value)){report('Invalid '+field);continue}
    value=clean(value)
   }
   if(target[field]===undefined)target[field]=value
   else if(JSON.stringify(target[field])!==JSON.stringify(value))report('Conflicting '+field+' (kept first value)')
  }
 }
 for(const [i,line] of text.split(/\r?\n/).entries()){
  if(!line.trim())continue
  let row
  const report=message=>diagnostics.push({line:i+1,source:clean(row?.source),message})
  try{row=JSON.parse(line.trim())}catch{report('Invalid JSON');continue}
  if(!['node','connector','proxy','comment'].includes(row?.record)){report('Unknown record type');continue}
  if(row.record==='comment'){
   const ref=prefix=>{
    const server=row[prefix+'Server'],name=row[prefix+'Node'],port=row[prefix+'Connector']
    if((server!=null&&typeof server!=='string')||!clean(name)||!clean(port))return
    return endpointKey(nodeKey(server,name),port)
   }
   const a=ref('from'),b=ref('to')
   if(!a||!b||!clean(row.text)){report('Incomplete comment');continue}
   comments.push({key:lineKey(a,b),text:row.text.trim(),source:clean(row.source),report})
   continue
  }
  if(!clean(row.nodeName)||(row.server!=null&&typeof row.server!=='string')){report('Invalid node identity');continue}
  const id=nodeKey(row.server,row.nodeName)
  if(row.record==='proxy'){routes.push({id,from:clean(row.from),to:clean(row.to),report});continue}
  if(row.record==='connector'&&!clean(row.name)){report('Missing connector name');continue}
  if(!nodes.has(id))nodes.set(id,{id,name:clean(row.nodeName),server:clean(row.server),connectors:[]})
  const node=nodes.get(id)
  if(row.record==='node'){
   merge(node,row,['type','subsystem','external','folder','documentation','description'],report)
  }else{
   const name=clean(row.name),key=endpointKey(id,name)
   if(!connectors.has(key)){
    const port={name}
    node.connectors.push(port)
    connectors.set(key,port)
   }
   merge(connectors.get(key),row,['role','direction','address','data','masks'],report)
  }
 }
 for(const {id,from,to,report} of routes){
  const entrance=connectors.get(endpointKey(id,from)),exit=connectors.get(endpointKey(id,to))
  if(!entrance||!exit||entrance===exit){
   report('Unresolved proxy route: '+from+' → '+to)
   if(entrance)entrance.broken=true
   continue
  }
  entrance.forwardTo??=[]
  if(!entrance.forwardTo.includes(to))entrance.forwardTo.push(to)
 }
 return {data:[...nodes.values()],comments,diagnostics}
}
function inventory(input){
 const {data,comments,diagnostics}=parseReports(input)
 const nodes=new Map(),ports=[]
 for(const n of data){
  const node={...n,ports:[]}
  nodes.set(node.id,node)
  for(const raw of n.connectors||[]){
   const address=String(raw.address||'').trim()
   const c={...raw,node,address,kind:protocol(address),key:normalize(address),
    right:raw.role==='client',peers:[],routes:[],masks:[raw.masks??raw.data??[]].flat().filter(Boolean).map(String)}
   ports.push(c)
   node.ports.push(c)
  }
 }
 const edges=[]
 for(const a of ports){
  if(a.role==='proxy'||a.forwardTo){
   const names=a.forwardTo??[]
   for(const name of names){
    const b=a.node.ports.find(p=>p.name===name&&p!==a)
    if(b){a.routes.push(b);b.routes.push(a)}
    else a.broken=true
   }
   if(!names.length)a.broken=true
  }
  if(!a.right||!a.key||!['in','out','both'].includes(a.direction))continue
  for(const b of ports){
   if(!['listener','proxy'].includes(b.role)||!['in','out','both'].includes(b.direction)||!b.key||a.kind!==b.kind)continue
   if(a.direction===b.direction&&a.direction!=='both')continue
   if(a.key!==b.key&&!a.key.startsWith(b.key+'/'))continue
   if(['folder','sftp'].includes(a.kind)&&a.masks.length&&b.masks.length&&
      !a.masks.some(x=>b.masks.some(y=>overlap(x,y))))continue
   a.peers.push(b);b.peers.push(a)
   edges.push([a,b])
  }
 }
 for(const p of ports){
  p.issue=!['client','listener','proxy'].includes(p.role)||!['in','out','both'].includes(p.direction)?'Invalid role or direction':!p.address?'Missing address':p.broken?'Missing proxy exit':
   !p.peers.length?({in:'Unknown source',out:'Unknown destination',both:'Unknown peer'}[p.direction]||'No match'):
   p.peers.length>1?'Multiple matches · '+p.peers.length:''
 }
 const byLine=new Map()
 for(const pair of edges){
  const [a,b]=pair
  pair.notes=[]
  byLine.set(lineKey(endpointKey(a.node.id,a.name),endpointKey(b.node.id,b.name)),pair)
 }
 for(const {key,text,source,report} of comments){
  const pair=byLine.get(key)
  if(!pair){report('Comment has no matching connection');continue}
  if(!pair.notes.some(n=>n.text===text&&n.source===source))pair.notes.push({text,source})
 }
 return {nodes,edges,diagnostics,byLine}
}
function subsystemLabel(parent,n){
 const label=el(parent,'span','sg-sub',n.subsystem||'Unassigned')
 label.title=n.external?'External system':'Internal system'
}
const WIDTH=268
// Sample the same cubic control points used by SVG to locate crossings.
function traceCurve(edge,controls){
 let [x,y]=edge.start
 const points=[[x,y]]
 for(const section of controls){
  if(section.length===2)points.push(section)
  else{
   const [a,b,c,d,u,v]=section
   for(let i=1;i<=24;i++){
    const t=i/24,s=1-t
    points.push([s*s*s*x+3*s*s*t*a+3*s*t*t*c+t*t*t*u,
                 s*s*s*y+3*s*s*t*b+3*s*t*t*d+t*t*t*v])
   }
  }
  ;[x,y]=points[points.length-1]
 }
 edge.path='M'+edge.start.join(' ')+controls.map(p=>(p.length===2?'L':'C')+p.join(' ')).join('')
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 edge.bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
 edge.points=points
}
// Later connections pass above earlier ones. Mask only actual intersections,
// leaving parallel lines, shared endpoints and other protocols untouched.
function crossings(lower,upper,zoom){
 const [l,t,r,b]=lower.bounds,[L,T,R,B]=upper.bounds
 if(r<L||R<l||b<T||B<t)return []
 const hits=[]
 for(let i=1;i<lower.points.length;i++){
  const [x,y]=lower.points[i-1],[u,v]=lower.points[i]
  if(Math.max(x,u)<L||Math.min(x,u)>R||Math.max(y,v)<T||Math.min(y,v)>B)continue
  const dx=u-x,dy=v-y
  for(let j=1;j<upper.points.length;j++){
   const [a,c]=upper.points[j-1],[e,f]=upper.points[j]
   const ex=e-a,ey=f-c,det=dx*ey-dy*ex
   if(Math.abs(det)<1e-6)continue
   const p=((a-x)*ey-(c-y)*ex)/det,q=((a-x)*dy-(c-y)*dx)/det
   if(p<0||p>1||q<0||q>1)continue
   const px=x+dx*p,py=y+dy*p
   if([lower.start,lower.end,upper.start,upper.end].some(([sx,sy])=>Math.hypot(px-sx,py-sy)*zoom<4))continue
   const sine=Math.abs(det)/(Math.hypot(dx,dy)*Math.hypot(ex,ey))
   hits.push([px,py,Math.min(4/zoom,(0.8+1/zoom)/sine)])
  }
 }
 return hits
}
let graphSequence=0

// Test sampled curves against padded comment bounds, including long straight runs.
function cutsBox(points,[l,t,r,b]){
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i]
  if(Math.max(x,u)<=l||Math.min(x,u)>=r||Math.max(y,v)<=t||Math.min(y,v)>=b)continue
  if(x===u||y===v)return true
  const a=(l-x)/(u-x),c=(r-x)/(u-x),d=(t-y)/(v-y),e=(b-y)/(v-y)
  if(Math.max(Math.min(a,c),Math.min(d,e))<Math.min(Math.max(a,c),Math.max(d,e)))return true
 }
 return false
}
function avoidNotes(edge,boxes,cards,lanes,gap){
 if(!boxes.some(box=>cutsBox(edge.points,box)))return
 const {start:[x,y],end:[u,v],mid}=edge
 const obstacles=[...boxes]
 for(const card of cards.values())obstacles.push([card.x,card.y,card.x+WIDTH,card.y+card.elem.offsetHeight])
 const heights=new Set([mid])
 for(const [l,t,r,b] of obstacles){
  if(l>Math.max(x,u)+60||r<Math.min(x,u)-60)continue
  heights.add(t-10)
  heights.add(b+10)
 }
 const ordered=[...heights].sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid))
 const offsets=[32,14,6,56]
 let best=null,score=Infinity
 for(const lane of ordered){
  if(Math.abs(lane-mid)>score)break
  // Try different exit lengths to turn in narrow gaps beside the ports.
  const exits=(px,py,sign)=>offsets.map(d=>px+sign*d).filter(turn=>
   !obstacles.some(box=>cutsBox([[px,py],[turn,py],[turn,lane]],box)))
  const starts=exits(x,y,1),ends=exits(u,v,-1)
  for(const a of starts)for(const b of ends){
   const lo=Math.min(a,b),hi=Math.max(a,b)
   if(hi-lo<12||obstacles.some(([l,t,r,h])=>lane>t&&lane<h&&l<hi&&r>lo))continue
   const overlap=lanes.some(run=>run.edge!==edge&&run.lo<hi&&run.hi>lo&&Math.abs(run.lane-lane)<gap)
   const cost=Math.abs(lane-mid)+(overlap?80:0)+.2*(Math.abs(a-x-32)+Math.abs(u-b-32))
   if(cost>=score)continue
   const dir=Math.sign(b-a)
   const bend=(p,q,s)=>Math.min(18,Math.abs(p-q)/2,(hi-lo)/3,s)
   const f=bend(y,lane,a-x),g=bend(v,lane,u-b)
   const sy=Math.sign(lane-y),sv=Math.sign(v-lane)
   const candidate={start:edge.start}
   traceCurve(candidate,[[a-f,y],[a,y,a,y,a,y+sy*f],[a,lane-sy*f],
    [a,lane,a,lane,a+dir*f,lane],[b-dir*g,lane],[b,lane,b,lane,b,lane+sv*g],
    [b,v-sv*g],[b,v,b,v,b+g,v],[u,v]])
   if(obstacles.some(box=>cutsBox(candidate.points,box)))continue
   candidate.marker=[(a+b+dir*(f-g))/2,lane,dir>0?0:180]
   best={candidate,lo,hi,lane}
   score=cost
  }
 }
 if(best){
  Object.assign(edge,best.candidate)
  const run=lanes.find(r=>r.edge===edge)
  const {lo,hi,lane}=best
  if(run)Object.assign(run,{lo,hi,lane})
  else lanes.push({edge,lo,hi,lane})
 }
}

function layoutRoutes(edges,cards,zoom,notes){
 const boxes=[...notes.values()].map(c=>[c.x-7,c.y-7,c.x+WIDTH+7,c.y+c.elem.offsetHeight+7])
 const routes=[],runs=[]
 const gap=10/zoom
 function anchor(card,port){
  const offset=card.mode?port.elem.offsetTop+port.elem.offsetHeight/2:card.elem.offsetHeight/2
  return [card.x+(port.right?WIDTH:0),card.y+offset]
 }
 for(const pair of edges){
  const [a,b]=pair
  const left=cards.get(a.node.id),right=cards.get(b.node.id)
  if(!left||!right)continue
  const start=anchor(left,a),end=anchor(right,b)
  const [x,y]=start,[u,v]=end
  const edge={a,b,pair,start,end,mid:(y+v)/2}
  if(u<x){
   const [upper,lower]=left.y<right.y?[left,right]:[right,left]
   const bottom=upper.y+upper.elem.offsetHeight,top=lower.y
   if(top>bottom){
    const padding=Math.min(8,(top-bottom)/3)
    edge.min=bottom+padding
    edge.max=top-padding
    if(edge.mid<edge.min||edge.mid>edge.max)edge.mid=(bottom+top)/2
   }
  }
  routes.push(edge)
  if(u<x||(u>x&&Math.abs(y-v)*zoom<1)){
   runs.push({edge,lo:Math.min(x,u),hi:Math.max(x,u),original:edge.mid,lane:edge.mid})
  }
 }
 // Keep the first run in place. Reserve the original heights of unrelated runs.
 const overlaps=(a,b)=>a.lo<b.hi&&b.lo<a.hi
 for(const [i,run] of runs.entries()){
  const shared=runs.slice(0,i).some(other=>overlaps(run,other)&&Math.abs(run.original-other.original)*zoom<1)
  if(!shared)continue
  for(let n=1;n<=2*runs.length+2;n++){
   const lane=run.edge.mid+(n%2?1:-1)*Math.ceil(n/2)*gap
   if(lane<run.edge.min||lane>run.edge.max)continue
   if(runs.some(other=>other!==run&&overlaps(run,other)&&Math.abs(other.lane-lane)<gap-.001))continue
   run.lane=lane
   run.edge.mid=lane
   break
  }
 }
 for(const edge of routes){
  const {start:[x,y],end:[u,v],mid}=edge
  const dx=Math.max(42,Math.abs(u-x)*.46)
  let angle=180
  if(u<=x){
   traceCurve(edge,[[x+70,y,x+70,mid,x,mid],[u,mid],[u-70,mid,u-70,v,u,v]])
  }else if(mid!==(y+v)/2){
   const bend=(u-x)/6
   traceCurve(edge,[[x+bend,y,x+bend,mid,x+2*bend,mid],[u-2*bend,mid],[u-bend,mid,u-bend,v,u,v]])
   angle=0
  }else{
   traceCurve(edge,[[x+dx,y,u-dx,v,u,v]])
   angle=Math.atan2(v-y,u-x-dx)*180/Math.PI
  }
  edge.marker=[(x+u)/2,mid,angle]
  if(boxes.length)avoidNotes(edge,boxes,cards,runs,gap)
 }
 return routes
}
function commentPreview(text){
 const words=text.match(/\S+/g)||[]
 const end=words.findIndex(word=>/[.!?…][”"')\]]*$/.test(word))
 const length=Math.min(5,end<0?words.length:end+1)
 return length<words.length?words.slice(0,length).join(' ')+'…':text
}
// Select a point on the curve near the arrow, keeping controls clear where possible.
function notePosition(edge,zoom,occupied){
 const [mx,my]=edge.marker
 let best=Infinity,position=[mx,my]
 for(let i=1;i<edge.points.length;i++){
  const [x,y]=edge.points[i-1],[u,v]=edge.points[i]
  const samples=Math.min(64,Math.max(1,Math.ceil(Math.hypot(x-u,y-v)*zoom/6)))
  for(let j=0;j<samples;j++){
   const px=x+(u-x)*j/samples,py=y+(v-y)*j/samples
   const arrow=Math.hypot(px-mx,py-my)*zoom
   const margin=Math.min(...[edge.start,edge.end].map(([a,b])=>Math.hypot(px-a,py-b)*zoom))
   const collision=occupied.some(([a,b])=>Math.hypot(px-a,py-b)*zoom<24)
   const cost=Math.abs(arrow-22)+Math.max(0,18-arrow)*3+Math.max(0,13-margin)*6+(collision?100:0)
   if(cost<best){best=cost;position=[px,py]}
  }
 }
 return position
}
// Use 48 bits of FNV-1a for stable, exactly representable numeric references.
function linkId(key){
 let hash=0xcbf29ce484222325n
 for(const byte of new TextEncoder().encode(key)){
  hash=BigInt.asUintN(64,(hash^BigInt(byte))*0x100000001b3n)
 }
 return Number(hash>>16n)
}
function linkIndex(entries){
 const forward=new Map(),reverse=new Map()
 for(const [key,item] of entries){
  const id=linkId(key)
  if(reverse.has(id))throw Error('Ambiguous desktop link ID')
  forward.set(item,id)
  reverse.set(id,item)
 }
 return {forward,reverse}
}
const linkPrefix='#sg2='
const maxLinkBytes=1024*1024
async function encodeDesktop(state){
 const bytes=new TextEncoder().encode(JSON.stringify(state))
 if(bytes.length>maxLinkBytes)throw Error('Desktop too large')
 const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))
 const data=new Uint8Array(await new Response(stream).arrayBuffer())
 let binary=''
 for(const byte of data)binary+=String.fromCharCode(byte)
 return linkPrefix+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
async function decodeDesktop(hash){
 const text=hash.slice(linkPrefix.length)
 if(text.length>maxLinkBytes*2||!/^[A-Za-z0-9_-]+$/.test(text))throw Error('Invalid desktop link')
 const binary=atob(text.replaceAll('-','+').replaceAll('_','/'))
 const data=Uint8Array.from(binary,c=>c.charCodeAt(0))
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))
 const reader=stream.getReader()
 const decoder=new TextDecoder()
 let json='',size=0
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  size+=value.length
  if(size>maxLinkBytes){
   await reader.cancel()
   throw Error('Desktop too large')
  }
  json+=decoder.decode(value,{stream:true})
 }
 const [x,y,zoom,cards,notes,settings]=JSON.parse(json+decoder.decode())
 const valid=rows=>Array.isArray(rows)&&rows.every(row=>Array.isArray(row)&&row.length===4&&
  row.every(Number.isSafeInteger)&&[0,1,2].includes(row[3]))
 if(![x,y,zoom].every(Number.isSafeInteger)||zoom<50||zoom>2500||!valid(cards)||!valid(notes)){
  throw Error('Invalid desktop state')
 }
 return {x,y,z:zoom/1000,cards,notes,settings}
}

class ServiceGraph {
 static nodeKey=nodeKey
 static inventory=inventory
 constructor(root,data,initial=[],config={}){
  this.graphId=++graphSequence
  this.root=root
  Object.assign(this,inventory(data))
  this.cards=new Map()
  this.notes=new Map()
  this.nodeLinks=linkIndex([...this.nodes.keys()].map(id=>[id,id]))
  this.noteLinks=linkIndex([...this.byLine].filter(([,pair])=>pair.notes.length))
  this.selected=new Set()
  this.x=this.y=0
  this.z=1
  root.classList.add('sg')
  root.replaceChildren()
  this.header=el(root,'header','sg-top')
  const brand=el(this.header,'div','sg-brand')
  this.title=(typeof config?.title==='string'&&config.title.trim())||'Service Graph'
  brand.title=this.title
  brand.innerHTML=icon('graph')
  el(brand,'span','',this.title)
  if(typeof config?.icon==='string'&&config.icon.trim()){
   try{
    const url=new URL(config.icon,document.baseURI)
    if(url.origin===location.origin&&/^https?:$/.test(url.protocol)&&/\.(svg|png)$/i.test(url.pathname)){
     const logo=new Image()
     logo.alt=''
     logo.onload=()=>brand.firstElementChild.replaceWith(logo)
     logo.src=url.href
    }
   }catch{
    // Keep the built-in icon for invalid paths.
   }
  }
  this.search()
  if(this.diagnostics.length){
   const issues=el(this.header,'details','sg-issues')
   el(issues,'summary','','⚠ '+this.diagnostics.length)
   const list=el(issues,'div','')
   for(const item of this.diagnostics)el(list,'p','','Line '+item.line+(item.source?' · '+item.source:'')+' — '+item.message)
   this.header.addEventListener('focusin',e=>{if(!issues.contains(e.target))issues.open=false})
  }
  this.counter=el(this.header,'span','sg-count')
  const save=this.saveButton=button(this.header,'save','Save desktop',()=>this.savePanel?this.closeSave():this.save())
  save.setAttribute('aria-haspopup','dialog')
  save.setAttribute('aria-expanded','false')
  el(save,'span','','Save')
  this.toggle=button(this.header,'sun','Switch theme',()=>this.theme(root.dataset.theme!=='light'))
  this.theme(document.cookie.split('; ').includes('sgTheme=light'),false)
  this.stage=el(root,'div','sg-stage')
  this.world=el(this.stage,'div','sg-world')
  this.svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  this.world.append(this.svg)
  this.box=el(this.stage,'div','sg-box')
  this.empty=el(this.stage,'div','sg-empty','Search for a service to add it to the desktop')
  const bottom=el(this.stage,'div','sg-bottom')
  const zoom=el(bottom,'div','sg-tools sg-zoom')
  button(zoom,'minus','Zoom out',()=>this.zoom(.82))
  this.percent=el(zoom,'button','sg-btn')
  this.percent.type='button'
  this.percent.title='Fit all'
  this.percent.onclick=()=>this.fit()
  button(zoom,'plus','Zoom in',()=>this.zoom(1/.82))
  const tools=el(bottom,'div','sg-tools sg-area')
  this.areaButton=button(tools,'fit','Select area',()=>this.setAreaMode(!this.areaMode))
  this.setAreaMode(false)
  const legend=el(this.stage,'div','sg-legend')
  for(const k of new Set([...this.nodes.values()].flatMap(n=>n.ports.map(p=>p.kind)))){
   el(legend,'span','',labels[k]).style.setProperty('--c',colors[k])
  }
  button(tools,'all','Select all',()=>this.select(this.items().keys()))
  this.trash=button(tools,'trash','Remove selection',()=>this.remove(this.selected))
  this.buildCatalog()
  this.tip=el(root,'div','sg-tip')
  this.tip.setAttribute('role','tooltip')
  this.hideTip()
  this.events()
  this.hashChange=()=>{this.ready=this.restore(initial)}
  this.hashChange()
  window.addEventListener('hashchange',this.hashChange)
 }
 theme(light,save=true){
  this.root.dataset.theme=light?'light':'dark'
  this.toggle.innerHTML=icon(light?'moon':'sun')
  if(save)document.cookie='sgTheme='+this.root.dataset.theme+'; Max-Age=31536000; Path=/; SameSite=Lax'
 }
 matches(n,query){
  return [n.name,n.server,n.subsystem,n.description,...n.ports.flatMap(p=>[p.name,p.address])]
   .join(' ').toLowerCase().includes(query.trim().toLowerCase())
 }
 dismiss(){
  this.catalog.hidden=true
  this.input.setAttribute('aria-expanded','false')
 }
 openNode(n){
  this.dismiss()
  this.stage.focus({preventScroll:true})
  const [x,y]=this.center()
  const existing=this.cards.get(n.id)
  const c=existing||this.add(n.id,0,0,1)
  c.elem.style.zIndex=String(++this.layer)
  this.select([n.id])
  if(existing){
   this.panBy((x-c.x-WIDTH/2)*this.z,(y-c.y-c.elem.offsetHeight/2)*this.z)
  }else this.placeFromSearch(c)
 }
 search(){
  const wrap=el(this.header,'div','sg-search')
  wrap.innerHTML=icon('search')
  const input=el(wrap,'input','')
  input.placeholder='Search services and processes…'
  input.setAttribute('aria-label',input.placeholder)
  input.autocomplete='off'
  this.input=input
  el(wrap,'kbd','','/')
  input.setAttribute('aria-expanded','false')
  input.onfocus=input.oninput=()=>this.showCatalog()
  wrap.onclick=e=>{
   if(!this.catalog.contains(e.target)){
    input.focus()
    if(this.catalog.hidden)this.showCatalog()
   }
  }
  wrap.onfocusout=e=>{
   if(e.relatedTarget&&!wrap.contains(e.relatedTarget))this.dismiss()
  }
  wrap.onkeydown=e=>{
   if(e.key==='Escape'){
    e.preventDefault()
    this.dismiss()
    this.stage.focus()
    return
   }
   if(this.catalog.hidden||e.isComposing||!['Enter','ArrowDown','ArrowUp'].includes(e.key))return
   const rows=[...this.catalog.querySelectorAll('.sg-results button')].filter(b=>b.getClientRects().length)
   if(e.target!==input&&!rows.includes(e.target))return
   if(e.key==='Enter'){
    if(e.target===input){e.preventDefault();rows[0]?.click()}
    return
   }
   e.preventDefault()
   const index=e.target===input?(e.key==='ArrowDown'?0:rows.length-1):rows.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)
   const next=rows[index]||input
   next.focus()
  }
 }
 showCatalog(){
  this.catalog.hidden=false
  this.input.setAttribute('aria-expanded','true')
  this.refreshCatalog()
 }
 buildCatalog(){
  const panel=this.catalog=el(this.input.parentElement,'aside','sg-catalog')
  panel.hidden=true
  const top=el(panel,'div','sg-row')
  el(top,'strong','','Service catalog')
  const count=el(top,'small','')
  button(top,'close','Close catalog',()=>{this.dismiss();this.stage.focus()})
  const controls=el(panel,'div','sg-controls')
  const protocol=el(controls,'label','sg-protocol','Protocol')
  const protocolMenu=el(protocol,'select','')
  for(const [value,text] of Object.entries({all:'All',...labels}))el(protocolMenu,'option','',text).value=value
  el(protocol,'span','').innerHTML=icon('down')
  const toggle=el(controls,'label','sg-toggle')
  const group=el(toggle,'input','')
  group.type='checkbox'
  group.setAttribute('role','switch')
  group.checked=true
  el(toggle,'span','','Group by subsystem')
  const sorting=el(panel,'div','sg-sorting')
  const fields=Object.entries({name:'Name',server:'Server',subsystem:'Subsystem',links:'Connections',issues:'Issues'})
  let index=0,direction=1
  const sort=el(sorting,'button','','Sort by Name')
  sort.type='button'
  sort.title='Cycle sort field'
  sort.onclick=()=>{
   index=(index+1)%fields.length
   sort.textContent='Sort by '+fields[index][1]
   this.refreshCatalog()
  }
  const order=button(sorting,'order','Reverse sort direction',()=>{
   direction*=-1
   order.style.transform=direction===1?'':'scaleY(-1)'
   this.refreshCatalog()
  })
  this.catalogSettings=()=>[protocolMenu.value,group.checked,fields[index][0],direction]
  this.restoreCatalog=settings=>{
   const [protocol,grouped,field,dir]=Array.isArray(settings)?settings:[]
   protocolMenu.value=Object.keys(labels).includes(protocol)?protocol:'all'
   group.checked=grouped!==false
   index=Math.max(0,fields.findIndex(([key])=>key===field))
   direction=dir===-1?-1:1
   sort.textContent='Sort by '+fields[index][1]
   order.style.transform=direction===1?'':'scaleY(-1)'
  }
  const body=el(panel,'div','sg-results')
  const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
  const rows=[...this.nodes.values()].map(n=>({
   n,name:n.name,subsystem:n.subsystem||'Unassigned',server:n.server||'Unknown',
   issues:n.ports.filter(p=>p.issue).length,links:n.ports.reduce((s,p)=>s+p.peers.length,0)
  }))
  this.refreshCatalog=()=>{
   const groups=new Map(),key=fields[index][0]
   const visible=rows.filter(({n})=>this.matches(n,this.input.value)
     &&(protocolMenu.value==='all'||n.ports.some(p=>p.kind===protocolMenu.value)))
   visible.sort((a,b)=>direction*collator.compare(a[key],b[key])||collator.compare(a.name,b.name))
   for(const row of visible){
    const name=group.checked?row.subsystem:''
    if(!groups.has(name))groups.set(name,[])
    groups.get(name).push(row)
   }
   count.textContent=visible.length+' / '+rows.length
   body.replaceChildren()
   body.scrollTop=0
   if(!visible.length)el(body,'p','','No matching nodes')
   for(const name of [...groups.keys()].sort(collator.compare)){
    const section=name?el(body,'details',''):body
    if(name){
     section.open=true
     el(section,'summary','',name+'  ·  '+groups.get(name).length)
    }
    for(const {n,server,links,issues} of groups.get(name)){
     const present=this.cards.has(n.id)
     const b=el(section,'button','sg-row')
     b.type='button'
     b.classList.toggle('sg-external',!!n.external)
     const text=el(b,'span','sg-result-name')
     el(text,'div','',n.name)
     const meta=el(text,'small','sg-result-meta')
     subsystemLabel(meta,n)
     el(meta,'span','sg-host',server).title=server
     el(meta,'span','','· '+links+(links===1?' link':' links'))
     if(issues)el(b,'small','sg-warn','⚠ '+issues)
     b.title=present?'Center on card':'Add to table'
     el(b,'small',present?'sg-present':'',present?'On table':'+ Add')
     b.onclick=()=>this.openNode(n)
    }
   }
  }
  controls.onchange=this.refreshCatalog
 }
 hideTip(){
  clearTimeout(this.tipTimer)
  this.tip.hidden=true
 }
 describe(p,b){
  this.hideTip()
  this.tipTimer=setTimeout(()=>{
   if(!b.isConnected)return
   const tip=this.tip
   tip.replaceChildren()
   el(tip,'strong','',p.name||'Unnamed connector')
   el(tip,'div','',labels[p.kind]+' · '+(p.role||'Unknown role')+' · '+({in:'Incoming',out:'Outgoing',both:'Bidirectional'}[p.direction]||'Unknown direction'))
   el(tip,'code','',p.address||'Missing address')
   if(p.masks.length)el(tip,'div','',(['folder','sftp'].includes(p.kind)?'Masks: ':'Data: ')+p.masks.join(', '))
   if(p.issue)el(tip,'div','sg-warn',p.issue)
   for(const q of p.peers)el(tip,'div','','• '+q.node.name+' / '+(q.name||q.address))
   tip.hidden=false
   const r=b.getBoundingClientRect(),root=this.root.getBoundingClientRect()
   const clamp=(v,max)=>Math.max(6,Math.min(v,max-6))
   tip.style.left=clamp(r.left-root.left,root.width-tip.offsetWidth)+'px'
   const below=r.bottom-root.top+7
   tip.style.top=clamp(below+tip.offsetHeight<root.height?below:r.top-root.top-tip.offsetHeight-7,root.height-tip.offsetHeight)+'px'
  },200)
 }
 add(id,x,y,mode,avoid=false){
  if(this.cards.has(id))return this.cards.get(id)
  const n=this.nodes.get(id)
  if(!n)return
  const elem=el(this.world,'article','sg-card')
  const c={id,n,x,y,mode,elem}
  elem.card=c
  this.cards.set(id,c)
  this.render(c)
  if(avoid)this.place(c)
  return c
 }
 placeFromSearch(card){
  const {z,stage}=this
  const W=stage.clientWidth,H=stage.clientHeight
  const w=WIDTH*z,h=card.elem.offsetHeight*z
  const cx=(W-w)/2,cy=(H-h)/2
  const gap=Math.max(8,18*z)
  const related=new Set(card.n.ports.flatMap(p=>p.peers.map(q=>q.node.id)))
  const targets=[],blocked=[]
  // Each rectangle describes forbidden positions for the new card's top-left corner.
  for(const c of this.items().values()){
   if(c===card)continue
   const x=this.x+c.x*z,y=this.y+c.y*z,bottom=y+c.elem.offsetHeight*z
   blocked.push([x-w-gap,y-h-gap,x+w+gap,bottom+gap])
   if(related.has(c.id)&&x<W&&x+w>0&&y<H&&bottom>0){
    targets.push([x-w-gap,(y+bottom-h)/2],[x+w+gap,(y+bottom-h)/2])
   }
  }
  // Split the viewport around fixed controls. These regions stay put when panning.
  const bounds=stage.getBoundingClientRect()
  const viewport=[0,0,Math.max(0,W-w),Math.max(0,H-h)]
  let regions=[viewport]
  for(const tool of stage.querySelectorAll('.sg-tools,.sg-legend')){
   if(tool.hidden)continue
   const rect=tool.getBoundingClientRect()
   const l=rect.left-bounds.left-w-6,r=rect.right-bounds.left+6
   const t=rect.top-bounds.top-h-6,b=rect.bottom-bounds.top+6
   regions=regions.flatMap(([x,y,u,v])=>{
    if(u<=l||x>=r||v<=t||y>=b)return [[x,y,u,v]]
    return [[x,y,l,v],[r,y,u,v],[x,y,u,t],[x,b,u,v]].filter(([a,b,c,d])=>a<=c&&b<=d)
   })
  }
  if(!regions.length)regions=[viewport]
  const candidates=[[cx,cy],...targets]
  for(const [l,t,r,b] of [...blocked,...regions])candidates.push([l,t],[r,b])
  const xs=new Set(candidates.map(p=>p[0])),ys=new Set(candidates.map(p=>p[1]))
  let bestPan=Infinity,bestScore=Infinity,dx=0,dy=0
  for(const x of xs){
   const obstacles=blocked.filter(([l,,r])=>l<x&&x<r)
   for(const y of ys){
    if(obstacles.some(([,t,,b])=>t<y&&y<b))continue
    for(const [l,t,r,b] of regions){
     const sx=Math.max(l,Math.min(r,x))-x,sy=Math.max(t,Math.min(b,y))-y
     const pan=sx*sx+sy*sy
     if(pan>bestPan)continue
     const center=Math.hypot(x-cx,y-cy)
     let score=center
     if(targets.length){
      const near=Math.min(...targets.map(([a,b])=>Math.hypot(x-a,y-b)))
      score=.4*center+.6*near
     }
     if(pan===bestPan&&score>=bestScore)continue
     bestPan=pan
     bestScore=score
     card.x=(x-this.x)/z
     card.y=(y-this.y)/z
     dx=sx
     dy=sy
    }
   }
  }
  this.draw()
  this.panBy(dx,dy)
 }
 place(c){
  for(;;){
   const hit=[...this.items().values()].find(b=>b!==c&&Math.abs(b.x-c.x)<WIDTH+24&&c.y<b.y+b.elem.offsetHeight+24&&b.y<c.y+c.elem.offsetHeight+24)
   if(!hit)break
   c.y=hit.y+hit.elem.offsetHeight+24
  }
 }
 render(c){
  const {elem,n,mode}=c
  elem.replaceChildren()
  const head=el(elem,'div','sg-head')
  const row=el(head,'div','sg-row')
  const symbol=el(row,'span','sg-symbol '+(n.type==='process'?'proc':''))
  symbol.innerHTML=icon(n.type==='process'?'process':'service')
  symbol.title=n.type==='process'?'Process':'Service'
  elem.classList.toggle('sg-service',n.type==='service'&&!n.external)
  elem.classList.toggle('sg-external',!!n.external)
  subsystemLabel(row,n)
  el(row,'small','sg-server',n.server||'—').title=n.server||''
  const available=/^https?:\/\//i.test(n.documentation)
  const doc=el(row,'a','sg-btn')
  doc.innerHTML=icon('doc')
  doc.title=available?'Open documentation':'Documentation unavailable'
  doc.setAttribute('aria-label',doc.title)
  if(available){
   doc.href=n.documentation
   doc.target='_blank'
   doc.rel='noopener noreferrer'
  }else doc.setAttribute('aria-disabled','true')
  const cycle=()=>this.change(c,(mode+1)%3)
  button(row,['plus','down','minus'][mode],modes[(mode+1)%3],cycle)
  el(head,'strong','sg-title',n.name)
  head.ondblclick=e=>{if(!e.target.closest('button,a'))cycle()}
  if(!mode)return
  if(mode===2){
   const meta=el(elem,'div','sg-meta')
   el(meta,'b','',(n.type==='process'?'Process':'Service')+(n.external?' · External system':''))
   el(meta,'div','',n.description||'—')
   el(meta,'code','',n.folder||'—')
  }
  const cols=el(elem,'div','sg-cols')
  for(const right of [false,true]){
   const col=el(cols,'div',right?'right':'left')
   for(const p of n.ports.filter(p=>p.right===right)){
    const b=el(col,'button','sg-port')
    b.type='button'
    p.elem=b
    b.style.setProperty('--c',colors[p.kind])
    const arrow=p.direction==='both'?'↔':(p.direction==='out')===right?'→':'←'
    el(b,'i','',arrow)
    el(b,'span','',p.name||p.address||'—')
    if(p.issue)el(b,'em','',p.peers.length>1?'⚠'+p.peers.length:p.broken||!p.address?'!':'?')
    const detail=[p.address,...p.masks].filter(Boolean).join(' · ')
    if(mode===2)el(b,'small','',detail||'—')
    b.onclick=()=>this.traverse(c,p)
    b.onmouseenter=()=>{this.lines(p);this.describe(p,b)}
    b.onmouseleave=()=>{this.hideTip();this.lines()}
   }
  }
 }
 change(c,mode){
  this.stopPan()
  this.hideTip()
  c.mode=mode
  this.render(c)
  this.draw()
 }
 traverse(source,port){
  const added=[]
  const visited=new Set(),found=new Set([source.n.id])
  const step=(c,p,sign)=>{
   if(visited.has(p))return
   visited.add(p)
   for(const q of p.peers){
    const id=q.node.id
    if(id===source.n.id)continue
    found.add(id)
    const mode=q.routes.length?0:1
    const fresh=!this.cards.has(id)
    const dest=this.add(id,c.x+sign*(WIDTH+95),c.y,mode,true)
    if(dest.mode!==mode&&(!mode||!dest.mode)){
     dest.mode=mode
     this.render(dest)
    }
    if(fresh)added.push(dest)
    for(const next of q.routes)step(dest,next,sign)
   }
  }
  step(source,port,port.right?1:-1)
  this.select(found)
  this.reveal(added)
 }
 lines(highlight){
  const parts=[]
  const routes=layoutRoutes(this.edges,this.cards,this.z,this.notes)
  for(const [i,edge] of routes.entries()){
   const {a,b,start:[x,y],end:[u,v],path:d,marker:[midX,midY,angle]}=edge
   const holes=[]
   for(let j=i+1;j<routes.length;j++){
    if(a.kind===routes[j].a.kind)holes.push(...crossings(edge,routes[j],this.z))
   }
   let mask=''
   if(holes.length){
    const id='sg-cross-'+this.graphId+'-'+i
    const [l,t,r,bottom]=edge.bounds
    const region='x="'+(l-16)+'" y="'+(t-16)+'" width="'+(r-l+32)+'" height="'+(bottom-t+32)+'"'
    parts.push('<mask id="'+id+'" maskUnits="userSpaceOnUse" '+region+'><rect '+region+' fill="white"/>')
    for(const [cx,cy,radius] of holes)parts.push('<circle cx="'+cx+'" cy="'+cy+'" r="'+radius+'" fill="#bfbfbf"/>')
    parts.push('</mask>')
    mask=' mask="url(#'+id+')"'
   }
   const bright=highlight===a||highlight===b
   const color=colors[a.kind]
   parts.push('<g fill="'+color+'" opacity="'+(highlight&&!bright?.13:bright?1:.85)+'"><path'+mask+' d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+(bright?3:1.7)+'"/>')
   for(const [px,py] of [[x,y],[u,v]])parts.push('<circle cx="'+px+'" cy="'+py+'" r="4"/>')
   const flow=a.direction==='both'?(b.direction==='in'?'out':b.direction==='out'?'in':'both'):a.direction
   for(const sign of flow==='both'?[1,-1]:[flow==='out'?1:-1]){
    parts.push('<path transform="translate('+midX+' '+midY+') rotate('+(angle+(sign<0?180:0))+') translate('+(flow==='both'?6:0)+' 0)" d="M5 0L-4 -4V4Z"/>')
   }
   parts.push('</g>')
  }
  this.svg.innerHTML=parts.join('')
  this.renderNotes(routes)
 }
 items(){
  return new Map([...this.cards,...this.notes])
 }
 cycleNote(pair){
  const current=this.notes.get(pair)
  const long=pair.notes.some(n=>commentPreview(n.text)!==n.text)
  if(current&&!long)return
  const [x,y]=pair.anchor
  this.openNote(pair,current?.x??x-WIDTH/2,current?.y??y+18,current?.mode===1||!long?2:1)
  const note=this.notes.get(pair)
  if(!current){
   const bounds=this.stage.getBoundingClientRect()
   const width=note.elem.offsetWidth,height=note.elem.offsetHeight
   note.x=Math.max(-this.x/this.z,Math.min(note.x,(bounds.width-this.x)/this.z-width))
   if(this.y+(note.y+height)*this.z>bounds.height)note.y=y-height-18
  }
  note.elem.style.zIndex=String(++this.layer)
  this.select([pair])
  this.draw()
 }
 openNote(pair,x,y,mode){
  const elem=this.notes.get(pair)?.elem||el(this.world,'article','sg-card sg-comment')
  const note={id:pair,x,y,mode,elem}
  this.notes.set(pair,note)
  elem.card=note
  elem.replaceChildren()
  elem.style.setProperty('--c',colors[pair[0].kind])
  const actions=el(elem,'div','sg-note-actions')
  if(pair.notes.some(n=>commentPreview(n.text)!==n.text)){
   button(actions,mode===1?'down':'minus',mode===1?'Show full comments':'Show preview',()=>this.cycleNote(pair))
  }
  button(actions,'close','Close comments',()=>this.remove([pair]))
  for(const n of pair.notes)el(elem,'div','sg-note-row',mode===1?commentPreview(n.text):n.text)
  elem.ondblclick=e=>{if(!e.target.closest('button'))this.cycleNote(pair)}
 }
 renderNotes(routes){
  const visible=new Set(),occupied=[]
  for(const edge of routes){
   const {pair}=edge
   if(!pair.notes.length)continue
   visible.add(pair)
   const [x,y]=notePosition(edge,this.z,occupied)
   pair.anchor=[x,y]
   occupied.push(pair.anchor)
   if(!pair.badge){
    const badge=pair.badge=el(this.world,'button','sg-note')
    badge.type='button'
    const bubble=el(badge,'span','sg-bubble')
    bubble.innerHTML=icon('comment')
    if(pair.notes.length>1)el(bubble,'small','',pair.notes.length)
    badge.onclick=()=>this.cycleNote(pair)
   }
   const badge=pair.badge,note=this.notes.get(pair)
   badge.hidden=!!note
   if(note){
    const line=document.createElementNS('http://www.w3.org/2000/svg','path')
    const nx=note.x+note.elem.offsetWidth/2,ny=note.y+note.elem.offsetHeight/2
    line.setAttribute('d','M'+x+' '+y+'L'+nx+' '+ny)
    line.setAttribute('stroke',colors[edge.a.kind])
    line.setAttribute('stroke-dasharray','4 4')
    line.setAttribute('opacity','.75')
    this.svg.append(line)
   }else{
    badge.setAttribute('aria-label','Show comments')
    badge.style.left=x+'px'
    badge.style.top=y+'px'
    badge.style.transform='translate(-50%,-50%) scale('+1/this.z+')'
    badge.style.setProperty('--c',colors[edge.a.kind])
   }
  }
  for(const pair of this.edges){
   if(pair.badge&&!visible.has(pair)){
    pair.badge.remove()
    pair.badge=null
   }
   if(this.notes.has(pair)&&!visible.has(pair)){
    this.notes.get(pair).elem.remove()
    this.notes.delete(pair)
   }
  }
 }
 select(ids){
  this.selected=new Set(ids)
  for(const [id,c] of this.items())c.elem.classList.toggle('chosen',this.selected.has(id))
  this.trash.disabled=!this.selected.size
 }
 remove(ids){
  this.stopPan()
  this.hideTip()
  for(const id of ids){
   const collection=this.notes.has(id)?this.notes:this.cards
   collection.get(id)?.elem.remove()
   collection.delete(id)
  }
  this.select([])
  this.draw()
 }
 center(){
  return [(this.stage.clientWidth/2-this.x)/this.z,(this.stage.clientHeight/2-this.y)/this.z]
 }
 stopPan(){
  cancelAnimationFrame(this.frame)
  this.frame=null
 }
 reveal(cards){
  this.stopPan()
  this.draw()
  if(!cards.length)return
  const {x,y,z}=this
  const w=this.stage.clientWidth,h=this.stage.clientHeight
  const boxes=cards.map(c=>[x+c.x*z,y+c.y*z,x+(c.x+WIDTH)*z,y+(c.y+c.elem.offsetHeight)*z])
  // Prefer the final destination when the whole chain cannot fit at this zoom.
  const shift=(axis,size)=>{
   let lo=Math.min(...boxes.map(b=>b[axis])),hi=Math.max(...boxes.map(b=>b[axis+2]))
   if(lo>=0&&hi<=size)return 0
   if(hi-lo>size){
    const last=boxes[boxes.length-1]
    lo=last[axis];hi=last[axis+2]
   }
   const margin=Math.max(0,Math.min(16,(size-hi+lo)/2))
   if(lo<0||hi-lo>size)return margin-lo
   return hi>size?size-margin-hi:0
  }
  this.panBy(shift(0,w),shift(1,h))
 }
 panBy(dx,dy){
  this.stopPan()
  const {x,y}=this
  if(!dx&&!dy)return
  const start=performance.now()
  const move=now=>{
   const t=Math.min(1,Math.max(0,(now-start)/500))
   const progress=t*t*(3-2*t)
   this.x=x+dx*progress
   this.y=y+dy*progress
   this.paintCamera()
   if(t<1)this.frame=requestAnimationFrame(move)
   else this.frame=null
  }
  this.frame=requestAnimationFrame(move)
 }
 fit(cards=[...this.items().values()]){
  this.stopPan()
  this.hideTip()
  if(!cards.length){this.x=this.y=0;this.z=1;this.draw();return}
  const left=Math.min(...cards.map(c=>c.x)),right=Math.max(...cards.map(c=>c.x+WIDTH))
  const top=Math.min(...cards.map(c=>c.y)),bottom=Math.max(...cards.map(c=>c.y+c.elem.offsetHeight))
  const w=this.stage.clientWidth,h=this.stage.clientHeight
  this.z=Math.max(.05,Math.min(1.15,(w-64)/(right-left),(h-132)/(bottom-top)))
  this.x=(w-(right+left)*this.z)/2
  this.y=(h-36-(bottom+top)*this.z)/2
  this.draw()
 }
 zoom(scale,x=this.stage.clientWidth/2,y=this.stage.clientHeight/2){
  this.stopPan()
  this.hideTip()
  const next=Math.min(2.5,Math.max(.05,this.z*scale))
  this.x=x-(x-this.x)*next/this.z
  this.y=y-(y-this.y)*next/this.z
  this.z=next
  this.draw()
 }
 draw(){
  for(const c of this.items().values()){
   c.elem.style.left=c.x+'px'
   c.elem.style.top=c.y+'px'
  }
  this.paintCamera()
  this.counter.textContent=this.cards.size+' / '+this.nodes.size
  this.empty.hidden=!!this.cards.size
  this.lines()
 }
 paintCamera(){
  this.world.style.transform='translate('+this.x+'px,'+this.y+'px) scale('+this.z+')'
  this.stage.style.backgroundPosition=this.x+'px '+this.y+'px'
  this.stage.style.backgroundSize=(24*this.z)+'px '+(24*this.z)+'px'
  this.percent.textContent=Math.round(100*this.z)+'%'
 }
 async save(){
  this.stopPan()
  this.dismiss()
  const rows=(items,index)=>[...items].map(([key,c])=>[
   index.forward.get(key),Math.round(c.x),Math.round(c.y),c.mode
  ])
  const state=[Math.round(this.x),Math.round(this.y),Math.round(this.z*1000),
   rows(this.cards,this.nodeLinks),rows(this.notes,this.noteLinks),this.catalogSettings()]
  const panel=this.savePanel=el(this.header,'div','sg-save-panel')
  panel.setAttribute('role','dialog')
  panel.setAttribute('aria-label','Save desktop')
  this.saveButton.setAttribute('aria-expanded','true')
  const url=el(panel,'input','')
  url.setAttribute('aria-label','Desktop link')
  url.readOnly=true
  url.placeholder='Preparing link…'
  url.onclick=()=>url.select()
  const copy=button(panel,'copy','Copy link',async()=>{
   try{
    await navigator.clipboard.writeText(url.value)
    copy.innerHTML=icon('check')
    copy.title='Copied'
    copy.setAttribute('aria-label','Copied')
   }catch{
    if(!panel.isConnected)return
    url.focus()
    url.select()
    const hint=el(panel,'small','','Press Ctrl+C or ⌘C to copy')
    hint.setAttribute('role','status')
    copy.disabled=true
   }
  })
  copy.disabled=true
  try{
   const hash=await encodeDesktop(state)
   if(this.savePanel!==panel)return
   if(location.hash!==hash)history.replaceState(history.state,'',hash)
   url.value=location.href
   copy.disabled=false
   url.focus()
   url.select()
  }catch{
   url.placeholder='Unable to create desktop link'
  }
 }
 closeSave(){
  this.savePanel?.remove()
  this.savePanel=null
  this.saveButton.setAttribute('aria-expanded','false')
 }
 async restore(initial){
  const request=this.restoreRequest={}
  this.closeSave()
  this.stopPan()
  this.hideTip()
  let state
  if(location.hash.startsWith(linkPrefix)){
   this.saveButton.disabled=true
   try{state=await decodeDesktop(location.hash)}catch{/* Use the initial layout for invalid links. */}
   if(request!==this.restoreRequest)return
  }
  this.saveButton.disabled=false
  for(const c of this.items().values())c.elem.remove()
  this.cards.clear()
  this.notes.clear()
  for(const row of state?state.cards:initial){
   if(!Array.isArray(row))continue
   const [key,x,y,mode]=row
   if(!Number.isFinite(x)||!Number.isFinite(y)||![0,1,2].includes(mode))continue
   this.add(state?this.nodeLinks.reverse.get(key):key,x,y,mode)
  }
  for(const [key,x,y,mode] of state?.notes||[]){
   const pair=this.noteLinks.reverse.get(key)
   if(mode&&pair&&pair.every(p=>this.cards.has(p.node.id)))this.openNote(pair,x,y,mode)
  }
  this.restoreCatalog(state?.settings)
  this.select([])
  if(state){
   this.x=state.x
   this.y=state.y
   this.z=state.z
   this.draw()
  }else this.fit()
 }
 setAreaMode(active){
  this.areaMode=active
  this.areaButton.setAttribute('aria-pressed',String(active))
  this.stage.classList.toggle('sg-selecting',active)
  if(this.tip)this.hideTip()
 }
 events(){
  const stage=this.stage
  stage.tabIndex=0
  this.shortcut=e=>{
   if(e.key!=='/'||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||
      e.target.isContentEditable||e.target.closest('input,textarea,select,.sg-save-panel'))return
   if(!this.root.contains(e.target)&&e.target!==document.body)return
   e.preventDefault()
   this.input.focus()
  }
  this.outside=e=>{
   if(this.savePanel&&!this.savePanel.contains(e.target)&&!this.saveButton.contains(e.target))this.closeSave()
   if(!this.input.parentElement.contains(e.target)&&!this.catalog.hidden)this.dismiss()
  }
  document.addEventListener('keydown',this.shortcut)
  document.addEventListener('pointerdown',this.outside,true)
  this.root.onpointerdown=e=>{
   this.hideTip()
   if(!e.target.closest('.sg-search,.sg-catalog'))this.dismiss()
  }
  stage.onwheel=e=>{
   if(e.target.closest('.sg-search'))return
   e.preventDefault()
   const rect=stage.getBoundingClientRect()
   this.zoom(Math.exp(-e.deltaY*.0015),e.clientX-rect.left,e.clientY-rect.top)
  }
  this.root.onkeydown=e=>{
   if(this.savePanel&&e.key==='Escape'){
    this.closeSave()
    this.saveButton.focus()
    return
   }
   if(e.target.closest('.sg-save-panel'))return
   if(e.key==='Escape'){
    this.dismiss()
    if(this.areaMode){
     this.cancelArea?.()
     this.setAreaMode(false)
     return
    }
   }
   if(e.target.closest('input,select,.sg-catalog'))return
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();this.select(this.items().keys())}
   if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();this.remove(this.selected)}
   if(e.key==='Escape')this.select([])
  }
  stage.onpointerdown=e=>{
   if(e.button!==0||e.target.closest('button,a,.sg-tools,.sg-search'))return
   this.stopPan()
   stage.focus()
   const area=this.areaMode
   const card=area?null:e.target.closest('.sg-card')?.card
   const multi=e.shiftKey||e.metaKey||e.ctrlKey
   const before=[...this.selected]
   if(card){
    const id=card.id
    if(multi&&this.selected.has(id)){this.select(before.filter(i=>i!==id));return}
    if(multi)this.select([...before,id])
    else if(!this.selected.has(id))this.select([id])
    card.elem.style.zIndex=String(++this.layer)
   }else if(!multi)this.select([])
   const {x,y,z}=this,rect=stage.getBoundingClientRect()
   const items=this.items()
   const start=[...this.selected].map(id=>items.get(id)).map(c=>[c,c.x,c.y])
   let dragged=false
   let hits=0
   const origin=area?stage:e.target
   origin.setPointerCapture(e.pointerId)
   stage.onpointermove=m=>{
    const dx=m.clientX-e.clientX,dy=m.clientY-e.clientY
    if(card){
     if(!dragged&&Math.hypot(dx,dy)<3)return
     dragged=true
     for(const [c,a,b] of start){c.x=a+dx/z;c.y=b+dy/z}
    }else if(area||multi){
     const left=Math.min(e.clientX,m.clientX)-rect.left,top=Math.min(e.clientY,m.clientY)-rect.top
     Object.assign(this.box.style,{display:'block',left:left+'px',top:top+'px',width:Math.abs(dx)+'px',height:Math.abs(dy)+'px'})
     const ids=[]
     for(const [id,c] of items){
      if(x+c.x*z<left+Math.abs(dx)&&x+(c.x+WIDTH)*z>left&&y+c.y*z<top+Math.abs(dy)&&y+(c.y+c.elem.offsetHeight)*z>top)ids.push(id)
     }
     hits=ids.length
     this.select(multi?before.concat(ids):ids)
     return
    }else{this.x=x+dx;this.y=y+dy}
    this.draw()
   }
   const finish=cancelled=>{
    if(area){
     this.cancelArea=null
     if(cancelled)this.select(before)
     else if(hits)this.setAreaMode(false)
    }
    this.box.style.display='none'
    stage.onpointermove=stage.onpointerup=stage.onpointercancel=null
    if(origin.hasPointerCapture(e.pointerId))origin.releasePointerCapture(e.pointerId)
    if(card&&!multi&&!cancelled&&!dragged)this.select([card.id])
   }
   if(area)this.cancelArea=()=>finish(true)
   stage.onpointerup=()=>finish(false)
   stage.onpointercancel=()=>finish(true)
  }
  this.layer=1
 }
 destroy(){
  this.restoreRequest=null
  this.closeSave()
  this.stopPan()
  this.hideTip()
  window.removeEventListener('hashchange',this.hashChange)
  document.removeEventListener('keydown',this.shortcut)
  document.removeEventListener('pointerdown',this.outside,true)
  this.root.onpointerdown=null
  this.root.onkeydown=null
  this.root.replaceChildren()
  this.root.classList.remove('sg')
 }
}
window.ServiceGraph=ServiceGraph
})()
