'use strict'
const $ = id => document.getElementById(id)
let wallet = window.ethereum
const mobile = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '')
const hostedUrl = 'https://gather-sepolia.vercel.app'
const chain = '0xaa36a7'
const explorer = 'https://sepolia.etherscan.io/'
const eth = ethers.formatEther
const shortAddress=address=>address.slice(0,6)+'…'+address.slice(-4)
let provider, signer, me, circle, busy=false
// Keep the existing storage namespace so returning members retain their circles.
const key = ()=>'orbit.sepolia.'+me
function saved(){
  try {
    const list=JSON.parse(localStorage.getItem(key()) || '[]')
    if(!Array.isArray(list)) return []
    return [...new Set(list.filter(a=>typeof a==='string' && /^0x[0-9a-fA-F]{40}$/.test(a) &&
      ethers.isAddress(a) && a!==ethers.ZeroAddress).map(a=>ethers.getAddress(a)))]
  }
  catch { return [] }
}
function status(text){
  if(!me) $('signin').insertBefore($('status'),$('hint'))
  $('status').textContent=text
}
function welcomeTab(guide){
  $('signin').hidden=guide
  $('guide').hidden=!guide
  $('signinTab').setAttribute('aria-pressed',String(!guide))
  $('guideTab').setAttribute('aria-pressed',String(guide))
}
function tab(name,load=true){
  home(load && name==='circles')
  for(const id of ['circles','create','open','wallet']){
    $(id+'Tab').setAttribute('aria-pressed',String(name===id))
    $(id+'Panel').hidden=name!==id
  }
  if(name==='wallet') return balance()
}
for(const id of ['circles','create','open','wallet']) bind(id+'Tab',()=>tab(id))
bind('existing',()=>tab('open'))
bind('newCircle',()=>tab('create'))
$('guideTab').onclick=()=>welcomeTab(true)
$('signinTab').onclick=$('start').onclick=()=>welcomeTab(false)
$('retry').onclick=()=>location.reload()
if(!wallet){
  $('login').textContent=mobile?'Open wallet to connect':'Show wallet setup'
  $('hint').textContent=mobile?'Open Gather inside your wallet app, then tap Connect wallet.':'No Ethereum wallet detected in this browser.'
  $('mobileWallet').hidden=!mobile
}
function walletError(e){
  const code=String(e?.info?.error?.code ?? e?.error?.code ?? e?.code ?? '')
  const hints={
    4001:'Request cancelled. Try again when ready.',
    ACTION_REJECTED:'Request cancelled. Try again when ready.',
    '-32002':'A request is already open. Finish it in MetaMask before trying again.',
    4100:'Wallet access was denied. Reconnect this site in MetaMask.',
    4900:'Wallet disconnected. Reopen Gather in MetaMask and reconnect.',
    4901:'Sepolia is disconnected. Check the network in MetaMask.',
    4902:'Enable test networks and select Sepolia in your wallet, then try again.',
    INSUFFICIENT_FUNDS:'Insufficient Sepolia ETH for the transaction and network fee.'
  }
  if(hints[code]) return hints[code]
  const message=String(e?.reason || e?.shortMessage || e?.message || '')
  if(/already processing/i.test(message)) return hints['-32002']
  if(/coalesce/i.test(message) || ['-32603','-32000'].includes(code))
    return 'MetaMask could not complete the request. Check pending approvals and Sepolia, then refresh before retrying.'
  return message.slice(0,220) || 'Unable to complete this action. Refresh and try again.'
}
function bind(id,action){
  $(id).onclick=async()=>{
    if(busy) return
    busy=true
    status('Working…')
    document.querySelectorAll('button').forEach(b=>b.disabled=true)
    try { await action() }
    catch(e){
      status(walletError(e))
    }
    finally {
      busy=false
      document.querySelectorAll('button').forEach(b=>b.disabled=false)
    }
  }
}
function showSettings(){
  $('sessionStatus').textContent=me?'You’re signed in.':'You’re signed out.'
  $('settingsLogin').hidden=!!me
  $('logout').hidden=!me
  $('settings').showModal()
}
$('publicSettings').onclick=$('settingsTab').onclick=showSettings
$('closeSettings').onclick=()=>$('settings').close()
function logout(){ location.reload() }
const observedWallets=new WeakSet()
function detectWallet(){
  if(!wallet) wallet=window.ethereum
  if(!wallet || observedWallets.has(wallet)) return
  observedWallets.add(wallet)
  wallet.on?.('accountsChanged',()=>{ if(me) logout() })
  wallet.on?.('chainChanged',()=>{ if(me) logout() })
  wallet.on?.('disconnect',()=>{ if(me) logout() })
  $('login').textContent='Connect wallet →'
  $('mobileWallet').hidden=true
  $('hint').textContent='Gather will ask to switch to Sepolia if needed.'
}
detectWallet()
window.addEventListener?.('ethereum#initialized',detectWallet)
window.addEventListener?.('pageshow',detectWallet)
async function check(){
  const currentChain=await walletRequest({method:'eth_chainId'})
  if(currentChain!==chain) throw Error('Select Ethereum Sepolia in your wallet.')
  const [address]=await walletRequest({method:'eth_accounts'})
  if(!address || ethers.getAddress(address)!==me) throw Error('Account changed. Sign in again.')
}
async function walletRequest(payload, attempts=3){
  // Only retry passive reads. Never silently repeat a wallet prompt.
  if(!['eth_accounts','eth_chainId'].includes(payload.method)) attempts=1
  let last
  for(let i=0;i<attempts;i++){
    try { return await wallet.request(payload) }
    catch(error){
      last=error
      const code=String(error?.code||'')
      const message=String(error?.message||'').toLowerCase()
      const retryable=code==='-32000'||code==='-32603'||message.includes('coalesce')||message.includes('already processing')
      if(!retryable || i===attempts-1) throw error
      await new Promise(resolve=>setTimeout(resolve,500*(i+1)))
    }
  }
  throw last
}
async function connectedAccounts(){
  const accounts=await walletRequest({method:'eth_accounts'})
  return Array.isArray(accounts)?accounts:[]
}
async function login(){
  detectWallet()
  if(!wallet){
    $('help').open=true
    status(mobile?'Open Gather in your wallet app, then return here.':'No wallet extension detected in this browser.')
    $('help').scrollIntoView({block:'nearest'})
    return
  }
  status('Checking your MetaMask account…')
  let accounts=await connectedAccounts()
  if(!accounts.length){
    status('Choose your account in the wallet window.')
    accounts=await walletRequest({method:'eth_requestAccounts'})
  }
  if(await walletRequest({method:'eth_chainId'})!==chain){
    status('Approve the switch to the Sepolia test network.')
    await walletRequest({method:'wallet_switchEthereumChain',params:[{chainId:chain}]})
    await new Promise(resolve=>setTimeout(resolve,1500))
  }
  accounts=await connectedAccounts()
  if(!accounts.length) throw Error('MetaMask did not expose an account. Reopen Gather inside MetaMask and try again.')
  provider=new ethers.BrowserProvider(wallet,'any',{cacheTimeout:-1})
  signer=await provider.getSigner()
  const address=await signer.getAddress()
  const message=[location.host+' requests a Gather sign-in',address,'Sign in only. No transaction or spending approval.',
    'Origin: '+location.origin,'Chain ID: 11155111','Nonce: '+crypto.randomUUID(),'Issued: '+new Date().toISOString()].join('\n')
  status('Confirm the sign-in message in your wallet.')
  const signature=await walletRequest({method:'personal_sign',params:[ethers.hexlify(ethers.toUtf8Bytes(message)),address]})
  if(ethers.verifyMessage(message,signature)!==address) throw Error('Signature mismatch.')
  me=address
  try { await check() } catch(e){ me=null; throw e }
  $('account').before($('status'))
  $('address').textContent=me
  $('walletHistory').href=explorer+'address/'+me
  $('welcome').hidden=true
  $('publicSettings').hidden=true
  $('account').hidden=false
  home()
}
async function balance(){
  $('balance').textContent='Loading…'
  try {
    await check()
    $('balance').textContent=eth(await provider.getBalance(me))+' Sepolia ETH'
  } catch(error){
    $('balance').textContent='Balance unavailable'
    throw error
  }
}
const nameKey=address=>key()+'.name.'+address
function savedName(address){
  try { return localStorage.getItem(nameKey(address)) || '' }
  catch { return '' }
}
let pendingDelete, lastRemoved, removedName
function askDelete(address){
  pendingDelete=address
  $('deleteAddress').textContent=[savedName(address),address].filter(Boolean).join(' · ')
  $('deleteDialog').showModal()
}
$('deleteCircle').onclick=()=>askDelete(circle.target)
$('cancelDelete').onclick=()=>$('deleteDialog').close()
bind('confirmDelete',()=>{
  $('deleteDialog').close()
  const address=pendingDelete
  const list=saved().filter(item=>item.toLowerCase()!==address.toLowerCase())
  localStorage.setItem(key(),JSON.stringify(list))
  lastRemoved=address
  removedName=savedName(address)
  if(removedName) localStorage.removeItem(nameKey(address))
  $('contract').value=''
  $('receipt').hidden=true
  tab('circles')
})
bind('undoDelete',()=>{
  if(!lastRemoved) return
  localStorage.setItem(key(),JSON.stringify([...new Set([lastRemoved,...saved()])]))
  if(removedName) localStorage.setItem(nameKey(lastRemoved),removedName)
  lastRemoved=null
  home()
  status('Circle restored.')
})
let listRevision=0, visibleCards=[]
const terms=new Map()
async function circleTerms(c,at){
  const cached=terms.get(c.target)
  if(cached) return cached
  const [group,amount]=await Promise.all([c.roster(at),c.amount(at)])
  const turn=group.indexOf(me)+1
  if(!turn) throw Error('Membership unavailable')
  const entry={c,group,size:group.length,turn,amount}
  terms.set(c.target,entry)
  return entry
}
function home(load=true){
  const batch=++listRevision
  circle=null
  snapshot=null
  $('home').hidden=false
  $('circle').hidden=true
  status('')
  if(!load) return
  const addresses=saved()
  if(addresses.includes(lastRemoved)) lastRemoved=null
  $('removed').hidden=!lastRemoved
  $('saved').textContent=''
  $('emptyList').hidden=!!addresses.length
  $('listTools').hidden=!addresses.length
  $('total').textContent=String(addresses.length)
  $('attention').textContent=$('finished').textContent=addresses.length?'…':'0'
  $('checked').textContent='Checking Sepolia…'
  const cards=addresses.map((address,i)=>{
    const row=document.createElement('article')
    row.className='groupCard tone'+(parseInt(address.slice(-2),16)%4)
    const heading=document.createElement('div')
    heading.className='groupHeading'
    const name=savedName(address)||'Circle'
    const avatar=document.createElement('span')
    avatar.className='monogram'
    avatar.textContent=Array.from(name)[0].toUpperCase()
    const identity=document.createElement('div')
    const title=document.createElement('h3')
    title.textContent=name
    const ref=document.createElement('code')
    ref.textContent=shortAddress(address)
    identity.append(title,ref)
    heading.append(avatar,identity)
    const info=document.createElement('div')
    info.className='groupInfo'
    info.textContent='Loading round details…'
    const actions=document.createElement('div')
    actions.className='cardActions'
    const button=document.createElement('button')
    button.id='saved'+i
    button.textContent='View circle →'
    button.title=address
    const remove=document.createElement('button')
    remove.className='danger'
    remove.textContent='Delete circle'
    remove.onclick=()=>askDelete(address)
    actions.append(button,remove)
    row.append(heading,info,actions)
    $('saved').append(row)
    bind(button.id,()=>openCircle(address))
    return {info,address}
  })
  visibleCards=cards
  if(cards.length) updateCards(cards,batch)
}
async function cardState(address,block){
  const at={blockTag:block.number}
  const {c,size,turn,amount}=await circleTerms(terms.get(address)?.c || await verifiedCircle(address),at)
  const [id,count,deadline,last]=await Promise.all([c.round(at),c.count(at),c.deadline(at),c.lastPaid(me,at)])
  const done=id>BigInt(size)
  const waiting=!done && deadline===0n
  const expired=deadline>0n && BigInt(block.timestamp)>=deadline
  const full=Number(count)===size
  const failed=!done && expired && !full
  const paid=last===id
  const attention=!done && (waiting || (failed?paid:expired||!paid))
  const badge=done?'Completed':waiting?'Start round '+id:failed?(paid?'Refund due':'Ended'):
    expired?'Release payout':full?'Fully funded':paid?'You paid':'Payment due'
  const round=done?size:waiting?Number(id)-1:Number(id)
  const progress=done||waiting?size:Number(count)
  const date=new Date(Number(deadline)*1000).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
  const note=done?'All payouts sent':waiting?'Ready for the next round':failed?'Deadline missed':
    expired?'Ready to settle':(full?'Release after ':'Due ')+date
  const turnLabel=turn<Number(id)?'Payout received':turn===Number(id)&&!failed?'Your turn next':'Your turn · '+turn
  const html=`<div class="cardLine"><b>Round ${round} of ${size}</b><span class="pill ${attention?'due':''}">${badge}</span></div>
    <div class="meter"><div></div></div>
    <div class="cardLine"><span>${progress}/${size} ${failed?'refunds left':'paid'}</span><span>${note}</span></div>
    <div class="cardFacts"><div>Pot per round<b>${eth(amount*BigInt(size))} test ETH</b></div>
    <div>${size} members<b>${failed&&turn>=Number(id)?'No payout':turnLabel}</b></div></div>`
  return {html,done,attention,percent:100*progress/size}
}
async function updateCards(cards,batch){
  let needed=0,finished=0,errors=0
  try {
    const block=await provider.getBlock('latest')
    let next=0
    async function worker(){
    while(next<cards.length){
      const card=cards[next++]
      if(batch!==listRevision) return
      try {
        const state=await cardState(card.address,block)
        if(batch!==listRevision) return
        if(card.html!==state.html){
          card.info.innerHTML=state.html
          const bar=card.info.querySelector?.('.meter div')
          if(bar) bar.style.width=state.percent+'%'
          card.html=state.html
        }
        needed+=Number(state.attention)
        finished+=Number(state.done)
      } catch {
        if(batch!==listRevision) return
        errors++
        card.html=null
        card.info.textContent='Round details unavailable. Refresh or open the circle to retry.'
      }
    }
    }
    await Promise.all(Array.from({length:Math.min(cards.length,3)},worker))
    if(batch!==listRevision) return
    $('attention').textContent=needed+(errors?'+':'')
    $('finished').textContent=finished+(errors?'+':'')
    $('checked').textContent=errors?errors+' unavailable · Counts are partial':'Updated '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  } catch {
    if(batch!==listRevision) return
    $('checked').textContent='Sepolia unavailable. Refresh to retry.'
    $('attention').textContent=$('finished').textContent='—'
    for(const card of cards){
      card.html=null
      card.info.textContent='Round details unavailable.'
    }
  }
}
bind('refreshList',()=>{
  $('checked').textContent='Checking Sepolia…'
  updateCards(visibleCards,++listRevision)
  status('')
})
function addressOf(value){
  if(!/^0x[0-9a-fA-F]{40}$/.test(value) || value===ethers.ZeroAddress) throw Error('Enter a valid nonzero Ethereum address.')
  return ethers.getAddress(value)
}
async function confirmed(tx){
  $('receipt').href=explorer+'tx/'+tx.hash
  $('receipt').hidden=false
  status('Waiting for Sepolia confirmation…')
  await tx.wait()
}
async function create(){
  const name=$('circleName').value.trim()
  if(name.length>32 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/u.test(name))
    throw Error('Choose a name up to 32 characters without formatting controls.')
  if($('others').value.length>2048) throw Error('Use at most 31 other addresses.')
  const group=[me,...$('others').value.trim().split(/[\s,]+/).filter(Boolean).map(addressOf)]
  if(group.length<2 || group.length>32 || new Set(group).size!==group.length)
    throw Error('Use 2–32 distinct members including yourself.')
  const input=$('amount').value.trim()
  if(!/^(?:\d{1,59}(?:\.\d{0,18})?|\.\d{1,18})$/.test(input))
    throw Error('Enter a decimal amount with up to 18 decimal places.')
  const amount=ethers.parseEther(input)
  if(amount<=0n || amount>ethers.MaxUint256/BigInt(group.length)) throw Error('Enter a positive amount within the contract limit.')
  const review=name?'Public, permanent circle name: '+name+'\n\n':''
  if(!confirm(review+'Deploy on Sepolia? Each member pays '+eth(amount)+' test ETH per round. The contract shuffles everyone once before contributions begin. Review the members below in input order:\n'+group.join('\n'))) return status('Deployment cancelled.')
  await check()
  status('Approve deployment in your wallet.')
  const c=await new ethers.ContractFactory(artifact.abi,artifact.bytecode,signer).deploy(group,amount,name)
  $('contract').value=c.target
  await confirmed(c.deploymentTransaction())
  $('circleName').value=''
  await openCircle(c.target)
}
async function verifiedCircle(address){
  const code=(await provider.getCode(address)).toLowerCase()
  const versions={current:artifact,v4:artifact.v4,v3:artifact.v3,v2:artifact.v2,legacy:artifact.legacy}
  const key=Object.keys(versions).find(k=>versions[k].runtime===code || artifact.previous[k]===code)
  if(!key)
    throw Error('This address does not match this version of Gather on Sepolia.')
  const abi=versions[key].abi
  const old=key==='current' && code===artifact.previous.current
  return new ethers.Contract(address,old?abi.filter(item=>item.name!=='paymentFlags'):abi,signer)
}
async function openCircle(value){
  await check()
  const address=addressOf(value.trim())
  const c=await verifiedCircle(address)
  if(!await c.member(me)) throw Error('Your wallet is not a member of this circle.')
  let name=savedName(address)
  if(c.interface.hasFunction('circleName')){
    try { name=(await c.circleName()).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/gu,'').trim() }
    catch { /* A label lookup must never block access to the circle. */ }
  }
  $('circleTitle').textContent=name || 'Circle '+shortAddress(address)
  $('contractInfo').open=false
  $('shortContract').textContent=shortAddress(address)
  $('fullContract').textContent=address
  $('eventsLink').href=explorer+'address/'+address+'#events'
  $('invite').textContent='Copy contract address'
  try {
    localStorage.setItem(key(),JSON.stringify([...new Set([address,...saved()])]))
    if(name) localStorage.setItem(nameKey(address),name)
  }
  catch { /* The contract can still be opened if browser storage is disabled. */ }
  tab('circles',false)
  circle=c
  $('home').hidden=true
  $('circle').hidden=false
  $('details').textContent='Reading this circle from Sepolia…'
  await refreshRound()
}
async function refreshRound(){
  const current=circle
  let timer
  try {
    await Promise.race([render(),new Promise((_,reject)=>{
      if(window.setTimeout) timer=window.setTimeout(()=>reject(Error('Sepolia did not respond in time.')),20000)
    })])
  } catch(error){
    if(current===circle){
      ++revision
      snapshot=null
      $('details').textContent='Round status unavailable. Check your wallet’s Sepolia connection, then use Refresh circle. Your contract address is still available below.'
    }
    throw error
  } finally { if(timer) window.clearTimeout(timer) }
}
let snapshot, polling=false, revision=0
async function syncCircle(){
  if(!circle || busy || polling || document.hidden || snapshot?.done) return
  polling=true
  try { await render(true) }
  catch { if(circle&&!busy) status('Could not update this round. Retrying automatically.') }
  finally { polling=false }
}
if(window.setInterval) window.setInterval(syncCircle,12000)
// Use a single denomination throughout a round. Keep arithmetic in wei.
function roundBoard({action,mode,schedule,id,group,mine,amount,count,deadline,paid,done,waiting,failed,expired,manual,legacy}){
  const size=group.length, index=Number(id)-1, remaining=size-Number(count)
  const full=remaining===0, closed=done||waiting, final=index===size-1
  const tiny=amount<100000000000000n
  const money=value=>tiny?ethers.formatUnits(value,9).replace(/\.0$/,'')+' Gwei':eth(value)+' test ETH'
  const pot=money(amount*BigInt(size))
  const due=new Date(Number(deadline)*1000)
  const date=due.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
  const time=due.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'})
  const member=i=>'Member '+(i+1)+(i===mine?' · You':'')
  const person=i=>`<div class="person"><span class="face f${i%4}" aria-hidden="true">${i===mine?'You':String(i+1).padStart(2,'0')}</span><div><b>${member(i)}</b>
    ${i===mine?'<span>Your account</span>':`<a href="${explorer}address/${group[i]}" target="_blank" rel="noopener noreferrer" title="${group[i]}">${shortAddress(group[i])} ↗</a>`}</div></div>`
  const title=done?'Circle complete':waiting?'Round '+index+' complete':failed?'Circle ended':full&&expired?'Payout ready':'Round '+id+' of '+size
  const badge=closed?'✓ Paid out':failed?(paid[mine]?'Refund due':'Ended'):paid[mine]?'✓ You paid':'Payment due'
  const missing=paid.findIndex(x=>!x)
  const lead=done?'All '+size+' payouts confirmed':waiting?'Round '+id+' is ready to start':failed?'Payment deadline missed':
    full?'All contributions received':remaining===1?'Waiting for '+(missing===mine?'your payment':member(missing)):remaining+' payments remaining'
  const guide=done?'Each member received '+pot+'.':waiting?'Any member can open the next 30-day window.':failed?'Only payments from this unfinished round can be refunded.':
    legacy?(full?(expired?'Release the pot to finish this round.':'The pot is still held until the deadline.'):'Release the pot after all payments and the deadline.'):
    (final?'The last payment completes the circle.':manual?'After payout, any member can start round '+(id+1n)+'.':'Round '+(id+1n)+' starts automatically after payout.')
  const buttonLabel=done?'':waiting?'Start round '+id+' →':failed?(paid[mine]?'Claim refund':''):expired?(final?'Release final payout':'Release pot & start round '+(id+1n)):paid[mine]?'':'Pay '+money(amount)
  const metric=(label,value,caption)=>`<div><span>${label}</span><b>${value}</b><span>${caption}</span></div>`
  const hero=`<section class="roundBoard">
    <div class="roundTop">
      <div><div class="roundMeta"><span class="flag ${!closed&&!paid[mine]?'amber':''}">${badge}</span>${mode}</div>
        <h1>${title}</h1><strong>${lead}</strong><p>${guide}</p>
        ${action?'<button id="send">'+buttonLabel+'</button>':''}
      </div>
      <div class="dial"><div><b>${closed?'✓':count+' / '+size}</b><span>${closed?'Paid out':failed?'Refunds left':'Members paid'}</span></div></div>
    </div>
    <div class="roundFacts">
      ${metric(closed?'Pot paid':failed?'Refunds held':'Collected',closed?pot:money(count*amount),closed?'Round '+index:failed?'Available to claim':'of '+pot)}
      ${metric('Per member',money(amount),size+' members')}
      ${closed?metric('Payouts sent',index+' of '+size,done?'All rounds finished':'Next round paused'):metric(expired?'Deadline passed':'Deadline',date,time)}
    </div>
    ${tiny?'<div class="unitNote">Sepolia test ETH · 1 Gwei = 0.000000001 ETH</div>':''}
  </section>`
  const last=index===0?'<p>No payouts yet.</p>':person(index-1)+'<p>Received '+pot+' in round '+index+'</p>'
  const next=done?'<p>There is no next round.</p>':failed?'<p>No further payouts.</p>':person(index)+'<p>'+pot+' scheduled for round '+id+'</p>'
  const summary=`<div class="turns">
    <article><small>${done?'Final recipient':'Last recipient'}</small>${last}</article>
    <article><small>${done||failed?'No next recipient':'Next recipient'}</small>${next}</article>
  </div>`
  const rows=group.map((a,i)=>{
    const past=i<index, current=i===index&&!failed
    const outcome=past?'✓ Received':failed?'Cancelled':current?'Next payout':'Upcoming'
    return `<div class="turnRow ${current?'current':''}"><span class="roundNo">Round ${i+1}</span>${person(i)}
      <strong class="tag ${past?'mint':current?'violet':''}">${outcome}</strong></div>`
  }).join('')
  const contributions=closed?'':`<section class="ledger"><h2>Round ${id} ${failed?'refunds':'contributions'}</h2>
    <p>${failed?count+' refunds outstanding':count+' of '+size+' paid · '+money(amount)+' each'}</p>
    ${group.map((a,i)=>`<div class="turnRow">${person(i)}<strong class="tag ${paid[i]&&!failed?'mint':paid[i]===failed?'gold':''}">${failed?(paid[i]?'Refund available':'No refund due'):(paid[i]?'✓ Paid':'Pending')}</strong></div>`).join('')}</section>`
  return hero+summary+contributions+`<section class="ledger"><h2>Payout schedule</h2>
    <p>${schedule} · Your turn is round ${mine+1} of ${size}</p>${rows}</section>`
}
async function render(background=false){
  const c=circle
  const request=++revision
  const legacy=c.interface.hasFunction('settle')
  const manual=c.interface.hasFunction('startNextRound')
  const schedule=c.interface.hasFunction('shuffledRotation')?'Shuffled at creation':'Original fixed order'
  const block=await provider.getBlock('latest')
  if(background && block.hash && snapshot?.contract===c && snapshot.blockHash===block.hash) return
  const at={blockTag:block.number}
  const [id,count,deadline]=await Promise.all([c.round(at),c.count(at),c.deadline(at)])
  const expired=deadline!==0n && BigInt(block.timestamp)>=deadline
  if(snapshot?.contract===c && snapshot.id===id && snapshot.count===count &&
      snapshot.deadline===deadline && snapshot.expired===expired){
    if(c===circle && request===revision) snapshot.blockHash=block.hash
    if(!background) status('Round is up to date.')
    return
  }
  const {group,amount}=await circleTerms(c,at)
  const index=Number(id)-1, mine=group.indexOf(me)
  const done=index>=group.length, waiting=manual && !done && deadline===0n
  // A paid-out round needs no contribution queries to show the start control.
  const paid=done||waiting?[]:count===0n?group.map(()=>false):
    c.interface.hasFunction('paymentFlags')?Array.from(await c.paymentFlags(at)):
    await Promise.all(group.map(async a=>await c.lastPaid(a,at)===id))
  if(c!==circle || request!==revision || (background && busy)) return
  const full=Number(count)===group.length, failed=!done&&expired&&!full
  const prior=snapshot?.contract===c?snapshot:null
  const motion=!prior?'enter':done||waiting?'paid':prior.id!==id||prior.deadline===0n?'start':'update'
  $('details').setAttribute('data-motion',motion)
  $('details').style.setProperty('--from-progress',(motion==='start'?0:prior?.progress??0)+'%')
  snapshot={contract:c,blockHash:block.hash,id,count,deadline,expired,done,progress:done||waiting?100:Number(count)*100/group.length}
  const mode=manual?'Manual start':legacy?'Deadline release':'Automatic start'
  const action=done?null:waiting?'startNextRound':failed?(paid[mine]?'refund':null):expired?'settle':paid[mine]?null:'contribute'
  $('details').innerHTML=roundBoard({action,mode,schedule,id,group,mine,amount,count,deadline,paid,done,waiting,failed,expired,manual,legacy})
  $('details').querySelector?.('.dial')?.style.setProperty('--progress',snapshot.progress+'%')
  $('home').hidden=true
  $('circle').hidden=false
  if(action) bind('send',async()=>{
    await check()
    if(await c.round()!==id) return render()
    status('Review the transaction in your wallet.')
    if(action==='startNextRound'){
      if(await c.deadline()!==0n) return render()
      await confirmed(await c.startNextRound(id))
    } else if(action==='contribute'){
      // Allow enough gas for settlement if another contribution lands first.
      await confirmed(legacy?await c.contribute({value:amount}):await c.contribute(id,{value:amount,gasLimit:300000n}))
    } else await confirmed(await c[action]())
    await render()
  })
  status('')
}
async function copy(value){ await navigator.clipboard.writeText(value); status('Address copied.') }
bind('login',login)
bind('mobileWallet',()=>{
  const ua=globalThis.navigator?.userAgent || ''
  const inMetaMask=/MetaMaskMobile/i.test(ua)
  if(inMetaMask) return login()
  // MetaMask's dapp deep link opens the hosted site in its mobile in-app browser.
  location.href='https://metamask.app.link/dapp/'+hostedUrl.replace(/^https?:\/\//,'')
})
bind('settingsLogin',async()=>{
  $('settings').close()
  welcomeTab(false)
  await login()
})
bind('logout',logout)
bind('create',create)
bind('open',()=>openCircle($('contract').value))
bind('back',home)
bind('copy',()=>copy(me))
bind('invite',async()=>{
  await copy(circle.target)
  $('invite').textContent='✓ Address copied'
  window.setTimeout(()=>$('invite').textContent='Copy contract address',2000)
})
bind('refresh',async()=>{ await balance(); status('Balance refreshed.') })
bind('refreshCircle',async()=>{ await check(); await refreshRound() })
$('startupWarning').hidden=true



