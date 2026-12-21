module.exports = {
  solidity: "0.8.39",
  networks: {test:{type:'edr-simulated',chainId:process.env.ORBIT_WALLET_TEST==='1'?11155111:31337}}
}
