const fs = require('node:fs')
const {abi,evm,legacy,v2,v3,v4} = require('./compile')
fs.mkdirSync('dist',{recursive:true})
// Keep app helpers private, including names which browsers expose on window.
fs.writeFileSync('dist/app.js','(function(){\n'+fs.readFileSync('app.js','utf8')+'\n})();')
fs.writeFileSync('dist/index.html',fs.readFileSync('index.html','utf8')
  .replace('<link rel="stylesheet" href="/style.css">','<style>'+fs.readFileSync('style.css','utf8')+'</style>'))
fs.copyFileSync('node_modules/ethers/dist/ethers.umd.min.js','dist/ethers.js')
fs.writeFileSync('dist/artifact.js','const artifact = '+JSON.stringify({
  abi, bytecode:'0x'+evm.bytecode.object, runtime:'0x'+evm.deployedBytecode.object,
  v2:{abi:v2.abi,runtime:'0x'+v2.evm.deployedBytecode.object},
  v3:{abi:v3.abi,runtime:'0x'+v3.evm.deployedBytecode.object},
  v4:{abi:v4.abi,runtime:'0x'+v4.evm.deployedBytecode.object},
  legacy:{abi:legacy.abi,runtime:'0x'+legacy.evm.deployedBytecode.object}
}))
