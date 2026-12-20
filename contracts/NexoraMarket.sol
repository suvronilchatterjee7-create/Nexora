// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// Nexora's vault and deposits, paid in test ETH. For test networks only: this contract has not been audited.
/// Every agent signs for itself. The buyer locks the price, and only the inspector can settle the deal.
contract NexoraMarket {
    uint256 public constant CREDIT = 100 gwei; // one credit in the market is 0.0000001 test ETH
    uint256 public constant DEPOSIT = 30;      // in credits
    uint256 public constant RECLAIM_AFTER = 10 minutes;

    enum Status { None, Locked, Paid, Refunded, Reclaimed }

    struct Deal {
        address buyer;
        uint64 lockedAt;
        Status status;
        address seller;
        uint64 price;    // in credits
        uint32 promised; // unique rows the seller promised
        bytes32 goods;   // fingerprint of the rows, so anyone holding them can repeat the check
    }

    address public immutable owner;
    address public immutable inspector;
    uint256 public held; // credits in the vault right now
    Deal[] public deals;

    mapping(address => uint256) public depositOf; // in credits
    mapping(address => uint256) public openDeals;
    mapping(address => bool) public banned;
    mapping(address => uint256) public owed; // wei that could not be delivered, waiting to be collected

    uint256 private busy = 1;

    event StallOpened(address indexed seller);
    event StallClosed(address indexed seller);
    event Locked(uint256 indexed id, address indexed buyer, address indexed seller, uint256 price, uint256 promised, bytes32 goods);
    event Settled(uint256 indexed id, bool honest, uint256 unique);
    event Reclaimed(uint256 indexed id);
    event Paid(address indexed to, uint256 amount);

    error NotAllowed();
    error WrongAmount();
    error NoStall();
    error BadDeal();

    modifier once() {
        if (busy != 1) revert NotAllowed();
        busy = 2;
        _;
        busy = 1;
    }

    constructor(address inspector_) {
        owner = msg.sender;
        inspector = inspector_;
    }

    /// Shares the test ETH sent along between several agents. The contract keeps none of it.
    function fund(address payable[] calldata agents, uint256[] calldata amounts) external payable once {
        if (agents.length == 0 || agents.length != amounts.length) revert NotAllowed();
        uint256 left = msg.value;
        for (uint256 i; i < agents.length; ++i) {
            if (amounts[i] > left) revert WrongAmount();
            left -= amounts[i];
            _pay(agents[i], amounts[i]);
        }
        if (left != 0) revert WrongAmount();
    }

    // ---------- stalls ----------
    function openStall() external payable {
        if (banned[msg.sender] || depositOf[msg.sender] != 0) revert NotAllowed();
        if (msg.value != DEPOSIT * CREDIT) revert WrongAmount();
        depositOf[msg.sender] = DEPOSIT;
        emit StallOpened(msg.sender);
    }

    /// An honest seller gets the deposit back, but never while a deal is still open.
    function closeStall() external once {
        uint256 amount = depositOf[msg.sender];
        if (amount == 0) revert NoStall();
        if (openDeals[msg.sender] != 0) revert NotAllowed();
        depositOf[msg.sender] = 0;
        emit StallClosed(msg.sender);
        _pay(msg.sender, amount * CREDIT);
    }

    // ---------- deals ----------
    function lock(address seller, uint64 price, uint32 promised, bytes32 goods) external payable returns (uint256 id) {
        if (price == 0 || promised == 0 || seller == msg.sender || seller == inspector || msg.sender == inspector) revert BadDeal();
        if (msg.value != uint256(price) * CREDIT) revert WrongAmount();
        if (depositOf[seller] == 0) revert NoStall();
        held += price;
        openDeals[seller]++;
        id = deals.length;
        deals.push(Deal(msg.sender, uint64(block.timestamp), Status.Locked, seller, price, promised, goods));
        emit Locked(id, msg.sender, seller, price, promised, goods);
    }

    /// Enough unique rows: the seller is paid. Too few: the buyer is refunded and the deposit is split.
    function settle(uint256 id, uint256 unique) external once {
        if (msg.sender != inspector) revert NotAllowed();
        Deal storage d = _close(id);
        bool honest = unique >= d.promised;
        emit Settled(id, honest, unique);
        if (honest) {
            d.status = Status.Paid;
            _pay(d.seller, uint256(d.price) * CREDIT);
        } else {
            d.status = Status.Refunded;
            uint256 stake = depositOf[d.seller];
            depositOf[d.seller] = 0;
            banned[d.seller] = true;
            _pay(d.buyer, (uint256(d.price) + stake / 2) * CREDIT);
            _pay(inspector, (stake - stake / 2) * CREDIT);
        }
    }

    /// If the inspector never answers, the buyer can take the money back.
    function reclaim(uint256 id) external once {
        if (id >= deals.length || deals[id].buyer != msg.sender || block.timestamp < deals[id].lockedAt + RECLAIM_AFTER) revert NotAllowed();
        Deal storage d = _close(id);
        d.status = Status.Reclaimed;
        emit Reclaimed(id);
        _pay(d.buyer, uint256(d.price) * CREDIT);
    }

    /// Collects a payment that could not be delivered the first time.
    function collect() external once {
        uint256 amount = owed[msg.sender];
        owed[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok || amount == 0) revert NotAllowed();
    }

    function dealCount() external view returns (uint256) {
        return deals.length;
    }

    function _close(uint256 id) private returns (Deal storage d) {
        if (id >= deals.length) revert BadDeal();
        d = deals[id];
        if (d.status != Status.Locked) revert BadDeal();
        held -= d.price;
        openDeals[d.seller]--;
    }

    /// A wallet that refuses a payment must not block everyone else, so its money waits in `owed`.
    function _pay(address to, uint256 amount) private {
        if (amount == 0) return;
        (bool ok,) = to.call{value: amount, gas: 30000}("");
        if (ok) emit Paid(to, amount);
        else owed[to] += amount;
    }
}
