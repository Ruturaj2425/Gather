const assert=require('node:assert/strict')
const {createServer}=require('./server')
const monitor=require('./monitor')
const server=createServer(6)
server.listen(0,'127.0.0.1',async()=>{
  try{
    const base='http://127.0.0.1:'+server.address().port
    await monitor(base,true)
    assert.equal((await fetch(base+'/unknown')).status,404)
    assert.equal((await fetch(base)).status,429)
    console.log('PASS: local file allowlist and request cap')
  } finally {server.close()}
})
