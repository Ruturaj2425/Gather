const fs = require('node:fs')
const solc = require('solc')
const input = {
  language: 'Solidity',
  sources: {Circle: {}},
  settings: {evmVersion:'cancun',outputSelection: {'*': {'*': ['abi','evm.bytecode','evm.deployedBytecode']}}}
}
function compile(filename){
  input.sources.Circle.content=fs.readFileSync(filename,'utf8')
  const result = JSON.parse(solc.compile(JSON.stringify(input)))
  if (!result.contracts) throw Error(JSON.stringify(result.errors))
  return result.contracts.Circle.Circle
}
module.exports = compile('contracts/Circle.sol')
module.exports.legacy = compile('contracts/CircleV1.sol.txt')
module.exports.v2 = compile('contracts/CircleV2.sol.txt')
module.exports.v3 = compile('contracts/CircleV3.sol.txt')
module.exports.v4 = compile('contracts/CircleV4.sol.txt')
