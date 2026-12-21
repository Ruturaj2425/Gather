const http = require('node:http')
const fs = require('node:fs')
const headers=Object.fromEntries(require('./vercel.json').headers[0].headers.map(h=>[h.key,h.value]))
delete headers['Access-Control-Allow-Origin']
const files = new Map(['/index.html','/style.css','/app.js','/ethers.js','/artifact.js']
  .map(path=>[path,fs.readFileSync(__dirname+'/dist'+path)]))
function createServer(limit=240){
  // Loopback only. Production traffic is handled separately by the hosting platform.
  let reset=0, requests=0
  return http.createServer((req,res)=>{
    const now=Date.now()
    if(now>=reset){ reset=now+60000; requests=0 }
    if(++requests>limit) return res.writeHead(429,{'Retry-After':Math.ceil((reset-now)/1000)}).end()
    const raw=req.url.split('?',1)[0]
    const path=raw==='/'?'/index.html':raw
    if(!['GET','HEAD'].includes(req.method) || !files.has(path)) return res.writeHead(404).end()
    const type=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'
    res.writeHead(200,{...headers,'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'})
    res.end(files.get(path))
  })
}
module.exports={createServer}
if(require.main===module) createServer().listen(3030,'127.0.0.1',()=>console.log('Gather | http://127.0.0.1:3030'))

