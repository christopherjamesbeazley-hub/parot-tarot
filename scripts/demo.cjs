// Loopback-only prototype. Payment and interpretation providers are simulated.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {api} = require('../server/orders');
const {cards} = require('../data/cards.json');
const {spreads} = require('../data/spreads.json');
const root = path.resolve(__dirname,'..');
const orders = new Map();
const paid = new Set();
const db = {
  async insert(row) {orders.set(row.id,{...row, picks:[], paid:false, revision:0, lease_until:0});},
  async get(id) {return orders.get(id);},
  async update(row, changes) {
    if (orders.get(row.id).revision !== row.revision) return;
    const next = {...row,...changes, revision:row.revision+1};
    orders.set(row.id,next);
    return next;
  },
  async checkout(row) {return {url:'/demo-checkout?order='+row.id};},
  async session(session) {
    const hex = session.slice(8);
    const id = [...orders.keys()].find(id=>id.replaceAll('-','') === hex);
    return {client_reference_id:id,mode:'payment',status:'complete',payment_status:paid.has(id)?'paid':'unpaid',
      currency:'eur',amount_total:orders.get(id)?.amount,metadata:{app:'parot-tarot'}};
  },
  async read(payload) {
    const spread = spreads.find(s=>s.id === payload.spread);
    return {centralTheme:'Demo interpretation for '+spread.name+'.',cards:payload.cards.map((pick,i)=>{
      const c=cards.find(c=>c.id===pick.id);
      return {position:spread.positions[i].name,card:c.name,text:pick.reversed?c.reversed:c.upright};
    }),connections:'Consider how the positions relate to each other.',alternatives:['Read the cards as a sequence.','Consider each position independently.'],
    reflection:'Which card speaks most directly to your question?',practical:'Write down one action you can take today.'};
  }
};
const handler = api(db);
const mime = {'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'};
http.createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,'http://localhost');
    if (url.pathname === '/.netlify/functions/order') {
      let body=''; for await(const chunk of req) { body+=chunk; if(body.length>4000){res.writeHead(413).end();return;} }
      const r = await handler({httpMethod:req.method,headers:req.headers,body});
      res.writeHead(r.statusCode,r.headers).end(r.body); return;
    }
    if (url.pathname === '/demo-checkout') {
      const id=url.searchParams.get('order'),row=orders.get(id);
      if(!row){res.writeHead(404).end();return;}
      if(req.method==='POST'){paid.add(id);res.writeHead(303,{Location:'/?order='+id+'&session_id=cs_test_'+id.replaceAll('-','')}).end();return;}
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<h1>Demo checkout</h1><p>No money is collected.</p><form method="post"><button>Simulate payment of €'+row.amount/100+'</button></form><a href="/">Cancel</a>');return;
    }
    const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep) || !mime[path.extname(file)] || !fs.existsSync(file)){res.writeHead(404).end();return;}
    let data=fs.readFileSync(file);
    if(file.endsWith('index.html')) data=data.toString().replace('<body>','<body><aside>Local demo · Simulated payment and interpretation</aside>').replace('AI-generated reflection','Demo reflection');
    if(file.endsWith('/app.js')) data=data.toString().replace('AI-generated reflection','Demo reflection').replace('Written by an AI model','Generated locally for this demo');
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]}).end(data);
  } catch {res.writeHead(500).end();}
}).listen(8080,'127.0.0.1',()=>console.log('Parot Tarot demo: http://127.0.0.1:8080'));
