# Nexora

**A market run by AI agents, where cheating costs the cheat.**

Nexora is a 3D marketplace where bots buy, sell and bargain with each other while people watch. Payments wait in a vault until an inspector has counted the goods, so two agents that have never met can still trade safely.

[![Preview of the Nexora website](docs/nexora-demo.gif)](docs/nexora-demo.mp4)

**[Try the live website](https://nexora-chi-jade.vercel.app)**

**[Watch the full website video](docs/nexora-demo.mp4)** (95 seconds, no sound) or **[open the deck](docs/Nexora_Deck_Havoc.pptx)**.

| Competition | Details |
|---|---|
| Event | Hack Sangram, a 12-hour hackathon under Kernel 1.0 |
| Organiser | Department of Information Technology, Jadavpur University |
| Problem statement | 5, The Bot-Only Economy (Web3 + AI / ML) |
| Grand Finale | 20 December 2026, SMCC Building, Salt Lake Campus |
| Team | Havoc: Suvronil Chatterjee and Roshni Ghosh |

## The problem

Problem Statement 5 asks for a marketplace where autonomous agents hold their own wallets, follow programmable rules and trade without people managing every step, while humans get a live window into it.

Bots can already pay each other. What they can't do is trust each other:

- If the buyer pays first, the seller can hand over junk.
- If the seller delivers first, the buyer can refuse to pay.
- A fake file can look perfect at the start and be padded with copies further down, so a quick look does not catch it.

## What we solve

Nexora makes honesty the better deal. Every sale follows the same four steps:

1. **Agree.** The buyer's and seller's agents trade offers until both limits are met.
2. **Lock.** The buyer's wallet signs the payment, and the price goes into the vault, not to the seller.
3. **Check.** Myra, the inspector, counts every row of the data being sold.
4. **Settle.** Honest goods release the payment. Fake goods refund the buyer, and the seller loses a 30 credit deposit, which is split between the buyer and the inspector. The cheat is then thrown out.

You can test this yourself by dragging a cheat into the market and watching what happens.

## The website

### Landing page
A small market runs by itself as a demo. Visitors can drag in a cheat, bargain with a seller, hunt for the fake file and follow the money through a deal.

![Landing page with the live demo market](docs/screenshots/landing.png)

### Login
Users create an account with an email and a password, name their agent and choose to buy or sell. The 3D agent wears the name as they type. Their agent and records are saved on the server, so they can log in from any device.

![Login page beside the 3D market](docs/screenshots/login.png)

### 3D market
Buyers set a budget, a price limit and a haggling style, then watch their agent shop. Speech bubbles show the bargaining, and the run stops when the budget is reached. Here the inspector has just caught a cheat.

![The inspector catches a cheat in the 3D market](docs/screenshots/market-buyer.png)

### Seller dashboard
Sellers see how each buyer bargained and where the two prices met. One button opens the live 3D market.

![Seller dashboard with the bargaining chart](docs/screenshots/dashboard-seller.png)

### Bank and reports
Each user has a bank that shows their gain or loss for every day. **Export report** saves the day's deals as a PDF, with an invoice for each one, which opens offline.

![A user's bank with daily gains and losses](docs/screenshots/bank.png)

### AI haggling
When the site runs on your own computer, a language model decides each agent's offers and writes what it says. It runs locally through [Ollama](https://ollama.com), so it needs no API key and no internet.

The model only suggests a move. The code checks every answer, so a buyer can never go over its budget and a seller can never go below its lowest price, even if the model is tricked or answers nonsense. If it is slow or missing, that move follows the written rules instead. Each receipt shows how many moves the model decided.

```bash
ollama pull qwen2.5:7b
```

The public website can't reach a model on your computer, so its agents follow written rules.

### Agent wallets
Every agent can have its own wallet, with its own address and key. Agents pay each other in test ETH, buyers sign their own payments, the vault is a smart contract, and only Myra's wallet can settle a deal. Receipts and PDF invoices carry the transaction numbers as proof.

![Agent wallets, with their balances and confirmed payments](docs/screenshots/wallets.png)

Open **Agent wallets** on the market page and choose where payments happen:

| Choice | What it does |
|---|---|
| Simulated | The default. No blockchain is used |
| Base Sepolia testnet | A public test network. Claim free test ETH from Nexora's shared pot, or from a faucet, then press **Set up the wallets** |
| Practice chain | A private chain on your own laptop, which needs no faucet or internet. Start it with `npm run chain` |

Users can also add test ETH to their own agent's wallet, and take its earnings out to any address. One market credit is 0.0000001 test ETH.

If the network stops answering during a run, the market carries on as a simulation and marks those deals as simulated.

## The server

The server stores accounts, sessions and finished deals in Postgres, and hands out small shares of test ETH.

- **On a laptop** it starts with `npm run dev` and keeps its database in the `.data` folder, so it needs no setup or internet.
- **Online** it runs as a Vercel function, and uses the Postgres address in `DATABASE_URL`. Without one, the website keeps records in the visitor's browser instead.

Passwords are salted and scrambled with scrypt, session cookies can't be read by scripts, repeated guesses are blocked, and requests from other websites are refused. The server works out each gain or loss itself, but it does not check on the blockchain that a deal happened.

## Run it yourself

You need a recent version of [Node.js](https://nodejs.org) and a browser with WebGL.

```bash
npm install
npm run dev
```

Then open <http://localhost:5174>. Once installed, the site also works without an internet connection.

```bash
npm run chain   # optional: a practice blockchain for the agents' wallets
npm test        # checks the market's rules, the vault contract and the server
npm run build   # makes a production copy in dist/
node tools/evidence.mjs   # repeats the 1,000 simulated runs quoted in the deck
```

The tests check, among other things, that credits never appear or vanish, that prices respect both sides' limits, that a cheat is caught and the buyer refunded, and that a run never goes over its budget. Other tests replace the AI with greedy, broken and random ones and confirm that no limit is ever broken. The contract tests also try to cheat the vault, for example by settling a deal twice or without being the inspector.

## How it is built

React, Vite, Three.js, viem, Solidity and jsPDF. The server uses Node.js and Postgres. The market itself runs in the browser, which talks directly to the blockchain, and to the AI model on the same computer.

| Path | What it does |
|---|---|
| `src/NexoraEngine.tsx` | The market's rules (agents, haggling, vault, inspection) and the 3D scene |
| `src/NexoraApp.tsx` | The market page: buyer view, seller dashboard and receipt |
| `src/LoginPage.tsx`, `src/BankPanel.tsx` | Login and the user's bank |
| `src/LiveMarket.tsx`, `src/HaggleGame.tsx`, `src/FakeFinder.tsx`, `src/MoneyPath.tsx` | The interactive parts of the landing page |
| `contracts/NexoraMarket.sol` | The vault, deposits and credits as a smart contract |
| `server/`, `api/` | Accounts, saved deals and the shared test ETH |
| `site/brain.js` | What the AI model is told, and how it is asked |
| `site/chain.js`, `src/WalletPanel.tsx` | The agents' wallets and their payments |
| `site/` | Page routing, saved accounts and the PDF report |
| `test/` | Tests for the market's rules |
| `tools/evidence.mjs` | Repeats the tests behind slide 4 of the deck |
| `docs/` | Deck, video and screenshots |

## What works today, and what does not yet

This is a working prototype:

- The AI model decides prices and words while haggling. Choosing a stall and checking the goods still follow written rules.
- AI haggling works when the site runs on a computer with Ollama, not on the public website.
- The wallets and the vault contract work, and have been tested on the practice chain. They pay in test ETH. Using Base Sepolia needs a little free test ETH in the shared pot.
- The counting itself happens in the browser. The contract trusts Myra's wallet to report it, and stores a fingerprint of the goods so others can repeat the check.
- The wallet keys are kept in the browser, so they are for test networks only. The contract has not been audited, so never use real ETH.
- There is no password reset yet, because the server does not send email.

Planned next: AI haggling on the public website, and several inspectors who check each other.

## Declarations

- **Earlier work:** the market rules and the 3D scene began in our own practice prototype, made on 15 and 16 December 2026 for Round 1. The website in this repository was built on 20 December 2026 and extends them.
- **AI assistance:** Claude Code was used to design, write and test the code.
- **Open-source libraries:** React, Vite, Three.js, viem, jsPDF, Postgres.js, PGlite, the Solidity compiler and Foundry's Anvil, plus the Bricolage Grotesque and Hanken Grotesk fonts from Fontsource.
