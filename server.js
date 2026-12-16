const http = require('node:http')
const fs = require('node:fs')
const files = ['/index.html','/app.js','/ethers.js','/artifact.js']
http.createServer((req,res)=>{
  const path = req.url === '/' ? '/index.html' : req.url
  if(req.method !== 'GET' || !files.includes(path)) return res.writeHead(404).end()
  res.writeHead(200,{
    'Content-Type':path.endsWith('.js')?'text/javascript':'text/html; charset=utf-8',
    'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
  })
  res.end(fs.readFileSync('dist'+path))
}).listen(3030,'127.0.0.1',()=>console.log('Gather | http://127.0.0.1:3030'))

