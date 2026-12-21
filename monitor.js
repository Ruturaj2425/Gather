const assert=require('node:assert/strict')
const fs=require('node:fs')
const production='https://gather-sepolia.vercel.app'
async function monitor(base=production, exact=false){
  const config=require('./vercel.json')
  await Promise.all(['index.html','app.js','style.css','artifact.js','ethers.js'].map(async file=>{
    const url=base+'/'+(file==='index.html'?'':file)
    const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)})
    assert.equal(res.status,200,file)
    const bytes=Buffer.from(await res.arrayBuffer())
    const text=bytes.toString('utf8')
    assert.ok(text.length>500,file+' is incomplete')
    if(exact) assert.ok(bytes.equals(fs.readFileSync('dist/'+file)),file+' differs from build')
    for(const {key,value} of config.headers[0].headers){
      if(key==='Cache-Control') continue
      if(key==='Access-Control-Allow-Origin' && base.startsWith('http://127.0.0.1')){
        assert.equal(res.headers.get(key),null)
      } else assert.equal(res.headers.get(key),value,file+' '+key)
    }
    if(file==='index.html') assert.match(text,/id="login"/)
    if(file==='artifact.js') assert.ok(text.includes('paymentFlags'))
  }))
  console.log('PASS: five public assets, security headers and build markers')
}
module.exports=monitor
if(require.main===module) monitor(process.argv[2]||production,process.argv.includes('--exact')).catch(error=>{
  console.error('Gather health check failed:',error.message)
  process.exitCode=1
})
