module.exports = {
  solidity: "0.8.28",
  networks: {hardhat:{chainId:process.env.ORBIT_WALLET_TEST==='1'?11155111:31337}}
}
