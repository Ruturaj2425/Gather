# Gather | Ethereum Sepolia savings circles

Gather runs as a static wallet app. Each member signs in with their own externally owned test wallet. The server serves public files only. It has no private keys, accounts, payment endpoints or power to change time. This project is unaudited and intended exclusively for test ETH.

## Start
Use Node.js 22 and run the following from the project folder.

    npm ci
    npm test
    npm start

Open http://127.0.0.1:3030 in a browser with a Sepolia-capable Ethereum wallet. Use Ctrl+C to stop the server. npm run build produces a static dist folder for HTTPS hosting. Only publish the contents of dist. Alternatively, each participant can run the same project locally. Localhost links only work on the computer running the server.

## Create and share
1. Each member signs in and signs an origin-bound message. Use separate test wallets. Never enter private keys or seed phrases in Gather. Switching accounts or networks signs you out. Sign out and select the next account in your wallet to change users.
2. Copy your public wallet address and use the Google Cloud faucet link. Complete the provider's sign-in and eligibility checks yourself. Refresh the balance when the transfer confirms. Each member needs test ETH for contributions and gas. The creator also pays deployment gas.
3. The creator can add a public, permanent circle name of up to 32 characters. Leave it blank to use the contract address. All members can see the name. The creator enters the other 1–31 wallet addresses in any order. The contract shuffles the full roster at deployment using a Fisher–Yates shuffle seeded with the deployment block PREVRANDAO, contract address and roster. The resulting schedule is public before contributions start. Every member has one turn. A block proposer can influence the seed, and a creator can redeploy. This is a testnet-only rotation, with no guarantee against manipulation. Older contracts keep their existing order. Verify all addresses independently before approving deployment. The initial amount is 0.001 test ETH per person per round and can be edited before deployment.
4. After confirmation, copy the contract address. Share that address and the same app version with members. Other members sign in, paste the address into Open a circle and check the order. The app compares deployed runtime code with the bundled compiler output and checks membership. Keep the contract address and this build. Changes to compiler output may prevent opening old circles.
5. Round one opens at deployment. The last contribution pays the scheduled recipient automatically. After payout, any member can select Start round and confirm the transaction. The next 30-day countdown begins only when that transaction succeeds. No contributions are accepted during the pause. The circle finishes after everyone receives one payout. A missed deadline ends the circle and each contributor claims their current payment separately.

Settings opens from the sign-in header or the dashboard sidebar. Sign out ends the local Gather session. Select a different wallet account before signing in again to switch users. Existing deployments keep their original automatic or deadline-based rollover rules.

Open dashboards check for changes every 12 seconds while visible. Original contracts still require a separate release transaction after their deadline. The dashboard recognizes those contracts and exposes the release button when eligible. Existing rounds and funds cannot be migrated automatically.

## Scope
Wallet signatures establish a local session. Contract checks enforce payment permissions. Addresses, balances and transactions are public. Saved circle addresses are indexed by wallet in browser storage. Clearing browser data removes shortcuts only. Recover access using the contract address. No automation submits transactions. Past payouts cannot be clawed back if someone stops participating. A contract recipient rejecting ETH could block settlement. Use ordinary test wallets only.

## Verification
Use Node 22.13 or newer in the 22 series. A clean checkout can run `npm ci --ignore-scripts`, then `npm test` and `npm audit`. The regression workflow runs on pushes and pull requests. Keep the lockfile and overrides together. The tmp and zod overrides pin patched versions for the build and test tools.

The browser fetches a single paymentFlags array on new deployments. Existing deployments retain their own code and use lastPaid lookups. The compiled runtime data in contracts/previous-runtimes.json comes from the original public build at revision 29045c4. Preserve that file. Before changing compiler versions or Solidity again, archive the current ABI and runtime too, add the new compatibility entry and retest old circles.

## Monitoring and recovery

Run `npm run monitor` to check production. The hourly GitHub Actions health workflow requests only the public homepage and four static assets. It checks availability, build markers and response headers. Check the Actions tab and enable failure notifications for the repository. These probes never sign a message, send a payment or collect wallet addresses. For a release comparison, run `node monitor.js https://gather-sepolia.vercel.app --exact` from the exact release build.

If a health check fails, check the failing file, Vercel deployment status and the last known working URL. Retest from another network before rolling back. For UI failures, roll back the project in Vercel Deployments to a verified compatible release. Preserve the failing revision for reproduction. Recheck the public site and open an existing circle. The release before the paymentFlags change cannot open newer circles. For those, redeploy the last working build with paymentFlags support. Never redeploy a circle to recover a website.

Store each circle's public address separately. To recover after clearing browser data, sign in with the same member wallet, choose Open circle and paste its original address. A website rollback cannot undo blockchain transactions. For a pending transaction, check its receipt before deciding whether another action is needed.

## Test scope
npm test runs Solidity behavior tests and a wallet integration test against isolated Hardhat instances. The latter simulates the Sepolia chain ID and injected wallet calls without connecting to a public RPC. No public deployment or faucet transfer is included.

- Network information https://ethereum.org/en/developers/docs/networks/
- Faucet https://cloud.google.com/application/web3/faucet/ethereum/sepolia
- Explorer https://sepolia.etherscan.io/



