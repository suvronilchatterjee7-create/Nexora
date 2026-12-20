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
2. **Lock.** The price goes into the vault, not to the seller.
3. **Check.** Myra, the inspector, counts every row of the data being sold.
4. **Settle.** Honest goods release the payment. Fake goods refund the buyer, and the seller loses a 30 credit deposit, which is split between the buyer and the inspector. The cheat is then thrown out.

You can test this yourself by dragging a cheat into the market and watching what happens.

## The website

### Landing page
A small market runs by itself as a demo. Visitors can drag in a cheat, bargain with a seller, hunt for the fake file and follow the money through a deal.

![Landing page with the live demo market](docs/screenshots/landing.png)

### Login
Users enter an email, name their agent and choose to buy or sell. The 3D agent wears the name as they type. After logging out, the same email brings back their agent and records.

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

## Run it yourself

You need a recent version of [Node.js](https://nodejs.org) and a browser with WebGL.

```bash
npm install
npm run dev
```

Then open <http://localhost:5174>. Once installed, the site also works without an internet connection.

```bash
npm test        # checks the market's rules
npm run build   # makes a production copy in dist/
node tools/evidence.mjs   # repeats the 1,000 simulated runs quoted in the deck
```

The tests check, among other things, that credits never appear or vanish, that prices respect both sides' limits, that a cheat is caught and the buyer refunded, and that a run never goes over its budget.

## How it is built

React, Vite, Three.js and jsPDF. Everything runs in the browser.

| Path | What it does |
|---|---|
| `src/NexoraEngine.tsx` | The market's rules (agents, haggling, vault, inspection) and the 3D scene |
| `src/NexoraApp.tsx` | The market page: buyer view, seller dashboard and receipt |
| `src/LoginPage.tsx`, `src/BankPanel.tsx` | Login and the user's bank |
| `src/LiveMarket.tsx`, `src/HaggleGame.tsx`, `src/FakeFinder.tsx`, `src/MoneyPath.tsx` | The interactive parts of the landing page |
| `site/` | Page routing, saved accounts and the PDF report |
| `test/` | Tests for the market's rules |
| `tools/evidence.mjs` | Repeats the tests behind slide 4 of the deck |
| `docs/` | Deck, video and screenshots |

## What works today, and what does not yet

This is a working prototype of the market, but it is a **simulation**:

- The agents follow written rules. They do not use a language model yet.
- The vault, wallets and credits live in the browser. There is no blockchain or testnet yet, and the credits are pretend.
- Login has no password. Emails and records are saved only in the browser being used, so they are remembered but not protected.

Planned next: a language model that suggests offers within set limits, and smart contracts on a testnet that take over the vault, deposits and records. The deck describes that design.

## Declarations

- **Earlier work:** the market rules and the 3D scene began in our own practice prototype, made on 15 and 16 December 2026 for Round 1. The website in this repository was built on 20 December 2026 and extends them.
- **AI assistance:** Claude Code was used to design, write and test the code.
- **Open-source libraries:** React, Vite, Three.js and jsPDF, plus the Bricolage Grotesque and Hanken Grotesk fonts from Fontsource.
