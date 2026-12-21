// Simulate independent browser sessions against an isolated in-process EVM.
process.env.ORBIT_WALLET_TEST='1'
const {provider,advance}=require('./chain')
const assert=require('node:assert/strict')
const ethers=require('ethers')
const fs=require('node:fs')
const vm=require('node:vm')
const {rpc}=require('./chain')
const storage=new Map()
async function session(index){
  const address=(await provider.getSigner(index)).address
  const elements={}
  const el=id=>elements[id]??={style:{setProperty(k,v){this[k]=v}},showModal(){this.open=true},close(){this.open=false},append(){},before(){},insertBefore(){},setAttribute(k,v){this[k]=v},value:''}
  const wallet={
    request: async ({method,params=[]})=>{
      if(['eth_accounts','eth_requestAccounts'].includes(method)) return [address]
      if(method==='personal_sign') return rpc.send('eth_sign',[address,params[0]])
      return rpc.send(method,params)
    }
  }
  const context={window:{ethereum:wallet},ethers,crypto,location:{host:'localhost',origin:'http://localhost'},
    document:{getElementById:el,querySelectorAll:()=>[],createElement:()=>({append(){}})},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:()=>true}
  const script=fs.readFileSync('dist/app.js','utf8').replace(/\}\)\(\);$/, 'Object.assign(globalThis,{create,openCircle,render,syncCircle,cardState,roundBoard,walletRequest,walletError,verifiedCircle,saved})})();')
  vm.runInNewContext(fs.readFileSync('dist/artifact.js','utf8')+';\n'+script,context)
  assert.equal(el('startupWarning').hidden,true)
  await el('guideTab').onclick()
  assert.equal(el('signin').hidden,true)
  await el('start').onclick()
  assert.equal(el('signin').hidden,false)
  if(index===0){
    el('publicSettings').onclick()
    assert.equal(el('settingsLogin').hidden,false)
    await el('settingsLogin').onclick()
  } else await el('login').onclick()
  el('settingsTab').onclick()
  assert.equal(el('settings').open,true)
  assert.equal(el('logout').hidden,false)
  assert.equal(el('sessionStatus').textContent,'You’re signed in.')
  el('closeSettings').onclick()
  for(const name of ['create','open','wallet','circles']){
    await el(name+'Tab').onclick()
    assert.equal(el(name+'Tab')['aria-pressed'],'true')
    assert.equal(el(name+'Panel').hidden,false)
    assert.equal(el('walletPanel').hidden,name!=='wallet')
    if(name==='wallet'){
      assert.equal(el('balance').textContent,ethers.formatEther(await provider.getBalance(address))+' Sepolia ETH')
      assert.ok(el('walletHistory').href.endsWith(address))
      await el('refresh').onclick()
      assert.equal(el('status').textContent,'Balance refreshed.')
    }
  }
  assert.equal(el('address').textContent,address)
  return {address,context,el}
}
async function run(){
  const a=await session(0), b=await session(1), outsider=await session(2)
  const originalRequest=a.context.window.ethereum.request
  let attempts=0
  a.context.window.ethereum.request=async()=>{attempts++;throw Object.assign(Error('Request failed'),{code:-32603})}
  for(const method of ['eth_requestAccounts','wallet_switchEthereumChain','personal_sign']){
    await assert.rejects(a.context.walletRequest({method}),/Request failed/)
  }
  assert.equal(attempts,3)
  assert.match(a.context.walletError({info:{error:{code:4001}}}),/cancelled/)
  assert.match(a.context.walletError({code:-32002}),/already open/)
  a.context.window.ethereum.request=originalRequest
  a.el('others').value=b.address
  for(const value of ['-1','0','1e3','0.0000000000000000001','9'.repeat(100)]){
    a.el('amount').value=value
    await assert.rejects(a.context.create(),/amount/)
  }
  a.el('circleName').value='invalid\u202ename'
  await assert.rejects(a.context.create(),/name/)
  const oldBuild=require('./contracts/previous-runtimes.json')
  for(const [version,code] of Object.entries(oldBuild)){
    const target=ethers.Wallet.createRandom().address
    await rpc.send('hardhat_setCode',[target,code])
    const oldCircle=await a.context.verifiedCircle(target)
    assert.equal(oldCircle.interface.hasFunction('paymentFlags'),false)
    assert.equal(oldCircle.interface.hasFunction('settle'),version==='legacy')
  }
  console.log('PASS: five pinned runtimes, input limits and single wallet prompts')
  a.el('circleName').value='  Weekend Crew  '
  const board=a.context.roundBoard({mode:'Manual start',schedule:'Shuffled at creation',
    id:2n,group:[a.address,b.address,outsider.address],mine:0,amount:10000000n,count:2n,
    deadline:1800000000n,paid:[true,true,false],manual:true})
  assert.match(board,/Waiting for Member 3/)
  assert.match(board,/0\.02 Gwei/)
  assert.match(board,/0\.03 Gwei/)
  assert.match(board,/✓ You paid/)
  assert.doesNotMatch(board,/id="send"/)
  assert.match(board,/any member can start round 3/)
  a.el('others').value=b.address
  a.el('amount').value='0.001'
  await a.context.create()
  const address=a.el('contract').value
  const card=async(user,target=address)=>user.context.cardState(target,await provider.getBlock('latest'))
  assert.match((await card(a)).html,/Payment due/)
  assert.match((await card(a)).html,/0.002 test ETH/)
  await assert.rejects(outsider.context.openCircle(address),/not a member/)
  await assert.rejects(b.context.openCircle(a.address),/does not match/)
  await b.context.openCircle(address)
  const request=b.context.window.ethereum.request
  b.context.window.ethereum.request=async args=>{
    if(args.method==='eth_getBlockByNumber') throw Error('Test connection failure')
    return request(args)
  }
  await b.el('refreshCircle').onclick()
  assert.match(b.el('details').textContent,/Round status unavailable/)
  b.context.window.ethereum.request=request
  await b.el('refreshCircle').onclick()
  assert.match(b.el('details').innerHTML,/Manual start/)
  assert.equal(a.el('circleTitle').textContent,'Weekend Crew')
  assert.equal(a.el('contractInfo').open,false)
  assert.equal(a.el('shortContract').textContent,address.slice(0,6)+'…'+address.slice(-4))
  assert.equal(a.el('fullContract').textContent,address)
  assert.equal(a.el('eventsLink').href,'https://sepolia.etherscan.io/address/'+address+'#events')
  assert.ok(!a.el('details').innerHTML.includes(address))
  let copied
  a.context.navigator={clipboard:{writeText:value=>{copied=value}}}
  a.context.window.setTimeout=()=>{}
  await a.el('invite').onclick()
  assert.equal(copied,address)
  delete a.context.window.setTimeout
  assert.equal(b.el('circleTitle').textContent,'Weekend Crew')
  assert.equal(a.el('circleName').value,'')
  const list=user=>JSON.parse(storage.get('orbit.sepolia.'+user.address))
  a.el('deleteCircle').onclick()
  assert.equal(a.el('deleteAddress').textContent,'Weekend Crew · '+address)
  a.el('cancelDelete').onclick()
  assert.deepEqual(list(a),[address])
  a.el('deleteCircle').onclick()
  await a.el('confirmDelete').onclick()
  assert.deepEqual(list(a),[])
  assert.deepEqual(list(b),[address])
  assert.equal(a.el('removed').hidden,false)
  await a.el('undoDelete').onclick()
  assert.deepEqual(list(a),[address])
  assert.equal(a.el('removed').hidden,true)
  assert.equal(storage.get('orbit.sepolia.'+a.address+'.name.'+address),'Weekend Crew')
  await a.context.openCircle(address)
  console.log('PASS: cancellation, wallet-specific deletion, undo and reopening')
  const order=Array.from(await new ethers.Contract(address,require('./compile').abi,provider).roster())
  assert.deepEqual([...order].sort(),[a.address,b.address].sort())
  assert.ok(b.el('details').innerHTML.includes('Shuffled at creation · Your turn is round '+(order.indexOf(b.address)+1)))
  const c=new ethers.Contract(address,require('./compile').abi,provider)
  for(const user of [a,b]){
    await user.el('send').onclick()
    assert.equal(user.el('status').textContent,'')
    assert.equal(await c.lastPaid(user.address),1n)
  }
  assert.equal(await c.round(),2n)
  assert.match((await card(b)).html,/Start round 2/)
  await a.context.syncCircle()
  assert.match(a.el('details').innerHTML,/Round 1 complete/)
  assert.equal(a.el('details')['data-motion'],'paid')
  assert.equal(a.el('details').style['--from-progress'],'50%')
  const previousHtml=a.el('details').innerHTML
  await a.context.syncCircle()
  assert.equal(a.el('details').innerHTML,previousHtml)
  assert.match(b.el('details').innerHTML,/Start round 2/)
  assert.doesNotMatch(b.el('details').innerHTML,/Deadline ·/)
  await a.el('send').onclick()
  await b.context.syncCircle()
  assert.equal(b.el('details')['data-motion'],'start')
  assert.equal(b.el('details').style['--from-progress'],'0%')
  assert.match(a.el('details').innerHTML,/Round 2 of 2/)
  assert.match(b.el('details').innerHTML,/Round 2 of 2/)
  const summary=()=>b.el('details').innerHTML.split('<h2>Payout schedule')[0]
  assert.match(summary(),/Last recipient[\s\S]*Member 1[\s\S]*Received 0.002 test ETH in round 1/)
  assert.match(summary(),/Next recipient[\s\S]*Member 2/)
  for(const user of [a,b]){
    await user.context.render()
    await user.el('send').onclick()
  }
  await a.context.syncCircle()
  assert.match(a.el('details').innerHTML,/Circle complete/)
  assert.equal((await card(a)).done,true)
  assert.equal((await card(a)).attention,false)
  assert.doesNotMatch(a.el('details').innerHTML,/Start round/)
  assert.match(summary(),/Final recipient[\s\S]*Member 2[\s\S]*Received 0.002 test ETH in round 2/)
  assert.match(summary(),/There is no next round/)
  const payouts=await c.queryFilter('Payout')
  assert.deepEqual(payouts.map(e=>e.args.recipient),order)
  await a.context.create()
  const second=a.el('contract').value
  await b.context.openCircle(second)
  assert.match(b.el('circleTitle').textContent,/^Circle 0x/)
  await b.el('send').onclick()
  assert.match((await card(b,second)).html,/You paid/)
  await advance(new ethers.Contract(second,c.interface,provider))
  assert.match((await card(b,second)).html,/Refund due/)
  await b.context.render()
  assert.match(summary(),/No payouts yet[\s\S]*No further payouts/)
  assert.match(b.el('details').innerHTML,/Refund available/)
  const v4=require('./compile').v4
  const older=await new ethers.ContractFactory(v4.abi,v4.evm.bytecode.object,await provider.getSigner(0)).deploy([a.address,b.address],1n)
  await older.waitForDeployment()
  await a.context.openCircle(older.target)
  assert.match(a.el('circleTitle').textContent,/^Circle 0x/)
  console.log('PASS: shared circle name, undo, unnamed and older circles')
  const old=require('./compile').legacy
  const factory=new ethers.ContractFactory(old.abi,old.evm.bytecode.object,await provider.getSigner(0))
  const original=await factory.deploy([a.address,b.address],1n)
  await original.waitForDeployment()
  for(const user of [a,b]){
    await user.context.openCircle(original.target)
    await user.el('send').onclick()
  }
  assert.equal(await original.round(),1n)
  assert.match((await card(b,original.target)).html,/Fully funded/)
  assert.match(b.el('details').innerHTML,/pot is still held/)
  await advance(original)
  assert.match((await card(b,original.target)).html,/Release payout/)
  await b.context.syncCircle()
  assert.match(b.el('details').innerHTML,/Release pot & start round 2/)
  await b.el('send').onclick()
  assert.equal(await original.round(),2n)
  for(const version of ['v2','v3']){
    const auto=require('./compile')[version]
    const previous=await new ethers.ContractFactory(auto.abi,auto.evm.bytecode.object,await provider.getSigner(0)).deploy([a.address,b.address],1n)
    await previous.waitForDeployment()
    for(const user of [a,b]){
      await user.context.openCircle(previous.target)
      assert.match(user.el('details').innerHTML,/Automatic start/)
      await user.el('send').onclick()
    }
    assert.match(b.el('details').innerHTML,/Round 2 of 2/)
  }
  console.log('PASS: circle cards, payment status, refunds and legacy payout states')
  console.log('PASS: settings, manual round start, remote wallet updates and legacy settlement')
  console.log('PASS: previous, next and final recipients, payout amounts and missed deadline')
  console.log('PASS: signed sessions, deployment, contract verification, member isolation, payments and settlement')
}
run().catch(e=>{console.error(e);process.exitCode=1})





