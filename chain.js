if(process.platform==='win32') process.env.APPDATA=require('path').join(__dirname,'cache')
const {ethers}=require('ethers')
const network=import('hardhat/hre')
  .then(({createHardhatRuntimeEnvironment})=>createHardhatRuntimeEnvironment(require('./hardhat.config')))
  .then(hre=>hre.network.connect('test'))
const rpc={
  async request(payload){return (await network).provider.request(payload)},
  send(method,params=[]){return this.request({method,params})}
}
const provider=new ethers.BrowserProvider(rpc,undefined,{cacheTimeout:-1})
const artifact=require('./compile')
const amount=ethers.parseEther('0.1')
async function deploy(){
 const users=await Promise.all([0,1,2,3,4].map(i=>provider.getSigner(i)))
 const factory=new ethers.ContractFactory(artifact.abi,artifact.evm.bytecode.object,users[0])
 const c=await factory.deploy(users.slice(0,4).map(u=>u.address),amount,'Friends Circle')
 await c.waitForDeployment()
 return {users,c,factory}
}
async function advance(c){
 await rpc.send('evm_setNextBlockTimestamp',[Number(await c.deadline())])
 await rpc.send('evm_mine')
}
module.exports={deploy,advance,amount,provider,rpc}


