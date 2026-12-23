(() => {
'use strict'
const colors = {web:'#589eff', folder:'#ffb55c', socket:'#ae8bff', sftp:'#40d6b1', database:'#ec86c6', queue:'#f48368', other:'#97a6ba'}
const labels = {web:'HTTP',folder:'Folder',socket:'Socket',sftp:'SFTP',database:'Database',queue:'Queue',other:'Other'}
const modes = ['Collapse','Show connectors','Show details']
const paths = {
 locked:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 unlocked:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 14v3',
 server:'M3 4h18v6H3zM3 14h18v6H3zM6 7h1m-1 10h1',
 layout:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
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
// Region padding includes the title strip above the first card.
const PAD=16,TOP=46
function footprint(c){
 const pad=c.n?.server?PAD:0
 return [c.x-pad,c.y-(pad?TOP:0),c.x+WIDTH+pad,c.y+c.elem.offsetHeight+pad]
}
function regionBounds(x,y,height){
 return {left:x-PAD,top:y-TOP,right:x+WIDTH+PAD,bottom:y+height+PAD}
}
function clearUnion(a,b,obstacles){
 const left=Math.min(a.left,b.left),top=Math.min(a.top,b.top)
 const right=Math.max(a.right,b.right),bottom=Math.max(a.bottom,b.bottom)
 if(obstacles.some(c=>c.left<right&&c.right>left&&c.top<bottom&&c.bottom>top))return null
 return {left,top,right,bottom}
}
function cardBoxes(cards){
 return [...cards.values()].map(c=>({card:c,server:c.n.server,left:c.x,top:c.y,
  right:c.x+WIDTH,bottom:c.y+c.elem.offsetHeight}))
}
function serverRegions(cards){
 const groups=[],boxes=cardBoxes(cards)
 // Consider every card as a blocker before merging, independent of insertion order.
 boxes.sort((a,b)=>a.left-b.left||a.top-b.top||a.card.id.localeCompare(b.card.id))
 for(const box of boxes){
  const {card,server}=box
  if(!server)continue
  const region={server,cards:[card],...regionBounds(box.left,box.top,box.bottom-box.top)}
  const others=boxes.filter(c=>c.server!==server)
  for(let i=groups.length-1;i>=0;i--){
   const g=groups[i]
   if(g.server!==server)continue
   const bounds=clearUnion(region,g,others)
   if(!bounds)continue
   Object.assign(region,bounds)
   region.cards.push(...g.cards)
   groups.splice(i,1)
  }
  region.area=(region.right-region.left)*(region.bottom-region.top)
  groups.push(region)
 }
 return groups.sort((a,b)=>b.area-a.area)
}
// Build layers from regularized ranks. Cycles converge without reversing any ports.
function serverOrder(groups,links){
 for(const group of groups){group.rank=0;group.peers=[]}
 for(const {a,b} of links){a.peers.push(b);b.peers.push(a)}
 for(let pass=0;pass<10;pass++){
  for(const group of groups)group.sum=0
  for(const {a,b} of links){a.sum+=b.rank-1;b.sum+=a.rank+1}
  for(const group of groups)group.rank=group.sum/(group.peers.length+.5)
 }
 return groups.slice().sort((a,b)=>a.rank-b.rank||b.peers.length-a.peers.length)
}
function serverLayers(order,count){
 const layers=[]
 let remaining=order.reduce((sum,c)=>sum+c.h+96,0),index=0
 for(let k=count;k>0;k--){
  const layer=[],target=remaining/k
  let height=0
  while(index<order.length-k+1){
   const item=order[index]
   if(k>1&&layer.length&&height+(item.h+96)/2>target)break
   height+=item.h+96
   item.column=layers.length
   layer.push(item)
   index++
  }
  remaining-=height
  layers.push(layer)
 }
 return layers
}
function placeLayers(layers){
 let x=0
 for(const layer of layers){
  let y=0,w=0
  for(const group of layer){
   group.x=x;group.y=y
   w=Math.max(w,group.w)
   y+=group.h+96
  }
  x+=w+164
 }
}
// Barycenter sweeps use one vote per connection, including parallel links.
function sweep(layers,forward){
 for(const layer of forward?layers:layers.slice().reverse()){
  for(const g of layer){
   let sum=0,count=0
   for(const peer of g.peers){
    if(forward?peer.column<g.column:peer.column>g.column){
     sum+=peer.y+peer.h/2
     count++
    }
   }
   g.center=count?sum/count:g.y+g.h/2
  }
  layer.sort((a,b)=>a.center-b.center)
  placeLayers([layer])
 }
}
function measureMembers(g){
 let height=0
 for(const column of g.columns){
  let y=TOP
  for(const item of column)y+=item.h+48
  height=Math.max(height,y-48+PAD)
 }
 g.w=g.columns.length*(WIDTH+88)-88+2*PAD
 g.h=height
}
function facePeers(group){
 for(const item of group.items){
  let dx=0,dy=0
  for(const peer of item.external){
   const x=peer.x+peer.w/2-group.x-group.w/2,y=peer.y+peer.h/2-group.y-group.h/2
   const distance=Math.max(1,Math.hypot(x,y))
   dx+=x/distance;dy+=y/distance
  }
  item.horizontal=dx+item.balance*.5
  item.vertical=dy
 }
 const order=group.items.slice().sort((a,b)=>a.horizontal-b.horizontal)
 group.columns=memberColumns(order,group.count)
 for(const column of group.columns)column.sort((a,b)=>a.vertical-b.vertical)
}
function memberColumns(items,n){
 return Array.from({length:n},(_,i)=>items.slice(Math.floor(items.length*i/n),Math.floor(items.length*(i+1)/n)))
}

// Sample the forward cubic and return bends cheaply during the search.
// Both phases use the same geometric cost, independent of transport type.
function sketch(link){
 const {a,b}=link,x=a.x+a.w,y=a.y+(link.from??a.h/2),u=b.x,v=b.y+(link.to??b.h/2)
 const mid=(y+v)/2,points=link.points
 points.length=0
 points.push(x,y)
 if(u>x){
  const dx=Math.max(42,(u-x)*.46)
  for(let i=1;i<6;i++){
   const t=i/6,s=1-t,f=t*t*(3-2*t)
   points.push(x+(u-x)*f+3*s*t*(s-t)*dx,y+(v-y)*f)
  }
 }else{
  const upper=a.y<b.y?a:b,lower=upper===a?b:a
  const bottom=upper.y+upper.h
  const lane=bottom<lower.y&&(mid<bottom+8||mid>lower.y-8)?(bottom+lower.y)/2:mid
  points.push(x+52,(y+lane)/2,x,lane,u,lane,u-52,(lane+v)/2)
 }
 points.push(u,v)
 link.left=Math.min(x,u)-(u>x?0:52)
 link.right=Math.max(x,u)+(u>x?0:52)
 link.top=Math.min(y,v)
 link.bottom=Math.max(y,v)
}
function cutsItem(points,item){
 const l=item.x,r=l+item.w,t=item.y,b=t+item.h
 for(let i=2;i<points.length;i+=2){
  const x=points[i-2],y=points[i-1],u=points[i],v=points[i+1]
  if(Math.max(x,u)<=l||Math.min(x,u)>=r||Math.max(y,v)<=t||Math.min(y,v)>=b)continue
  if(x===u||y===v)return true
  const x1=(l-x)/(u-x),x2=(r-x)/(u-x),y1=(t-y)/(v-y),y2=(b-y)/(v-y)
  if(Math.max(Math.min(x1,x2),Math.min(y1,y2))<Math.min(Math.max(x1,x2),Math.max(y1,y2)))return true
 }
 return false
}
function intersections(p,q){
 let hits=0
 for(let i=2;i<p.length;i+=2){
  const x=p[i-2],y=p[i-1],dx=p[i]-x,dy=p[i+1]-y
  for(let j=2;j<q.length;j+=2){
   const a=q[j-2],b=q[j-1],ex=q[j]-a,ey=q[j+1]-b
   const det=dx*ey-dy*ex
   if(!det){
    if(!dy&&!ey&&y===b&&Math.min(Math.max(x,p[i]),Math.max(a,q[j]))>Math.max(Math.min(x,p[i]),Math.min(a,q[j])))hits+=.5
    continue
   }
   const t=((a-x)*ey-(b-y)*ex)/det,s=((a-x)*dy-(b-y)*dx)/det
   if(t>0&&t<=1&&s>0&&s<=1&&(i<p.length-2||t<1)&&(j<q.length-2||s<1))hits++
  }
 }
 return hits
}
// One blocked card costs slightly more than a crossing. Direction matters
// less, and length and footprint break ties only.
const blockedCost=1.2
function layoutScore(items,links,aspect,best,preference=null,imbalance=0){
 let blocked=0,hits=0,backward=0,loops=0,bends=0,length=0,width=0,height=0
 for(const c of items){
  width=Math.max(width,c.x+c.w)
  height=Math.max(height,c.y+c.h)
 }
 for(const link of links){
  sketch(link)
  const {left,right,top,bottom,a,b,points}=link
  for(const c of items){
   if(c===a||c===b||c.x>=right||c.x+c.w<=left||c.y>=bottom||c.y+c.h<=top)continue
   if(cutsItem(points,c)&&++blocked*blockedCost>best[0])return null
  }
  if(a.x+a.w>b.x){
   backward++
   if(a.group&&a.group===b.group)loops++
  }else if(bottom-top>.5)bends++
  length+=right-left+bottom-top
 }
 for(let i=0;i<links.length;i++){
  const p=links[i]
  for(let j=0;j<i;j++){
   const q=links[j]
   if(p.left>q.right||p.right<q.left||p.top>q.bottom||p.bottom<q.top)continue
   hits+=intersections(p.points,q.points)
  }
  if(blocked*blockedCost+hits>best[0])return null
 }
 const penalty=blocked*blockedCost+hits+backward*.7+loops*.2+imbalance
 // During local moves, allow a modest bend to replace a much longer straight run.
 const shape=preference===null?bends:length+120*bends+preference
 const cost=[penalty,backward,shape,length,Math.max(width/aspect,height),width*height]
 for(let i=0;i<cost.length;i++)if(cost[i]!==best[i])return cost[i]<best[i]?cost:null
 return null
}
// Retain only improving exchanges. Each candidate is packed without overlaps.
function improveOrder(layers,accept,deadline){
 let changed=false
 for(let i=0;i<layers.length;i++){
  const col=layers[i]
  for(let j=0;j<col.length;j++){
   for(let m=i;m<Math.min(i+2,layers.length);m++){
    const other=layers[m]
    for(let k=m===i?j+1:0;k<other.length;k++){
     if(performance.now()>=deadline)return changed
     const a=col[j],b=other[k]
     col[j]=b;other[k]=a
     if(accept())changed=true
     else{col[j]=a;other[k]=b}
    }
   }
  }
 }
 return changed
}
function layoutModel(cards,edges){
 const servers=new Map(),members=new Map(),external=[],links=[]
 for(const card of cards.values()){
  const key=card.n.server||card
  if(!servers.has(key))servers.set(key,{items:[]})
  const group=servers.get(key)
  const item={card,group,x:card.x,y:card.y,w:WIDTH,h:card.elem.offsetHeight,external:[],balance:0}
  group.items.push(item)
  members.set(card.id,item)
 }
 const groups=[...servers.values()],items=[...members.values()]
 for(const [source,target] of edges){
  const a=members.get(source.node.id),b=members.get(target.node.id)
  if(!a||!b||a===b)continue
  const offset=(item,port)=>item.card.mode?port.elem.offsetTop+port.elem.offsetHeight/2:item.h/2
  links.push({a,b,from:offset(a,source),to:offset(b,target),points:[]})
  if(a.group===b.group){a.balance--;b.balance++;continue}
  a.external.push(b.group);b.external.push(a.group)
  external.push({a:a.group,b:b.group,points:[]})
 }
 return {groups,items,links,external,members}
}
// Try port alignment in the free space inside each region. Moving a whole
// column keeps its vertical gaps intact and the server connected.
function alignPorts(groups,items,links,aspect,deadline){
 function movableColumn(c,dy){
  const g=c.group,col=g.columns.find(column=>column.includes(c))
  const last=col[col.length-1]
  if(col[0].y+dy<g.y+TOP||last.y+last.h+dy>g.y+g.h-PAD)return null
  return col
 }
 // Seed direct internal runs before checking which upstream cards need
 // to shift. The entire trial is scored again against the previous layout.
 for(const {a,b,from,to} of links){
  if(a.group!==b.group||a.x>=b.x)continue
  const dy=b.y+to-a.y-from
  for(const [c,delta] of [[a,dy],[b,-dy]]){
   const col=movableColumn(c,delta)
   if(!col)continue
   for(const member of col)member.y+=delta
   break
  }
 }
 let score=layoutScore(items,links,aspect,[Infinity])
 function tryMove(members,dx,dy){
  if(!dx&&!dy)return false
  for(const c of members){c.x+=dx;c.y+=dy}
  const next=layoutScore(items,links,aspect,score)
  if(next){score=next;return true}
  for(const c of members){c.x-=dx;c.y-=dy}
  return false
 }
 function moveServer(g,x,y){
  if(groups.some(h=>h!==g&&x<h.x+h.w+32&&x+g.w+32>h.x&&y<h.y+h.h+32&&y+g.h+32>h.y))return
  if(tryMove(g.items,x-g.x,y-g.y)){g.x=x;g.y=y}
 }
 // A connection into a later column can run through the first column.
 // Offer its upstream group space above or below the receiving region.
 for(const link of links){
  if(performance.now()>=deadline)return score
  const {a,b}=link,source=a.group,target=b.group
  if(source===target||b.x<=target.x+PAD)continue
  sketch(link)
  if(!target.items.some(c=>c!==b&&cutsItem(link.points,c)))continue
  const x=target.x
  moveServer(source,x,target.y-source.h-40)
  moveServer(source,x,target.y+target.h+40)
 }
 for(const internal of [true,false]){
  for(const {a,b,from,to} of links){
   if(performance.now()>=deadline)return score
   if((a.group===b.group)!==internal||a.x+WIDTH>=b.x)continue
   for(const [c,dy] of [[a,b.y+to-a.y-from],[b,a.y+from-b.y-to]]){
    if(Math.abs(a.y+from-b.y-to)<.5)break
    const column=movableColumn(c,dy)
    if(column&&tryMove(column,0,dy))break
    if(!internal)moveServer(c.group,c.group.x,c.group.y+dy)
   }
  }
 }
 return score
}
// Refine the winning layout without rebuilding the other layers.
function refineNeighborhood(groups,items,links,aspect,deadline){
 function measure(g){
  g.x=Math.min(...g.items.map(c=>c.x))-PAD
  g.y=Math.min(...g.items.map(c=>c.y))-TOP
  g.w=Math.max(...g.items.map(c=>c.x+c.w))+PAD-g.x
  g.h=Math.max(...g.items.map(c=>c.y+c.h))+PAD-g.y
 }
 function shift(g,x,y){
  for(const c of g.items){c.x+=x-g.x;c.y+=y-g.y}
  g.x=x;g.y=y
 }
 function conflicts(g,x,y){
  return groups.filter(h=>g!==h&&x<h.x+h.w+32&&x+g.w+32>h.x&&y<h.y+h.h+32&&y+g.h+32>h.y)
 }
 for(const c of items){c.x=c.card.x;c.y=c.card.y}
 for(const g of groups)measure(g)
 let best=layoutScore(items,links,aspect,[Infinity],0)
 function accept(){
  const score=layoutScore(items,links,aspect,best,0)
  if(!score)return false
  best=score
  return true
 }
 // Try unfolding a return link and displacing its immediate blockers as a unit.
 for(const {a,b,from,to} of links){
  if(performance.now()>=deadline)return
  const g=a.group
  if(g!==b.group||a.x<b.x||a===b)continue
  for(const [c,x,y] of [[a,b.x-WIDTH-88,b.y+to-from],[b,a.x+WIDTH+88,a.y+from-to]]){
   if(g.items.some(p=>p!==c&&Math.abs(x-p.x)<WIDTH+32&&y<p.y+p.h+32&&y+c.h+32>p.y))continue
   const oldX=c.x,oldY=c.y
   c.x=x;c.y=y
   measure(g)
   const blocked=conflicts(g,g.x,g.y)
   let kept=!blocked.length&&accept()
   if(blocked.length===1){
    const h=blocked[0],ox=h.x,oy=h.y
    for(const top of [g.y-h.h-40,g.y+g.h+40]){
     if(conflicts(h,x-PAD,top).length)continue
     shift(h,x-PAD,top)
     if(accept()){kept=true;break}
     shift(h,ox,oy)
    }
   }
   if(kept)break
   c.x=oldX;c.y=oldY
   measure(g)
  }
 }
 // A peripheral server can leave its layer and move into a gap beside its peer.
 for(const g of groups.slice().sort((a,b)=>a.peers.length-b.peers.length)){
  if(performance.now()>=deadline)return
  if(!g.peers.length)continue
  for(const {a,b,from,to} of links){
   if(a.group===b.group||a.group!==g&&b.group!==g)continue
   const left=a.group===g,peer=left?b.group:a.group
   const x=left?peer.x-g.w-96:peer.x+peer.w+96
   const y=g.y+(left?1:-1)*(b.y+to-a.y-from)
   const ys=new Set([y,g.y,peer.y])
   for(const h of conflicts(g,x,y)){
    ys.add(h.y+h.h+40)
    ys.add(h.y-g.h-40)
   }
   for(const top of ys){
    if(performance.now()>=deadline)return
    if(conflicts(g,x,top).length)continue
    const ox=g.x,oy=g.y
    shift(g,x,top)
    if(!accept())shift(g,ox,oy)
   }
  }
 }
 // Close empty strips left behind by moved servers, preserving internal geometry.
 for(const right of groups.slice().sort((a,b)=>a.x-b.x)){
  if(performance.now()>=deadline)return
  const tail=groups.filter(g=>g.x>=right.x)
  const edge=Math.max(...groups.filter(g=>g.x<right.x).map(g=>g.x+g.w))
  const gap=right.x-edge
  if(!Number.isFinite(gap)||gap<=164)continue
  const initial=tail.map(g=>[g.x,g.y])
  let dx=0,dy=0
  for(const fraction of [1,.75,.5,.25])for(const offset of [0,-80,80]){
   if(performance.now()>=deadline)break
   const delta=(gap-164)*fraction
   tail.forEach((g,i)=>shift(g,initial[i][0]-delta,initial[i][1]+offset))
   if(accept()){dx=delta;dy=offset}
  }
  tail.forEach((g,i)=>shift(g,initial[i][0]-dx,initial[i][1]+dy))
 }
}
function arrangeCards(cards,edges,aspect,finish){
 const deadline=finish-70
 const {groups,items,links,external}=layoutModel(cards,edges)
 // Estimate server extents without assigning individual cards to slots.
 for(const g of groups){
  const n=g.items.length,total=g.items.reduce((s,c)=>s+c.h+48,0)
  g.count=Math.min(n,Math.max(1,Math.round(Math.sqrt(total/(WIDTH+88)))))
  g.w=g.count*(WIDTH+88)-88+2*PAD
  g.h=TOP+PAD+total/g.count-48
 }
 const order=serverOrder(groups,external)
 const ideal=Math.max(1,Math.round(Math.sqrt(groups.length*aspect)))
 // Avoid a single tall stack that hides many links in the same return lane.
 const minimum=external.length?Math.min(4,groups.length,Math.ceil(Math.sqrt(groups.length)+.25)):1
 const start=performance.now(),serverEnd=start+(deadline-start)*.32
 let layers,best=[Infinity]
 for(const n of new Set([Math.min(ideal,groups.length),minimum,ideal+2,ideal-2])){
  if(n<minimum||n>groups.length||layers&&performance.now()>=serverEnd)continue
  const candidate=serverLayers(order,n)
  placeLayers(candidate)
  for(let pass=0;pass<5;pass++){
   if(pass)sweep(candidate,pass%2===1)
   placeLayers(candidate)
   const score=layoutScore(groups,external,aspect,best)
   if(score){
    best=score
    layers=candidate.map(col=>col.slice())
   }
  }
 }
 function acceptServers(){
  placeLayers(layers)
  const score=layoutScore(groups,external,aspect,best)
  if(score)best=score
  return !!score
 }
 if(external.length)improveOrder(layers,acceptServers,serverEnd)
 placeLayers(layers)
 for(const g of groups)facePeers(g)
 function position(){
  for(const g of groups)measureMembers(g)
  placeLayers(layers)
  for(const g of groups)for(const [i,column] of g.columns.entries()){
   let y=g.y+TOP
   for(const item of column){
    item.x=g.x+PAD+i*(WIDTH+88)
    item.y=y
    y+=item.h+48
   }
  }
 }
 best=[Infinity]
 function accept(){
  position()
  const score=layoutScore(items,links,aspect,best)
  if(score)best=score
  return !!score
 }
 accept()
 // Revisit both levels with actual port positions, keeping the best layout.
 for(let pass=0;pass<3&&links.length&&performance.now()<deadline;pass++){
  let changed=false
  const limit=pass?deadline:start+(deadline-start)*.68
  for(const g of groups){
   if(g.items.length<2||performance.now()>=limit)continue
   if(!pass){
    for(const n of new Set([1,2,g.count+1])){
     if(n>g.items.length||n===g.columns.length)continue
     const old=g.columns
     g.columns=memberColumns(old.flat(),n)
     if(accept())changed=true
     else g.columns=old
    }
   }
   if(improveOrder(g.columns,accept,limit))changed=true
  }
  if(groups.length>1&&improveOrder(layers,accept,deadline))changed=true
  if(!changed)break
 }
 // Explore wider alternatives as complete layouts: changing width and
 // shifting connected peers may only be beneficial when done together.
 function refine(){
  position()
  const score=alignPorts(groups,items,links,aspect,deadline)
  const difference=score.findIndex((value,i)=>value!==best[i])
  if(difference<0||score[difference]>=best[difference])return false
  best=score
  remember()
  return true
 }
 function remember(){
  for(const {card,x,y} of items){card.x=x;card.y=y}
 }
 position()
 remember()
 if(!links.length)return
 if(performance.now()<deadline)refine()
 for(const g of groups){
  if(performance.now()>=deadline)break
  if(g.columns.length===g.items.length||!g.items.some(c=>c.balance))continue
  const old=g.columns
  const order=g.items.slice().sort((a,b)=>a.balance-b.balance||a.horizontal-b.horizontal)
  g.columns=memberColumns(order,old.length+1)
  if(!refine())g.columns=old
 }
 refineNeighborhood(groups,items,links,aspect,finish)
 remember()
}
// Find a single link separating two substantial flows. Count parallel links
// independently, and never split a server between the two sides.
function flowSplit(groups,links,deadline){
 const external=links.filter(e=>e.a.group!==e.b.group)
 const adjacent=new Map(groups.map(g=>[g,[]]))
 for(const edge of external){
  adjacent.get(edge.a.group).push(edge)
  adjacent.get(edge.b.group).push(edge)
 }
 function reach(root,skip){
  const seen=new Set([root])
  for(const g of seen)for(const edge of adjacent.get(g)){
   if(edge===skip)continue
   if(edge.a.group===g)seen.add(edge.b.group)
   if(edge.b.group===g)seen.add(edge.a.group)
  }
  return seen
 }
 let best=null,balance=0
 for(const edge of external){
  if(performance.now()>=deadline)break
  const up=reach(edge.a.group,edge)
  if(up.has(edge.b.group)||up.size<2)continue
  const down=reach(edge.b.group,edge)
  if(down.size<2||up.size+down.size!==groups.length)continue
  const size=Math.min(up.size,down.size)
  if(size>balance){best={edge,up:[...up],down:[...down]};balance=size}
 }
 return best
}
function flowBox(items){
 const l=Math.min(...items.map(c=>c.x))-PAD,t=Math.min(...items.map(c=>c.y))-TOP
 const r=Math.max(...items.map(c=>c.x+c.w))+PAD,b=Math.max(...items.map(c=>c.y+c.h))+PAD
 return {l,t,r,b,w:r-l,h:b-t}
}
function moveFlow(items,dx,dy){
 for(const c of items){c.x+=dx;c.y+=dy}
}
// Spread a source, intermediate and sink across three columns. Leave the
// upper lane clear for the direct link and sort feeders by destination port.
function staggerFlow(groups,links){
 const hub=groups.find(g=>g.items.length===3&&g.items.some(c=>c.balance<=-2)&&g.items.some(c=>c.balance>=2))
 if(!hub)return false
 const ordered=hub.items.slice().sort((a,b)=>a.balance-b.balance)
 const [first,middle,last]=ordered
 if(middle.balance!==0)return false
 const feed=links.filter(e=>e.b===middle&&e.a.group!==hub&&groups.includes(e.a.group))
 const peers=[...new Set(feed.sort((a,b)=>a.to-b.to).map(e=>e.a.group))]
 if(peers.length!==groups.length-1)return false
 middle.x=first.x+WIDTH+128
 middle.y=first.y+first.h+48
 last.x=middle.x+WIDTH+148
 last.y=first.y+(first.h-last.h)/2
 let y=middle.y-80
 for(const peer of peers){
  const rows=feed.filter(e=>e.a.group===peer)
  const rank=c=>rows.find(e=>e.a===c)?.to??Infinity
  for(const c of peer.items.slice().sort((a,b)=>rank(a)-rank(b))){
   c.x=first.x-WIDTH-128
   c.y=y
   y+=c.h+48
  }
  y+=TOP+PAD
 }
 return true
}
// Evaluate a small set of complete alternatives with the rendered paths.
// This includes the short detours the cheaper ranking pass cannot see.
function polishLayout(cards,edges,w,h,deadline){
 const {groups,items,links}=layoutModel(cards,edges)
 if(!links.length||performance.now()>=deadline)return
 const positions=()=>items.map(c=>[c.x,c.y])
 const restore=state=>items.forEach((c,i)=>{[c.x,c.y]=state[i]})
 let winner=positions(),best=Infinity
 function evaluate(){
  if(performance.now()>=deadline)return
  const boxes=groups.map(g=>flowBox(g.items))
  for(const [i,a] of boxes.entries())for(let j=0;j<i;j++){
   const b=boxes[j]
   if(a.l<b.r+28&&b.l<a.r+28&&a.t<b.b+28&&b.t<a.b+28)return
  }
  const box=flowBox(items)
  const fitScale=Math.max(.05,Math.min(1.15,w/box.w,h/box.h))
  for(const c of items){c.card.x=c.x;c.card.y=c.y}
  const routes=layoutRoutes(edges,cards,new Map())
  let cost=0,length=0
  for(const [i,e] of routes.entries()){
   if(performance.now()>=deadline)return
   for(let j=0;j<i;j++)cost+=crossings(e,routes[j]).length
   for(const c of items){
    if(c.card.n===e.a.node||c.card.n===e.b.node)continue
    if(cutsBox(e.points,[c.x,c.y,c.x+c.w,c.y+c.h]))cost+=blockedCost
   }
   cost+=routePenalty(e)
   for(let j=1;j<e.points.length;j++){
    const [x,y]=e.points[j-1],[u,v]=e.points[j]
    length+=Math.hypot(u-x,v-y)
   }
   if(cost>best)return
  }
  cost+=.45/fitScale+length/(WIDTH*links.length*6)
  if(cost<best){best=cost;winner=positions()}
 }
 evaluate()
 const original=winner
 const split=flowSplit(groups,links,deadline)
 if(split){
  const {edge,up,down}=split
  const upper=up.flatMap(g=>g.items),lower=down.flatMap(g=>g.items)
  for(const stagger of [true,false]){
   restore(original)
   if(stagger&&!staggerFlow(down,links))continue
   const base=positions()
   // Clear the outgoing side of the bridge by lifting the other destinations.
   for(const lift of [true,false]){
    restore(base)
    if(lift){
     const flank=up.filter(g=>g.items.every(c=>c.x>edge.a.x+WIDTH)).flatMap(g=>g.items)
     if(!flank.length)continue
     moveFlow(flank,0,edge.a.y+edge.from-40-flowBox(flank).b)
    }
    const a=flowBox(upper),b=flowBox(lower)
    const dx=(a.l+a.r-b.l-b.r)/2,dy=a.b+100-b.t
    const seed=positions()
    for(const [x,y] of [[dx,dy],[dx+160,dy],[dx-160,dy],[a.r+120-b.l,a.t-b.t],[a.r+96-b.l,a.t+a.h/2-b.t]]){
     if(performance.now()>=deadline)break
     restore(seed)
     moveFlow(lower,x,y)
     evaluate()
    }
   }
  }
 }else if(staggerFlow(groups,links)){
  evaluate()
 }
 // Let a card with a return link step outside its column, even when the
 // rest of its server stays put. Test real routes before keeping the move.
 for(const {a,b,from,to} of links){
  if(performance.now()>=deadline)break
  restore(winner)
  if(a.group!==b.group||a.x<b.x)continue
  const group=a.group.items
  const sides=flowBox(group)
  for(const [c,x,y] of [[b,sides.r+100,a.y+from-to],[a,sides.l-WIDTH-100,b.y+to-from]]){
   for(const offset of [0,-c.h-40,c.h+40]){
    if(performance.now()>=deadline)break
    restore(winner)
    c.x=x;c.y=y+offset
    if(group.some(p=>c!==p&&Math.abs(c.x-p.x)<WIDTH+32&&c.y<p.y+p.h+32&&p.y<c.y+c.h+32))continue
    evaluate()
   }
  }
 }
 restore(winner)
 for(const c of items){c.card.x=c.x;c.card.y=c.y}
}
// The final flow placement can undo earlier port alignment. Try the smallest
// vertical corrections first, checking the actual routed paths after each move.
function straightenPorts(cards,edges,deadline,selected,notes){
 if(performance.now()>=deadline||cards.size<2)return
 const {groups,members}=layoutModel(cards,edges)
 function measure(){
  const regions=serverRegions(cards)
  const routes=layoutRoutes(edges,cards,notes,regions)
  const boxes=[...members.values()].map(c=>[c.x,c.y,c.x+c.w,c.y+c.h])
  for(const note of notes.values())boxes.push(footprint(note))
  // Compare headers by server even when the regions change drawing order.
  regions.sort((a,b)=>a.server.localeCompare(b.server))
  for(const g of regions)boxes.push([g.left,g.top,g.right,g.top+30])
  return routes.map((r,i)=>{
   const straight=r.start[1]===r.end[1]&&r.bounds[3]-r.bounds[1]<1e-6
   const hits=[]
   for(let j=0;j<i;j++)hits.push(crossings(r,routes[j]).length)
   const blocked=boxes.map(box=>cutsBox(r.points,box))
   return {r,straight,hits,blocked}
  })
 }
 function fits(moving){
  const group=moving[0].group
  for(const a of moving)for(const b of group.items){
   if(moving.includes(b)||Math.abs(a.x-b.x)>=WIDTH+32)continue
   if(a.y<b.y+b.h+32&&b.y<a.y+a.h+32)return false
  }
  const a=flowBox(group.items)
  for(const note of notes.values()){
   const [l,t,r,b]=footprint(note)
   if(moving.some(c=>c.x<r&&c.x+c.w>l&&c.y<b&&c.y+c.h>t))return false
  }
  return groups.every(g=>{
   if(g===group)return true
   const b=flowBox(g.items)
   return a.l>=b.r+28||b.l>=a.r+28||a.t>=b.b+28||b.t>=a.b+28
  })
 }
 let current=measure()
 // Test each guide against the routed graph. A vertical move may include
 // straight-linked neighbors, but must never move an unselected card.
 function shift(batch,axis,delta,port=null){
  if(!delta||performance.now()>=deadline)return false
  const moving=new Set(batch)
  if(axis==='y'&&port===null){
   for(const item of moving)for(const {r,straight} of current){
    if(!straight)continue
    const a=members.get(r.a.node.id),b=members.get(r.b.node.id)
    if(item===a)moving.add(b)
    if(item===b)moving.add(a)
   }
  }
  if(selected&&[...moving].some(c=>!selected.has(c.card.id)))return false
  const move=d=>{for(const c of moving){c[axis]+=d;c.card[axis]=c[axis]}}
  move(delta)
  const touched=new Set([...moving].map(c=>c.group))
  if([...touched].every(g=>fits(g.items.filter(c=>moving.has(c))))){
   const next=measure()
   if((port===null||next[port].straight)&&next.every((path,k)=>{
    const old=current[k]
    return (!old.straight||path.straight)&&
     routePenalty(path.r)<=routePenalty(old.r)+1e-6&&
     path.hits.every((count,j)=>count<=old.hits[j])&&
     path.blocked.every((hit,j)=>!hit||old.blocked[j])
   })){
    current=next
    return true
   }
  }
  move(-delta)
  return false
 }
 const gap=i=>current[i].r.end[1]-current[i].r.start[1]
 const order=current.map((_,i)=>i).sort((i,j)=>Math.abs(gap(i))-Math.abs(gap(j)))
 const portEnd=performance.now()+Math.max(0,deadline-performance.now())*.4
 for(const i of order){
  if(performance.now()>=portEnd)break
  const {r}=current[i],dy=gap(i)
  if(!dy||Math.abs(dy)>48||r.start[0]>=r.end[0])continue
  const a=members.get(r.a.node.id),b=members.get(r.b.node.id)
  if(shift([a],'y',dy,i)||shift([b],'y',-dy,i))continue
  if(a.group===b.group)continue
  if(a.group.items.length>1&&shift(a.group.items,'y',dy,i))continue
  if(b.group.items.length>1)shift(b.group.items,'y',-dy,i)
 }
 // Group nearly coincident left or top edges. A fixed member supplies the
 // guide for partial selections. Otherwise use the median to limit travel.
 function align(batches,axis,servers){
  const horizontal=axis==='y'
  const tolerance=servers?96:68
  const start=horizontal?'t':'l',end=horizontal?'b':'r'
  const along=horizontal?'l':'t',far=horizontal?'r':'b'
  const fixed=batch=>selected&&batch.some(c=>!selected.has(c.card.id))
  const box=batch=>{
   if(servers)return flowBox(batch)
   const [c]=batch
   return {l:c.x,r:c.x+c.w,t:c.y,b:c.y+c.h}
  }
  const sorted=batches.slice().sort((a,b)=>box(a)[start]-box(b)[start])
  while(sorted.length>1&&performance.now()<deadline){
   const group=[sorted.shift()]
   while(sorted.length&&box(sorted[0])[start]-box(group[0])[start]<=tolerance)group.push(sorted.shift())
   if(group.length<2)continue
   const anchor=group.find(fixed)||group[Math.floor((group.length-1)/2)]
   const offset=(batch,center)=>{
    const b=box(batch)
    return center?(b[start]+b[end])/2:b[start]
   }
   const travel=center=>group.reduce((s,c)=>s+Math.abs(offset(c,center)-offset(anchor,center)),0)
   const center=horizontal&&!servers&&travel(true)<travel(false)
   // If the median lane is blocked, use the nearest existing clear guide.
   const targets=group.some(fixed)?[offset(anchor,center)]:[...new Set(group.map(c=>offset(c,center)))]
   const cost=target=>group.reduce((sum,batch)=>{
    const delta=target-offset(batch,center)
    if(!delta)return sum
    const dx=horizontal?0:delta,dy=horizontal?delta:0
    const a=box(batch),gap=servers?28:32
    const blocked=batches.some(other=>{
     if(other===batch)return false
     const b=box(other)
     return a.l+dx<b.r+gap&&a.r+dx>b.l-gap&&a.t+dy<b.b+gap&&a.b+dy>b.t-gap
    })
    return sum+Math.abs(delta)+(blocked?1000:0)
   },0)
   const target=targets.map(v=>[v,cost(v)]).sort((a,b)=>a[1]-b[1])[0][0]
   for(const batch of group){
    if(fixed(batch))continue
    const delta=target-offset(batch,center)
    if(Math.abs(delta)<=tolerance)shift(batch,axis,delta)
   }
   const line=group.filter(c=>offset(c,center)===target).sort((a,b)=>box(a)[along]-box(b)[along])
   if(line.length<3)continue
   const gaps=line.slice(1).map((c,i)=>box(c)[along]-box(line[i])[far])
   if(Math.min(...gaps)<0)continue
   const spacing=Math.max(servers?32:48,Math.min(servers?96:120,
    gaps.slice().sort((a,b)=>a-b)[Math.floor((gaps.length-1)/2)]))
   for(let i=1;i<line.length;i++){
    const batch=line[i]
    if(fixed(batch))continue
    const delta=box(line[i-1])[far]+spacing-box(batch)[along]
    if(Math.abs(delta)<=tolerance)shift(batch,horizontal?'x':'y',delta)
   }
  }
 }
 for(const g of groups){
  if(g.items.length<2)continue
  const singles=g.items.map(c=>[c])
  align(singles,'x',false)
  align(singles,'y',false)
 }
 const regions=serverRegions(cards).map(g=>g.cards.map(c=>members.get(c.id)))
 align(regions,'x',true)
 align(regions,'y',true)
}
// Refine positions in world coordinates. Fixed cards still participate in
// routing, server membership and scoring, but never enter a move.
function refineSelection(cards,edges,notes,selected,deadline,search){
 const round=search.round++
 const phase=round%3
 const {groups,items,links,members}=layoutModel(cards,edges)
 const movable=items.filter(c=>!selected||selected.has(c.card.id))
 const fixedNotes=[...notes.values()].map(footprint)
 const origin=new Map(movable.map(c=>[c,[c.x,c.y]]))
 const sync=()=>{for(const c of movable){c.card.x=c.x;c.card.y=c.y}}
 function score(initial=false){
  const key=items.map(c=>c.x+','+c.y).join('|')
  if(!initial&&search.seen.has(key))return Infinity
  if(!search.seen.has(key)&&search.seen.size>=1024)search.seen.delete(search.seen.values().next().value)
  search.seen.add(key)
  sync()
  const regions=serverRegions(cards)
  const owner=new Map()
  for(const region of regions)for(const card of region.cards)owner.set(card,region)
  if(search.together.some(([a,b])=>owner.get(a)!==owner.get(b)))return Infinity
  // A finite cost lets the search resolve several overlaps one at a time.
  let overlap=0
  for(const [i,g] of regions.entries())for(let j=0;j<i;j++){
   const p=regions[j]
   const w=Math.min(g.right,p.right)-Math.max(g.left,p.left)
   const h=Math.min(g.bottom,p.bottom)-Math.max(g.top,p.top)
   if(w>0&&h>0)overlap+=1000+w*h/1000
   else if(w>-28&&h>-28)overlap+=.8*(1+Math.min(w,h)/28)
  }
  const routes=layoutRoutes(edges,cards,notes,regions)
  let hits=0,blocked=0,turns=0,length=0,bends=0,travel=0
  for(const [i,r] of routes.entries()){
   for(let j=0;j<i;j++)hits+=crossings(r,routes[j]).length
   for(const c of items){
    if(c.card.n===r.a.node||c.card.n===r.b.node)continue
    if(cutsBox(r.points,[c.x,c.y,c.x+c.w,c.y+c.h]))blocked++
   }
   for(const box of fixedNotes)if(cutsBox(r.points,box))blocked++
   turns+=routePenalty(r)
   if(r.start[1]!==r.end[1])bends++
   for(let j=1;j<r.points.length;j++){
    const [x,y]=r.points[j-1],[u,v]=r.points[j]
    length+=Math.hypot(u-x,v-y)
   }
  }
  for(const [c,[x,y]] of origin)travel+=Math.hypot(c.x-x,c.y-y)
  const size=regions.reduce((s,g)=>s+g.right-g.left+g.bottom-g.top,0)
  const bounds=flowBox(items),extent=bounds.w+bounds.h
  return overlap+hits+blocked*blockedCost+turns+regions.length*.85+
   (length+100*bends+size*.12+travel*.08+extent*.24)/2400
 }
 // Resolve stacked cards before the timed search, even for disconnected nodes.
 if(selected&&!round){
  const rect=c=>[c.x,c.y,c.x+c.w,c.y+c.h]
  const occupied=fixedNotes.concat(items.filter(c=>!origin.has(c)).map(rect))
  for(const c of movable){
   const [l,t,r,b]=rect(c)
   const free=(dx,dy)=>!occupied.some(([x,y,u,v])=>l+dx<u&&r+dx>x&&t+dy<v&&b+dy>y)
   if(!free(0,0)){
    const slots=occupied.flatMap(([x,y,u,v])=>[[x-r-32,0],[u-l+32,0],[0,y-b-32],[0,v-t+32]])
    slots.sort(([x,y],[u,v])=>Math.abs(x)+Math.abs(y)-Math.abs(u)-Math.abs(v))
    const [dx,dy]=slots.find(([x,y])=>free(x,y))
    c.x+=dx;c.y+=dy
    c.card.x=c.x;c.card.y=c.y
   }
   occupied.push(rect(c))
  }
 }
 let best=score(true)
 // Sample different spacings and column counts without a short repeating cycle.
 const gap=round?72+Math.round(160*((round*.61803398875)%1)):112
 function fits(batch,rest){
  return batch.every(c=>!rest.some(p=>{
   const same=c.group===p.group
   return Math.abs(c.x-p.x)<WIDTH+(same?32:64)&&c.y<p.y+p.h+(same?32:90)&&p.y<c.y+c.h+(same?32:90)
  })&&!fixedNotes.some(([l,t,r,b])=>c.x-PAD<r&&c.x+WIDTH+PAD>l&&c.y-TOP<b&&c.y+c.h+PAD>t))
 }
 // Compare complete server swaps and repack connected parts as a unit.
 // Evaluate a simultaneous move before accepting any of its individual steps.
 const batches=groups.map(g=>g.items.filter(c=>origin.has(c))).filter(b=>b.length)
 function trial(parts){
  const moved=new Set(parts.flatMap(([batch])=>batch))
  const old=[...moved].map(c=>[c,c.x,c.y])
  for(const [batch,dx,dy] of parts)moveFlow(batch,dx,dy)
  const valid=parts.every(([batch])=>{
   const set=new Set(batch)
   return fits(batch,items.filter(c=>!set.has(c)))
  })
  const cost=valid?score():Infinity
  if(cost<best)best=cost
  else for(const [c,x,y] of old){c.x=x;c.y=y}
  sync()
 }
 // Use actual connected regions, including the title strip, when freeing
 // space. A separate island on the same host should stay where it is.
 const regions=serverRegions(cards)
 for(const g of regions){
  const batch=g.cards.map(c=>members.get(c.id)).filter(c=>origin.has(c))
  if(!batch.length)continue
  for(const p of regions){
   if(performance.now()>=deadline)return
   if(g===p||g.left>=p.right+28||p.left>=g.right+28||g.top>=p.bottom+28||p.top>=g.bottom+28)continue
   const offsets=[[p.left-g.right-32,0],[p.right-g.left+32,0],[0,p.top-g.bottom-32],[0,p.bottom-g.top+32]]
   offsets.sort(([x,y],[u,v])=>Math.abs(x+y)-Math.abs(u+v))
   const x=batch[0].x,y=batch[0].y
   for(const [dx,dy] of offsets){
    if(performance.now()>=deadline)return
    trial([[batch,dx,dy]])
    if(batch[0].x!==x||batch[0].y!==y)break
   }
  }
 }
 // Shift the lower rows together so the lower endpoint can move past
 // the upper card without colliding with its own downstream neighbors.
 for(const {a,b,from,to} of links){
  if(performance.now()>=deadline)return
  if(a.group!==b.group||a.x+WIDTH<b.x||a.y===b.y)continue
  const lower=a.y>b.y?a:b
  if(!origin.has(lower))continue
  const upper=lower===b?a:b,sign=lower===b?1:-1
  const dx=sign*(a.x+WIDTH+gap-b.x),dy=sign*(a.y+from-b.y-to)
  const adjacent=lower.group.items.filter(c=>origin.has(c)&&c!==upper)
  const rows=adjacent.filter(c=>c.y>=lower.y-32)
  const flank=adjacent.filter(c=>sign*(c.x-lower.x)>=-32)
  const x=lower.x
  for(const batch of [rows,flank]){
   if(batch.length<2)continue
   for(const offset of [dy,0,Math.round(dy/2)]){
    if(performance.now()>=deadline)return
    trial([[batch,dx,offset]])
    if(lower.x!==x)break
   }
   if(lower.x!==x)break
  }
 }
 if(phase&&batches.length>1){
  const end=performance.now()+Math.max(0,deadline-performance.now())*.45
  const shift=round%batches.length
  batches.push(...batches.splice(0,shift))
  if(phase===2){
   // Try a different number of columns and ordering, retaining internal offsets.
   const center=flowBox(movable)
   const columns=1+Math.floor((round*.41421356237%1)*batches.length)
   const order=batches.map(batch=>({batch,box:flowBox(batch)}))
   const axis=round%2?'l':'t'
   order.sort((a,b)=>a.box[axis]-b.box[axis])
   if(round%4<2)order.reverse()
   const parts=[]
   let y=0,width=0
   for(let i=0;i<order.length;i+=columns){
    let x=0,height=0
    for(const {batch,box} of order.slice(i,i+columns)){
     parts.push([batch,x-box.l,y-box.t])
     height=Math.max(height,box.h)
     x+=box.w+gap
    }
    width=Math.max(width,x-gap)
    y+=height+64
   }
   for(const part of parts){
    part[1]+=Math.round((center.l+center.r-width)/2)
    part[2]+=Math.round((center.t+center.b-y+64)/2)
   }
   trial(parts)
   const split=flowSplit(groups,links,end)
   if(split){
    const upper=split.up.flatMap(g=>g.items).filter(c=>origin.has(c))
    const lower=split.down.flatMap(g=>g.items).filter(c=>origin.has(c))
    if(upper.length&&lower.length){
     const a=flowBox(upper),b=flowBox(lower)
     const dx=round%2?a.r+gap-b.l:(a.l+a.r-b.l-b.r)/2
     const dy=round%2?(a.t+a.b-b.t-b.b)/2:a.b+gap-b.t
     trial([[upper,-Math.round(dx/2),-Math.round(dy/2)],[lower,Math.round(dx/2),Math.round(dy/2)]])
    }
   }
  }
  pairs:for(let i=0;i<batches.length;i++)for(let j=i+1;j<batches.length;j++){
   if(performance.now()>=end)break pairs
   const a=flowBox(batches[i]),b=flowBox(batches[j])
   trial([[batches[i],b.l-a.l,b.t-a.t],[batches[j],a.l-b.l,a.t-b.t]])
  }
 }
 // Unfold both endpoints together when neither card can move on its own
 // without obstructing another input or separating the server region.
 for(const {a,b,from,to} of links){
  if(performance.now()>=deadline)return
  if(a.group!==b.group||a.x+WIDTH<b.x||!origin.has(a)||!origin.has(b))continue
  const rest=items.filter(c=>c!==a&&c!==b)
  const ax=a.x,bx=b.x,by=b.y
  let winner=[a.x,a.y,b.x,b.y]
  const columns=new Set([ax,bx-WIDTH-72])
  for(const p of rest){
   const x=p.x+WIDTH+64
   if(Math.abs(x-ax)<128)columns.add(x)
  }
  for(const x of columns)for(const [dy,offset] of [[0,to-from],[0,-48],[0,-a.h-48],[-48,0],[-48,-32]]){
   if(performance.now()>=deadline)break
   a.x=x;b.y=by+dy;a.y=b.y+offset;b.x=x+WIDTH+72
   if(!fits([a,b],rest))continue
   const cost=score()
   if(cost<best){best=cost;winner=[a.x,a.y,b.x,b.y]}
  }
  ;[a.x,a.y,b.x,b.y]=winner
  sync()
 }
 function improve(batch){
  const moving=new Set(batch),rest=items.filter(c=>!moving.has(c))
  const base=batch.map(c=>[c.x,c.y])
  const set=(dx,dy)=>batch.forEach((c,i)=>{c.x=base[i][0]+dx;c.y=base[i][1]+dy})
  const candidates=[[0,0]]
  for(const {a,b,from,to} of links){
   if(moving.has(a)===moving.has(b))continue
   const sign=moving.has(a)?-1:1
   const dx=sign*(a.x+WIDTH+gap-b.x),dy=sign*(a.y+from-b.y-to)
   candidates.push([dx,dy],[0,dy],[dx,0])
   // Open space for steep curves and shorten long vertical feeder runs.
   if(Math.abs(dy)>120){
    candidates.push([dx+sign*120,dy],[dx+sign*120,0],[0,Math.round(dy/2)])
    for(const d of [-1,1])candidates.push([dx,dy+d*160],[0,dy+d*160])
   }
   const peer=sign===1?a:b,card=sign===1?b:a
   for(const y of [peer.y-card.h-116,peer.y+peer.h+116]){
    candidates.push([dx,y-card.y],[dx+sign*WIDTH,y-card.y])
   }
  }
  for(const c of batch)for(const p of c.group.items){
   if(moving.has(p))continue
   candidates.push([p.x-c.x,p.y-c.y-c.h-48],[p.x-c.x,p.y+p.h+48-c.y])
   for(const side of [-1,1])candidates.push([p.x+side*(WIDTH+gap)-c.x,p.y-c.y])
  }
  // At a desirable column, also try the nearest gap on either side of
  // a blocking card. This can unfold a return above a crowded input stack.
  if(batch.length===1){
   const [c]=batch
   for(const p of rest){
    if(Math.abs(c.x-p.x)<WIDTH&&c.y<p.y+p.h&&p.y<c.y+c.h)
     candidates.push([p.x-c.x-WIDTH-96,0],[p.x-c.x+WIDTH+96,0])
   }
   for(const [l,t,r,b] of fixedNotes)candidates.push([0,t-c.y-c.h-32],[0,b-c.y+64],[l-c.x-WIDTH-32,0],[r-c.x+32,0])
   // Step out of the way of an unrelated connection passing behind this card.
   for(const link of links){
    if(link.a===c||link.b===c)continue
    sketch(link)
    if(cutsItem(link.points,c))candidates.push([0,link.top-c.h-24-c.y],[0,link.bottom+24-c.y])
   }
   for(const dx of new Set(candidates.map(p=>p[0]))){
    for(const p of rest){
     const same=c.group===p.group
     if(Math.abs(c.x+dx-p.x)>=WIDTH+(same?32:64))continue
     const gap=same?48:104
     candidates.push([dx,p.y-c.h-gap-c.y],[dx,p.y+p.h+gap-c.y])
    }
   }
  }
  let winner=[0,0]
  const shortlist=[]
  const seen=new Set()
  for(const [dx,dy] of candidates){
   const key=dx+','+dy
   if(seen.has(key))continue
   seen.add(key)
   if(performance.now()>=deadline)break
   if(!dx&&!dy)continue
   set(dx,dy)
   if(!fits(batch,rest))continue
   const rank=layoutScore(items,links,1,[Infinity],Math.hypot(dx,dy)*.08)
   shortlist.push({dx,dy,rank:rank[0]*2400+rank[2]})
  }
  shortlist.sort((a,b)=>a.rank-b.rank)
  for(const {dx,dy} of shortlist.slice(0,selected?8:4)){
   if(performance.now()>=deadline)break
   set(dx,dy)
   const cost=score()
   if(cost<best){best=cost;winner=[dx,dy]}
  }
  set(...winner)
  sync()
  return winner.some(Boolean)
 }
 // Start with the least constrained endpoint of each return.
 const priority=c=>links.reduce((n,{a,b})=>n+((c===a||c===b)?(a.x+WIDTH>=b.x?1000:-1):0),0)
 movable.sort((a,b)=>priority(b)-priority(a))
 if(round)movable.push(...movable.splice(0,(round*Math.ceil(movable.length/5))%movable.length))
 const singles=movable.map(c=>[c]),multi=batches.filter(b=>b.length>1)
 const sequence=phase===1?multi.concat(singles):singles.concat(multi)
 for(let pass=0;pass<2;pass++){
  let changed=false
  for(const batch of sequence){
   if(performance.now()>=deadline)return

   if(improve(batch))changed=true
  }
  if(!changed)break
 }
}
function arrangeNotes(notes,routes,regions,cards){
 const blocked=regions.map(g=>[g.left,g.top,g.right,g.bottom])
 for(const card of cards.values())if(!card.n.server)blocked.push(footprint(card))
 for(const {pair,marker:[x,y]} of routes){
  const note=notes.get(pair)
  if(!note)continue
  const height=note.elem.offsetHeight
  const left=x-WIDTH/2,top=y+20
  let best=Infinity
  // Slide along the nearest free edge, including the outer perimeter.
  const xs=[left],ys=[top,y-20-height]
  for(const [l,t,r,b] of blocked){xs.push(l-WIDTH-16,r+16);ys.push(t-height-16,b+16)}
  for(const a of xs){
   const obstacles=blocked.filter(([l,,r])=>a<r+12&&a+WIDTH>l-12)
   for(const b of ys){
    let cost=(left-a)**2+(y-b-height/2)**2
    if(cost>=best||obstacles.some(([,t,,bottom])=>b<bottom+12&&b+height>t-12))continue
    // Leave direct runs clear rather than forcing a detour around a note.
    const box=[a-8,b-8,a+WIDTH+8,b+height+8]
    for(const route of routes){
     const [l,t,r,bottom]=route.bounds
     if(r<box[0]||bottom<box[1]||l>box[2]||t>box[3])continue
     if(cutsBox(route.points,box))cost+=WIDTH**2
     if(cost>=best)break
    }
    if(cost<best){best=cost;note.x=a;note.y=b}
   }
  }
  blocked.push(footprint(note))
 }
}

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
function crossings(lower,upper){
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
   if([lower.start,lower.end,upper.start,upper.end].some(([sx,sy])=>Math.hypot(px-sx,py-sy)<4))continue
   const sine=Math.abs(det)/(Math.hypot(dx,dy)*Math.hypot(ex,ey))
   hits.push([px,py,Math.min(4,1.8/sine)])
  }
 }
 return hits
}
let graphSequence=0

// Test sampled curves against rectangles, including long straight runs.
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
// Prefer a continuous curve to a four-corner detour, but keep a blocked
// path or an additional crossing more expensive than either alternative.
function routePenalty(edge){
 const dx=edge.end[0]-edge.start[0],dy=Math.abs(edge.end[1]-edge.start[1])
 // Longer returns with several direction changes are harder to trace.
 const turns=edge.angular?4:edge.detour||dx<=0?2:0
 const backtrack=dx<=0 ? .85+Math.min(1.2,(dy-dx)*turns/1200) : dy>2*dx ? .12 : 0
 return backtrack+(edge.angular ? .6 : edge.detour ? .16 : 0)+(edge.throughRegion ? .3 : 0)
}
function avoidBlocks(edge,boxes,lanes,routes,soft=false){
 const spacing=laneSpacing
 const [left,top,right,bottom]=edge.bounds
 if(!boxes.some(box=>box[0]<right&&box[2]>left&&box[1]<bottom&&box[3]>top&&cutsBox(edge.points,box)))return
 const {start:[x,y],end:[u,v],mid}=edge
 // Cap the added travel, even if there is a free lane beyond the whole graph.
 const extra=Math.min(640,180+Math.abs(x-u)*.6)
 const minY=Math.min(y,v)-extra/2,maxY=Math.max(y,v)+extra/2
 const minX=Math.min(x,u)-64,maxX=Math.max(x,u)+64
 const obstacles=boxes.filter(([l,t,r,b])=>l<maxX&&r>minX&&t<maxY&&b>minY)
 const heights=new Set([mid])
 for(const [,t,,b] of obstacles){
  for(const d of [18,18+spacing]){
   if(t-d>=minY)heights.add(t-d)
   if(b+d<=maxY)heights.add(b+d)
  }
 }
 const ordered=[...heights].sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid))
 const offsets=[40,56,24,12,6]
 const choices=[]
 for(const lane of ordered){
  if(choices.length===4)break
  if(choices.some(c=>Math.abs(c.lane-lane)<spacing))continue
  let best=null,score=Infinity
  // Check the two exit stems before sampling rounded corners.
  const exits=(px,py,sign)=>offsets.map(d=>px+sign*d).filter(turn=>
   !obstacles.some(([l,t,r,b])=>
    (py>t&&py<b&&Math.min(px,turn)<r&&Math.max(px,turn)>l)||
    (turn>l&&turn<r&&Math.min(py,lane)<b&&Math.max(py,lane)>t)))
  const starts=exits(x,y,1),ends=exits(u,v,-1)
  for(const a of starts)for(const b of ends){
   const lo=Math.min(a,b),hi=Math.max(a,b)
   if(hi-lo<12||obstacles.some(([l,t,r,h])=>lane>t&&lane<h&&l<hi&&r>lo))continue
   // Reserve at most two parallel runs in a corridor, regardless of protocol.
   const nearby=lanes.filter(run=>run.edge!==edge&&run.lo<hi&&run.hi>lo&&
    Math.abs(run.lane-lane)<spacing*2.5)
   if(nearby.length>=2||nearby.some(run=>Math.abs(run.lane-lane)<spacing-.001))continue
   const stem=nearby.length?56:40
   const cost=Math.abs(lane-mid)+.2*(Math.abs(a-x-stem)+Math.abs(u-b-stem))
   if(cost>=score)continue
   const dir=Math.sign(b-a)
   const bend=(p,q,s)=>Math.min(18,Math.abs(p-q)/2,(hi-lo)/3,s)
   const f=bend(y,lane,a-x),g=bend(v,lane,u-b)
   const sy=Math.sign(lane-y),sv=Math.sign(v-lane)
   const candidate={start:edge.start,end:edge.end,detour:true,angular:true}
   traceCurve(candidate,[[a-f,y],[a,y,a,y,a,y+sy*f],[a,lane-sy*f],
    [a,lane,a,lane,a+dir*f,lane],[b-dir*g,lane],[b,lane,b,lane,b,lane+sv*g],
    [b,v-sv*g],[b,v,b,v,b+g,v],[u,v]])
   if(obstacles.some(box=>cutsBox(candidate.points,box)))continue
   candidate.marker=[(a+b+dir*(f-g))/2,lane,dir>0?0:180]
   best={candidate,lo,hi,lane,cost}
   score=cost
  }
  if(best)choices.push(best)
 }
 if(!choices.length)return
 // Ease into the same reserved lane with horizontal tangents. Retain the
 // angular fallback if the wider curve clips a block or adds a crossing.
 for(const {lo,hi,lane,cost} of choices.slice()){
  const dir=u>x?1:-1
  const a=dir>0?lo:hi,b=dir>0?hi:lo
  if(dir>0&&(a<=x||b>=u))continue
  const start=dir>0?(x+a)/2:a+56,end=dir>0?(u+b)/2:b-56
  const curve={start:edge.start,end:edge.end,detour:true,marker:[(a+b)/2,lane,dir>0?0:180]}
  traceCurve(curve,[[start,y,start,lane,a,lane],[b,lane],[end,lane,end,v,u,v]])
  if(!boxes.some(box=>cutsBox(curve.points,box)))choices.push({candidate:curve,lo,hi,lane,cost:cost-160})
 }
 // Compare against the current routes, including detours already accepted.
 // A crowded graph can be clearer with part of the original path hidden.
 function countHits(path,limit){
  let hits=0
  for(const other of routes){
   if(other===edge)continue
   // Connections between the same collapsed ports share both exit stems.
   if(other.start[0]===x&&other.start[1]===y&&other.end[0]===u&&other.end[1]===v)continue
   hits+=crossings(path,other).length
   if(hits>limit)break
  }
  return hits
 }
 let limit=countHits(edge,Infinity),best
 for(const choice of choices.sort((a,b)=>a.cost-b.cost)){
  if(soft){
   const travel=Math.abs(choice.lane-y)+Math.abs(choice.lane-v)-Math.abs(y-v)
   if(travel>Math.min(320,80+Math.abs(x-u)*.4))continue
  }
  const hits=countHits(choice.candidate,limit)
  if(hits>limit)continue
  best=choice
  if(!hits)break
  limit=hits-1
 }
 if(!best)return
 Object.assign(edge,best.candidate)
 const run=lanes.find(r=>r.edge===edge)
 const {lo,hi,lane}=best
 if(run)Object.assign(run,{lo,hi,lane})
 else lanes.push({edge,lo,hi,lane})
 return true
}

// All routing distances are in desktop units, independent of the camera.
const laneSpacing=10
function layoutRoutes(edges,cards,notes,regions=serverRegions(cards)){
 const boxes=[...notes.values()].map(c=>[c.x-7,c.y-7,c.x+WIDTH+7,c.y+c.elem.offsetHeight+7])
 for(const c of cards.values())boxes.push([c.x,c.y,c.x+WIDTH,c.y+c.elem.offsetHeight])
 for(const g of regions)boxes.push([g.left,g.top,g.right,g.top+30])
 const routes=[],runs=[]
 const gap=laneSpacing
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
  if(u<x||(u>x&&Math.abs(y-v)<1)){
   runs.push({edge,lo:Math.min(x,u),hi:Math.max(x,u),original:edge.mid,lane:edge.mid})
  }
 }
 // Keep the first run in place. Reserve the original heights of unrelated runs.
 const overlaps=(a,b)=>a.lo<b.hi&&b.lo<a.hi
 for(const [i,run] of runs.entries()){
  const shared=runs.slice(0,i).some(other=>overlaps(run,other)&&Math.abs(run.original-other.original)<1)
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
 }
 // Prefer a clear margin around unrelated regions. If the corridor is too
 // crowded, keep cards, headers and notes as the remaining obstacles.
 const padded=regions.map(g=>[g.left-12,g.top-12,g.right+12,g.bottom+12])
 for(const edge of routes){
  const foreign=padded.filter((box,i)=>regions[i].server!==edge.a.node.server&&regions[i].server!==edge.b.node.server)
  const touches=([l,t,r,b])=>l<edge.bounds[2]&&r>edge.bounds[0]&&t<edge.bounds[3]&&b>edge.bounds[1]&&cutsBox(edge.points,[l,t,r,b])
  if(!foreign.some(touches)&&!boxes.some(touches))continue
  if(foreign.length&&avoidBlocks(edge,boxes.concat(foreign),runs,routes,true))continue
  avoidBlocks(edge,boxes,runs,routes)
  edge.throughRegion=foreign.some(touches)
 }
 return routes
}
function commentPreview(text){
 const words=text.match(/\S+/g)||[]
 const end=words.findIndex(word=>/[.!?…][”"')\]]*$/.test(word))
 const length=Math.min(5,end<0?words.length:end+1)
 return length<words.length?words.slice(0,length).join(' ')+'…':text
}
// Keep each badge at a stable fraction of the routed path.
function notePosition(edge,occupied){
 const {pair,points,start,end,marker:[mx,my]}=edge
 const key=[...start,...end].join(',')
 const lengths=[0]
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i]
  lengths.push(lengths[i-1]+Math.hypot(x-u,y-v))
 }
 const total=lengths[lengths.length-1]
 if(!total)return start
 if(pair.anchorKey!==key){
  let best=Infinity
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i]
   const length=lengths[i]-lengths[i-1]
   const samples=Math.min(64,Math.max(1,Math.ceil(length/6)))
   for(let j=0;j<samples;j++){
    const px=x+(u-x)*j/samples,py=y+(v-y)*j/samples
    const arrow=Math.hypot(px-mx,py-my)
    const margin=Math.min(Math.hypot(px-start[0],py-start[1]),Math.hypot(px-end[0],py-end[1]))
    const collision=occupied.some(([a,b])=>Math.hypot(px-a,py-b)<24)
    const cost=Math.abs(arrow-22)+Math.max(0,18-arrow)*3+Math.max(0,13-margin)*6+(collision?100:0)
    if(cost>=best)continue
    best=cost
    pair.anchorFraction=(lengths[i-1]+length*j/samples)/total
   }
  }
  pair.anchorKey=key
 }
 const d=pair.anchorFraction*total
 for(let i=1;i<points.length;i++){
  if(lengths[i]<d||lengths[i]===lengths[i-1])continue
  const t=(d-lengths[i-1])/(lengths[i]-lengths[i-1])
  const [x,y]=points[i-1],[u,v]=points[i]
  return [x+(u-x)*t,y+(v-y)*t]
 }
 return end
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
 const payload=JSON.parse(json+decoder.decode())
 if(!Array.isArray(payload)||![3,4,6].includes(payload.length))throw Error('Invalid desktop state')
 // Earlier sg2 links included the camera before the three desktop fields.
 const [cards,notes,settings,locked=false]=payload.length===6?payload.slice(3):payload
 if(typeof locked!=='boolean')throw Error('Invalid desktop lock')
 const valid=rows=>Array.isArray(rows)&&rows.every(row=>Array.isArray(row)&&row.length===4&&
  Number.isSafeInteger(row[0])&&Number.isSafeInteger(row[1])&&
  typeof row[2]==='number'&&Number.isSafeInteger(row[2]*2)&&[0,1,2].includes(row[3]))
 if(!valid(cards)||!valid(notes)){
  throw Error('Invalid desktop state')
 }
 return {cards,notes,settings,locked}
}

async function backgroundLayout(input,signal){
 if(layoutScript&&typeof Worker!=='undefined'){
  try{
   return await new Promise((resolve,reject)=>{
    const worker=new Worker(layoutScript)
    const stop=()=>{
     worker.terminate()
     signal.removeEventListener('abort',abort)
    }
    const abort=()=>{stop();resolve(null)}
    signal.addEventListener('abort',abort,{once:true})
    worker.onmessage=e=>{stop();resolve(e.data)}
    worker.onerror=e=>{stop();reject(e.error)}
    try{worker.postMessage(input)}catch(error){stop();reject(error)}
   })
  }catch{
   // Inline scripts and restrictive hosting policies can prevent worker startup.
  }
 }
 return computeLayout(input,signal)
}
async function computeLayout({cards,edges,notes,w,h,ids,budget,previous},signal){
 if(signal)await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
 if(signal?.aborted)return null
 const start=performance.now(),deadline=start+budget
 const search=previous||{round:0,seen:new Set()}
 const bounds=()=>flowBox([...cards.values()].map(c=>({x:c.x,y:c.y,w:WIDTH,h:c.elem.offsetHeight})))
 const position=()=>[...cards.values()].map(c=>c.x+','+c.y).join('|')
 const initial=position()
 if(!previous&&(!ids||ids.size===cards.size&&!notes.size)){
  const before=ids?bounds():null
  arrangeCards(cards,edges,w/h,start+330)
  polishLayout(cards,edges,w,h,start+460)
  if(before){
   const after=bounds()
   for(const c of cards.values()){
    c.x+=Math.round((before.l+before.r-after.l-after.r)/2)
    c.y+=Math.round((before.t+before.b-after.t-after.b)/2)
   }
  }
 }
 const fixed=ids?notes:new Map()
 const end=deadline-Math.min(310,budget*.24)
 let idle=0
 while(idle<3&&performance.now()<end){
  const before=position()
  search.together=serverRegions(cards).flatMap(g=>g.cards.slice(1).map(c=>[g.cards[0],c]))
  refineSelection(cards,edges,fixed,ids,Math.min(end,performance.now()+180),search)
  idle=before===position()?idle+1:0
 }
 straightenPorts(cards,edges,deadline,ids,fixed)
 const changed=!previous||initial!==position()
 if(!ids&&notes.size&&changed){
  const regions=serverRegions(cards)
  arrangeNotes(notes,layoutRoutes(edges,cards,new Map(),regions),regions,cards)
 }
 return {changed,search:{round:search.round,seen:search.seen},
  cards:[...cards].map(([id,c])=>[id,c.x,c.y]),
  notes:[...notes.values()].map(c=>[c.index,c.x,c.y])}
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
  this.locked=false
  this.lockButton=button(this.header,'unlocked','Lock desktop',()=>this.setLocked(!this.locked))
  this.lockButton.classList.add('sg-lock')
  const save=this.saveButton=button(this.header,'save','Save desktop',()=>this.savePanel?this.closeSave():this.save())
  save.setAttribute('aria-haspopup','dialog')
  save.setAttribute('aria-expanded','false')
  el(save,'span','','Save')
  this.toggle=button(this.header,'sun','Switch theme',()=>this.theme(root.dataset.theme!=='light'))
  this.theme(document.cookie.split('; ').includes('sgTheme=light'),false)
  this.stage=el(root,'div','sg-stage')
  this.world=el(this.stage,'div','sg-world')
  this.regions=el(this.world,'div','sg-regions')
  this.svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  this.world.append(this.svg)
  this.box=el(this.stage,'div','sg-box')
  this.empty=el(this.stage,'div','sg-empty','Search for a service to add it to the desktop')
  const bottom=el(this.stage,'div','sg-bottom')
  const zoom=el(bottom,'div','sg-tools sg-zoom')
  const minus=button(zoom,'minus','Zoom out',()=>this.zoom(.82))
  this.percent=el(zoom,'button','sg-btn')
  this.percent.type='button'
  this.percent.title='Fit all'
  this.percent.onclick=()=>this.fit()
  const plus=button(zoom,'plus','Zoom in',()=>this.zoom(1/.82))
  const tools=el(bottom,'div','sg-tools sg-area')
  this.areaButton=button(tools,'fit','Select area',()=>this.setAreaMode(!this.areaMode))
  this.setAreaMode(false)
  const legend=el(this.stage,'div','sg-legend')
  for(const k of new Set([...this.nodes.values()].flatMap(n=>n.ports.map(p=>p.kind)))){
   el(legend,'span','',labels[k]).style.setProperty('--c',colors[k])
  }
  this.layoutButton=button(tools,'layout','Auto layout',()=>this.autoLayout())
  this.clock=el(this.layoutButton,'span','sg-layout-clock')
  this.clock.hidden=true
  el(this.clock,'span','sg-hour-hand')
  this.clock.setAttribute('aria-hidden','true')
  const all=button(tools,'all','Select all',()=>this.select(this.items().keys()))
  this.trash=button(tools,'trash','Remove selection',()=>this.remove(this.selected))
  this.toolKeys=new Map()
  const mac=/Mac|iPhone|iPad|iPod/.test(navigator.userAgentData?.platform||navigator.platform)
  const mod=mac?'⌘':'Ctrl'
  const bind=(control,keys,shortcut,...codes)=>{
   const title=control.title||'Search'
   control.removeAttribute('title')
   if(!control.hasAttribute('aria-label'))control.setAttribute('aria-label',title)
   control.setAttribute('aria-keyshortcuts',shortcut)
   for(const code of codes)this.toolKeys.set(code,control)
   const show=()=>{
    if(control===this.layoutButton&&this.layoutJob)return
    this.describeTool(control,control===this.lockButton?control.getAttribute('aria-label'):title,keys)
   }
   const hide=()=>{if(this.tipOwner===control)this.hideTip()}
   control.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')show()})
   control.addEventListener('pointerleave',hide)
   control.addEventListener('focus',()=>{if(control.matches(':focus-visible'))show()})
   control.addEventListener('blur',hide)
   control.addEventListener('click',hide)
  }
  bind(this.lockButton,['K'],'K','KeyK')
  bind(this.input,['/'],'/')
  bind(this.areaButton,['A'],'A','KeyA')
  bind(this.layoutButton,['L'],'L','KeyL')
  bind(this.percent,['F'],'F','KeyF')
  bind(plus,['+'],'Plus','Equal','NumpadAdd')
  bind(minus,['−'],'-','Minus','NumpadSubtract')
  bind(this.toggle,['T'],'T','KeyT')
  bind(save,[mod,'S'],'Control+S Meta+S','Mod+KeyS')
  bind(all,[mod,'A'],'Control+A Meta+A','Mod+KeyA')
  bind(this.trash,[mac?'⌫':'Delete'],'Delete Backspace','Delete','Backspace')
  this.buildCatalog()
  this.tip=el(root,'div','sg-tip')
  this.tip.id='sg-tip-'+this.graphId
  this.tip.setAttribute('role','tooltip')
  this.hideTip()
  this.events()
  this.hashChange=()=>{this.ready=this.restore(initial)}
  this.hashChange()
  window.addEventListener('hashchange',this.hashChange)
 }
 setLocked(locked){
  this.cancelLayout()
  this.hideTip()
  this.closeSave()
  this.locked=locked
  this.root.classList.toggle('sg-locked',locked)
  this.lockButton.innerHTML=icon(locked?'locked':'unlocked')
  this.lockButton.setAttribute('aria-pressed',String(locked))
  this.lockButton.setAttribute('aria-label',locked?'Unlock desktop':'Lock desktop')
  for(const b of this.world.querySelectorAll('.sg-head button,.sg-note-actions button'))b.disabled=locked
  this.updateEditingTools()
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
  }else{
   const {sx,sy}=this.placeNew(c)
   this.draw()
   this.panBy(sx,sy)
  }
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
  this.tipOwner?.removeAttribute('aria-describedby')
  this.tipOwner=null
  this.tip.hidden=true
  this.tip.classList.remove('sg-tool-tip')
 }
 describeTool(control,title,keys){
  this.hideTip()
  this.tipOwner=control
  this.tipTimer=setTimeout(()=>{
   if(!control.isConnected||control===this.input&&!this.catalog.hidden)return
   const tip=this.tip
   tip.replaceChildren()
   tip.classList.add('sg-tool-tip')
   const header=el(tip,'div','sg-tip-heading')
   el(header,'strong','',title)
   const shortcut=el(header,'span','sg-tip-keys')
   for(const key of keys)el(shortcut,'kbd','',key)
   control.setAttribute('aria-describedby',tip.id)
   this.positionTip(control,true)
  },200)
 }
 positionTip(control,center=false){
  const tip=this.tip,r=control.getBoundingClientRect(),root=this.root.getBoundingClientRect()
  const left=Math.max(0,root.left)+6,right=Math.min(innerWidth,root.right)-6
  const top=Math.max(0,root.top)+6,bottom=Math.min(innerHeight,root.bottom)-6
  if(right<=left||bottom<=top)return
  tip.style.maxWidth=Math.min(360,right-left)+'px'
  tip.style.maxHeight=(bottom-top)+'px'
  tip.hidden=false
  const x=center?(r.left+r.right-tip.offsetWidth)/2:r.left
  const below=r.bottom+8,above=r.top-8-tip.offsetHeight
  const y=below+tip.offsetHeight<=bottom||bottom-r.bottom>=r.top-top?below:above
  tip.style.left=Math.max(left,Math.min(x,right-tip.offsetWidth))-root.left+'px'
  tip.style.top=Math.max(top,Math.min(y,bottom-tip.offsetHeight))-root.top+'px'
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
   this.positionTip(b)
  },200)
 }
 add(id,x,y,mode){
  if(this.cards.has(id))return this.cards.get(id)
  const n=this.nodes.get(id)
  if(!n)return
  if(this.locked)this.setLocked(false)
  const elem=el(this.world,'article','sg-card')
  const c={id,n,x,y,mode,elem}
  elem.card=c
  this.cards.set(id,c)
  this.render(c)
  return c
 }
 // Keep a single center for a batch of additions, including proxy hops.
 placementCenter(except){
  const boxes=[...this.cards.values()].filter(c=>c!==except).map(footprint)
  if(!boxes.length)return this.center()
  return [0,1].map(i=>(Math.min(...boxes.map(b=>b[i]))+Math.max(...boxes.map(b=>b[i+2])))/2)
 }
 placeNew(card,origin=this.placementCenter(card)){
  const {z,stage}=this
  const W=stage.clientWidth,H=stage.clientHeight
  const pad=card.n.server?PAD:0,top=pad?TOP:0
  const w=(WIDTH+pad*2)*z,h=(card.elem.offsetHeight+top+pad)*z
  const cx=(W-w)/2,cy=(H-h)/2,gap=24*z
  const centerX=this.x+origin[0]*z,centerY=this.y+origin[1]*z
  const existing=[...this.cards.values()].filter(c=>c!==card)
  const groups=serverRegions(existing)
  const sameServer=groups.filter(g=>g.server===card.n.server)
  const foreign=cardBoxes(existing).filter(c=>c.server!==card.n.server)
  const {items,links,members}=layoutModel(this.cards,this.edges)
  const moving=members.get(card.id)
  // These rectangles describe forbidden top-left positions in viewport pixels.
  const blocked=[],targets=[],candidates=[[cx,cy]]
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
  for(const c of this.items().values()){
   if(c===card)continue
   const [l,t,r,b]=footprint(c)
   const x=this.x+l*z,y=this.y+t*z,right=this.x+r*z,bottom=this.y+b*z
   blocked.push([x-w-gap,y-h-gap,right+gap,bottom+gap])
   if(!c.n)continue
   minX=Math.min(minX,x);maxX=Math.max(maxX,right)
   minY=Math.min(minY,y);maxY=Math.max(maxY,bottom)
   const around=[[x,y-h-gap],[x,bottom+gap],[x-w-gap,y],[right+gap,y]]
   candidates.push(...around)
   if(card.n.server&&card.n.server===c.n.server)targets.push(...around)
  }
  // Include exact port alignment on the outgoing and incoming side.
  for(const {a,b,from,to} of links){
   if(a!==moving&&b!==moving)continue
   const peer=a===moving?b:a,side=a===moving?-1:1
   const x=peer.x+side*(WIDTH+96)
   const y=peer.y+side*(from-to)
   const point=[this.x+(x-pad)*z,this.y+(y-top)*z]
   candidates.push(point)
   targets.push(point)
  }
  if(existing.length)candidates.push([(minX+maxX-w)/2,(minY+maxY-h)/2])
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
  for(const [l,t,r,b] of [...blocked,...regions])candidates.push([l,t],[r,b])
  const xs=new Set(candidates.map(p=>p[0])),ys=new Set(candidates.map(p=>p[1]))
  const slots=[]
  for(const x of xs){
   const obstacles=blocked.filter(([l,,r])=>l<x&&x<r)
   for(const y of ys){
    if(obstacles.some(([,t,,b])=>t<y&&y<b))continue
    let pan=Infinity,sx=0,sy=0
    for(const [l,t,r,b] of regions){
     const dx=Math.max(l,Math.min(r,x))-x,dy=Math.max(t,Math.min(b,y))-y
     if(dx*dx+dy*dy<pan){pan=dx*dx+dy*dy;sx=dx;sy=dy}
     if(!pan)break
    }
    const left=(x-this.x)/z+pad,cardTop=(y-this.y)/z+top
    const bounds=regionBounds(left,cardTop,moving.h)
    const joins=sameServer.some(g=>clearUnion(bounds,g,foreign))
    const split=groups.some(g=>g.server!==card.n.server&&left<g.right&&left+WIDTH>g.left&&
     cardTop<g.bottom&&cardTop+moving.h>g.top)
    const center=Math.hypot(x-cx,y-cy)
    // Penalize extension of an already long side, even when it would
    // save a bend. Keep the first result centered on an empty desktop.
    const l=Math.min(x,minX),r=Math.max(x+w,maxX)
    const t=Math.min(y,minY),b=Math.max(y+h,maxY)
    const growth=Math.max((r-l)*H/W,b-t)
    const drift=Math.abs(l+r-2*centerX)*H/W+Math.abs(t+b-2*centerY)
    const imbalance=(growth+drift)/(z*WIDTH)
    let near=Infinity
    for(const [a,b] of targets)near=Math.min(near,Math.hypot(x-a,y-b))
    const cost=(growth+drift+.35*center+1.5*Math.sqrt(pan)+(targets.length ? .45*near : 0))/z
    slots.push({left,y:cardTop,sx,sy,joins,split,cost,imbalance})
   }
  }
  slots.sort((a,b)=>Number(b.joins)-Number(a.joins)||Number(a.split)-Number(b.split)||a.cost-b.cost)
  let chosen=slots[0],best=[Infinity]
  for(const slot of slots.slice(0,64)){
   if(slot.joins!==chosen.joins||slot.split!==chosen.split)break
   moving.x=slot.left
   moving.y=slot.y
   const score=layoutScore(items,links,W/H,best,slot.cost,slot.imbalance*.6)
   if(score){best=score;chosen=slot}
  }
  card.x=chosen.left
  card.y=chosen.y
  return chosen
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
  button(row,['plus','down','minus'][mode],modes[(mode+1)%3],cycle).disabled=this.locked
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
  if(this.locked)return
  this.stopPan()
  this.hideTip()
  c.mode=mode
  this.render(c)
  this.draw()
 }
 traverse(source,port){
  // Preserve existing display modes throughout a multi-target or proxy traversal.
  const preserveModes=this.locked
  const added=[],origin=this.placementCenter()
  const visited=new Set(),found=new Set()
  const step=p=>{
   if(visited.has(p))return
   visited.add(p)
   for(const q of p.peers){
    const id=q.node.id
    if(id===source.n.id)continue
    found.add(id)
    const mode=q.routes.length?0:1
    const fresh=!this.cards.has(id)
    const dest=this.add(id,0,0,mode)
    if(!preserveModes&&dest.mode!==mode&&(!mode||!dest.mode)){
     dest.mode=mode
     this.render(dest)
    }
    if(fresh){this.placeNew(dest,origin);added.push(dest)}
    for(const next of q.routes)step(next)
   }
  }
  step(port)
  this.select(found)
  this.reveal(added)
 }
 lines(highlight){
  const parts=[]
  this.routes??=layoutRoutes(this.edges,this.cards,this.notes,this.regionLayout)
  const routes=this.routes
  for(const [i,edge] of routes.entries()){
   const {a,b,start:[x,y],end:[u,v],path:d,marker:[midX,midY,angle]}=edge
   const holes=[]
   for(let j=i+1;j<routes.length;j++){
    if(a.kind===routes[j].a.kind)holes.push(...crossings(edge,routes[j]))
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
  if(this.locked){
   const target=this.notes.get(pair)?.elem||pair.badge
   this.hideTip()
   this.tip.replaceChildren()
   for(const note of pair.notes)el(this.tip,'div','sg-note-row',note.text)
   this.positionTip(target,true)
   return
  }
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
  for(const b of actions.children)b.disabled=this.locked
  for(const n of pair.notes)el(elem,'div','sg-note-row',mode===1?commentPreview(n.text):n.text)
  elem.ondblclick=e=>{if(!e.target.closest('button'))this.cycleNote(pair)}
 }
 renderNotes(routes){
  const visible=new Set(),occupied=[]
  for(const edge of routes){
   const {pair}=edge
   if(!pair.notes.length)continue
   visible.add(pair)
   const [x,y]=notePosition(edge,occupied)
   pair.anchor=[x,y]
   occupied.push(pair.anchor)
   if(!pair.badge){
    const badge=pair.badge=el(this.world,'button','sg-note')
    badge.type='button'
    const bubble=el(badge,'span','sg-bubble')
    bubble.innerHTML=icon('comment')
    if(pair.notes.length>1)el(bubble,'small','',pair.notes.length)
    badge.onclick=()=>this.cycleNote(pair)
    badge.onmouseleave=badge.onblur=()=>{if(this.locked)this.hideTip()}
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
    badge.style.setProperty('--c',colors[edge.a.kind])
   }
  }
  for(const pair of this.edges){
   if(pair.badge&&!visible.has(pair)){
    pair.badge.remove()
    pair.badge=null
    pair.anchorKey=null
   }
   if(this.notes.has(pair)&&!visible.has(pair)){
    this.notes.get(pair).elem.remove()
    this.notes.delete(pair)
   }
  }
 }
 updateEditingTools(){
  const notesOnly=this.selected.size>0&&![...this.selected].some(id=>this.cards.has(id))
  this.layoutButton.disabled=this.locked||!this.cards.size||notesOnly
  this.trash.disabled=this.locked||!this.selected.size
 }
 select(ids){
  this.selected=new Set(ids)
  for(const [id,c] of this.items())c.elem.classList.toggle('chosen',this.selected.has(id))
  this.updateEditingTools()
 }
 remove(ids){
  if(this.locked)return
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
  const boxes=cards.map(c=>{
   const [l,t,r,b]=footprint(c)
   return [x+l*z,y+t*z,x+r*z,y+b*z]
  })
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
 renderRegions(){
  const regions=this.regionLayout=serverRegions(this.cards)
  for(const [i,region] of regions.entries()){
   const {left,top,right,bottom,server}=region
   let panel=this.regions.children[i]
   if(!panel){
    panel=el(this.regions,'div','sg-region')
    const bar=el(panel,'div','sg-region-bar')
    bar.innerHTML=icon('server')
    el(bar,'span','')
   }
   const bar=panel.firstElementChild
   bar.members=region.cards
   if(bar.title!==server){
    bar.title=server
    bar.lastElementChild.textContent=server
    panel.style.setProperty('--hue',String(linkId(server)%360))
   }
   Object.assign(panel.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'})
  }
  while(this.regions.childElementCount>regions.length)this.regions.lastElementChild.remove()
 }
 layoutState(){
  return [this.stage.clientWidth,this.stage.clientHeight,...this.selected,
   ...[...this.items().values()].flatMap(c=>[c,c.x,c.y,c.mode,c.elem.offsetHeight])]
 }
 layoutInput(ids,budget){
  // Snapshot geometry once. Ports on collapsed cards do not have DOM elements.
  const cards=new Map(),edges=[],notes=new Map()
  const noteOrder=new Map([...this.notes.keys()].map((pair,i)=>[pair,i]))
  for(const [id,c] of this.cards){
   cards.set(id,{id,n:{id,server:c.n.server},x:c.x,y:c.y,mode:c.mode,elem:{offsetHeight:c.elem.offsetHeight}})
  }
  for(const pair of this.edges){
   if(!pair.every(p=>cards.has(p.node.id)))continue
   const edge=pair.map(p=>{
    const card=cards.get(p.node.id)
    const elem=card.mode?{offsetTop:p.elem.offsetTop,offsetHeight:p.elem.offsetHeight}:null
    return {node:card.n,right:p.right,elem}
   })
   edges.push(edge)
   const note=this.notes.get(pair)
   if(note)notes.set(edge,{index:noteOrder.get(pair),x:note.x,y:note.y,elem:{offsetHeight:note.elem.offsetHeight}})
  }
  const w=Math.max(160,this.stage.clientWidth-64),h=Math.max(160,this.stage.clientHeight-132)
  return {cards,edges,notes,w,h,ids,budget,previous:this.layoutSearch}
 }
 cancelLayout(){
  this.layoutPresses=0
  this.layoutQueue=0
  this.layoutJob?.abort()
 }
 async autoLayout(){
  if(this.locked||!this.cards.size||this.layoutButton.disabled)return
  if(this.layoutJob&&!this.layoutJob.signal.aborted){
   this.layoutQueue++
   return this.layoutDone
  }
  this.stopPan()
  this.hideTip()
  this.setAreaMode(false)
  const controller=this.layoutJob=new AbortController()
  this.layoutQueue=1
  this.layoutButton.setAttribute('aria-busy','true')
  this.clock.hidden=false
  this.layoutDone=this.runLayouts(controller.signal)
  try{
   await this.layoutDone
  }finally{
   if(this.layoutJob===controller){
    this.layoutJob=null
    this.layoutButton.removeAttribute('aria-busy')
    this.clock.hidden=true
   }
  }
 }
 async runLayouts(signal){
  const same=(a,b)=>a&&a.length===b.length&&a.every((v,i)=>v===b[i])
  while(this.layoutQueue>0&&!signal.aborted){
   this.layoutQueue--
   const before=this.layoutState()
   if(!same(this.layoutSnapshot,before)){
    this.layoutPresses=0
    this.layoutSearch=null
   }
   const ids=this.selected.size?new Set([...this.cards.keys()].filter(id=>this.selected.has(id))):null
   if(ids&&!ids.size)return
   const budget=++this.layoutPresses>=3?2000:850
   const result=await backgroundLayout(this.layoutInput(ids,budget),signal)
   if(!result||signal.aborted||!same(before,this.layoutState()))return
   this.layoutSearch=result.search
   if(result.changed){
    for(const [id,x,y] of result.cards){
     const c=this.cards.get(id)
     c.x=x;c.y=y
    }
    if(ids)this.draw()
    else{
     const notes=[...this.notes.values()]
     for(const [i,x,y] of result.notes){
      notes[i].x=x;notes[i].y=y
     }
     this.fit()
    }
   }
   this.layoutSnapshot=this.layoutState()
  }
 }
 fit(cards=[...this.items().values()]){
  this.stopPan()
  this.hideTip()
  if(!cards.length){this.x=this.y=0;this.z=1;this.draw();return}
  const bounds=cards.map(footprint)
  const left=Math.min(...bounds.map(b=>b[0])),right=Math.max(...bounds.map(b=>b[2]))
  const top=Math.min(...bounds.map(b=>b[1])),bottom=Math.max(...bounds.map(b=>b[3]))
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
  this.paintCamera()
 }
 draw(){
  for(const c of this.items().values()){
   c.elem.style.left=c.x+'px'
   c.elem.style.top=c.y+'px'
  }
  this.renderRegions()
  this.routes=null
  this.updateEditingTools()
  this.paintCamera()
  this.counter.textContent=this.cards.size+' / '+this.nodes.size
  this.empty.hidden=!!this.cards.size
  this.lines()
 }
 paintCamera(){
  this.world.style.setProperty('--sg-badge-scale',String(1/this.z))
  this.world.style.transform='translate('+this.x+'px,'+this.y+'px) scale('+this.z+')'
  this.stage.style.backgroundPosition=this.x+'px '+this.y+'px'
  const pitch=24*this.z*2**Math.max(0,Math.ceil(Math.log2(.5/this.z)))
  this.stage.style.backgroundSize=pitch+'px '+pitch+'px'
  this.percent.textContent=Math.round(100*this.z)+'%'
 }
 async save(){
  this.stopPan()
  this.dismiss()
  const rows=(items,index)=>[...items].map(([key,c])=>[
   index.forward.get(key),Math.round(c.x),Math.round(c.y*2)/2,c.mode
  ])
  const state=[rows(this.cards,this.nodeLinks),rows(this.notes,this.noteLinks),this.catalogSettings(),this.locked]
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
  this.cancelLayout()
  this.layoutSearch=null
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
  this.locked=false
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
  this.setLocked(state?.locked??false)
  this.select([])
  this.layoutSnapshot=null
  this.fit()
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
  this.interrupt=e=>{
   if(e.target instanceof Element&&this.layoutButton.contains(e.target)&&
      (e.type==='pointerdown'||e.type==='click'||e.key==='Enter'||e.key===' '))return
   if(e.type==='keydown'&&e.code==='KeyL'&&!e.altKey&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&
      !e.target.closest('input,textarea,select,.sg-save-panel,.sg-catalog'))return
   this.cancelLayout()
  }
  for(const type of ['pointerdown','click','wheel','keydown','input'])this.root.addEventListener(type,this.interrupt,true)
  window.addEventListener('resize',this.interrupt)
  this.shortcut=e=>{
   if(e.target===document.body)this.interrupt(e)
   if(this.tipOwner)this.hideTip()
   if(e.defaultPrevented||e.isComposing||e.altKey||e.target.isContentEditable||
      e.target.closest('input,textarea,select,.sg-save-panel,.sg-catalog'))return
   if(!this.root.contains(e.target)&&e.target!==document.body)return
   const mod=e.metaKey||e.ctrlKey
   if(e.key==='Escape'&&e.target===document.body){
    this.closeSave()
    this.dismiss()
    if(this.areaMode)this.setAreaMode(false)
    else this.select([])
    return
   }
   if(!mod&&(e.key==='/'||e.code==='Slash')){
    e.preventDefault()
    this.input.focus()
    return
   }
   if(e.shiftKey&&e.key!=='+')return
   const code=e.key==='+'?'Equal':e.key==='-'?'Minus':e.code
   const control=this.toolKeys.get((mod?'Mod+':'')+code)
   if(!control)return
   e.preventDefault()
   if(e.repeat&&!['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(code))return
   if(e.target===document.body)stage.focus({preventScroll:true})
   control.click()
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
   if(e.key==='Escape')this.hideTip()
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
   if(e.key==='Escape')this.select([])
  }
  stage.onpointerdown=e=>{
   if(e.button!==0||e.target.closest('button,a,.sg-tools,.sg-search'))return
   this.stopPan()
   stage.focus()
   const area=this.areaMode
   const group=area?null:e.target.closest('.sg-region-bar')?.members
   const card=area?null:e.target.closest('.sg-card')?.card
   const multi=e.shiftKey||e.metaKey||e.ctrlKey
   const before=[...this.selected]
   if(group){
    const ids=group.map(c=>c.id)
    if(multi&&ids.every(id=>this.selected.has(id))){
     this.select(before.filter(id=>!ids.includes(id)))
     return
    }
    this.select(multi?before.concat(ids):ids)
   }else if(card){
    const id=card.id
    if(multi&&this.selected.has(id)){this.select(before.filter(i=>i!==id));return}
    if(multi)this.select([...before,id])
    else if(!this.selected.has(id))this.select([id])
    card.elem.style.zIndex=String(++this.layer)
   }else if(area&&!multi)this.select([])
   const {x,y,z}=this,rect=stage.getBoundingClientRect()
   const items=this.items()
   const start=[...this.selected].map(id=>items.get(id)).map(c=>[c,c.x,c.y])
   let dragged=false
   let hits=0
   const origin=area||group?stage:e.target
   origin.setPointerCapture(e.pointerId)
   stage.onpointermove=m=>{
    const dx=m.clientX-e.clientX,dy=m.clientY-e.clientY
    if(card||group){
     if(this.locked)return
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
    }else{
     if(!dragged&&Math.hypot(dx,dy)<3)return
     dragged=true
     this.x=x+dx;this.y=y+dy
     this.paintCamera()
     return
    }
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
    if(!area&&!group&&!multi&&!cancelled&&!dragged)this.select(card?[card.id]:[])
   }
   if(area)this.cancelArea=()=>finish(true)
   stage.onpointerup=()=>finish(false)
   stage.onpointercancel=()=>finish(true)
  }
  this.layer=1
 }
 destroy(){
  this.cancelLayout()
  this.restoreRequest=null
  this.closeSave()
  this.stopPan()
  this.hideTip()
  for(const type of ['pointerdown','click','wheel','keydown','input'])this.root.removeEventListener(type,this.interrupt,true)
  window.removeEventListener('resize',this.interrupt)
  window.removeEventListener('hashchange',this.hashChange)
  document.removeEventListener('keydown',this.shortcut)
  document.removeEventListener('pointerdown',this.outside,true)
  this.root.onpointerdown=null
  this.root.onkeydown=null
  this.root.replaceChildren()
  this.root.classList.remove('sg','sg-locked')
 }
}
// A classic worker loads the same local script and runs only the geometry code.
const layoutScript=typeof document==='undefined'?null:document.currentScript?.src
if(typeof window==='undefined'){
 self.onmessage=async event=>self.postMessage(await computeLayout(event.data))
}else window.ServiceGraph=ServiceGraph
})()
