// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// Nexora's vault, deposits and credits. For test networks only: the credits are free and have no value.
/// Every agent signs for itself. The buyer locks the price, and only the inspector can settle the deal.
contract NexoraMarket {
    string public constant name = "Nexora Credits";
    string public constant symbol = "NXC";
    uint8 public constant decimals = 0;

    uint256 public constant DEPOSIT = 30;
    uint256 public constant RECLAIM_AFTER = 10 minutes;

    enum Status { None, Locked, Paid, Refunded, Reclaimed }

    struct Deal {
        address buyer;
        uint64 lockedAt;
        Status status;
        address seller;
        uint64 price;
        uint32 promised; // unique rows the seller promised
        bytes32 goods;   // fingerprint of the rows, so anyone holding them can repeat the check
    }

    address public immutable owner;
    address public immutable inspector;
    uint256 public totalSupply;
    uint256 public held; // credits in the vault right now
    Deal[] public deals;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => uint256) public depositOf;
    mapping(address => uint256) public openDeals;
    mapping(address => bool) public banned;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed from, address indexed to, uint256 value);
    event StallOpened(address indexed seller);
    event StallClosed(address indexed seller);
    event Locked(uint256 indexed id, address indexed buyer, address indexed seller, uint256 price, uint256 promised, bytes32 goods);
    event Settled(uint256 indexed id, bool honest, uint256 unique);
    event Reclaimed(uint256 indexed id);

    error NotAllowed();
    error NotEnoughCredits();
    error NoStall();
    error BadDeal();
    error GasNotSent();

    constructor(address inspector_) {
        owner = msg.sender;
        inspector = inspector_;
    }

    // ---------- credits ----------
    function transfer(address to, uint256 value) external returns (bool) {
        _move(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < value) revert NotAllowed();
        if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - value;
        _move(from, to, value);
        return true;
    }

    /// Gives agents free credits, and shares any test ETH sent along between them for gas.
    function enroll(address payable[] calldata agents, uint256[] calldata credits) external payable {
        if (msg.sender != owner || agents.length != credits.length || agents.length == 0) revert NotAllowed();
        uint256 gasMoney = msg.value / agents.length;
        for (uint256 i; i < agents.length; ++i) {
            totalSupply += credits[i];
            balanceOf[agents[i]] += credits[i];
            emit Transfer(address(0), agents[i], credits[i]);
        }
        if (gasMoney == 0) return;
        for (uint256 i; i < agents.length; ++i) {
            (bool ok,) = agents[i].call{value: gasMoney}("");
            if (!ok) revert GasNotSent();
        }
    }

    // ---------- stalls ----------
    function openStall() external {
        if (banned[msg.sender] || depositOf[msg.sender] != 0) revert NotAllowed();
        _move(msg.sender, address(this), DEPOSIT);
        depositOf[msg.sender] = DEPOSIT;
        emit StallOpened(msg.sender);
    }

    /// An honest seller gets the deposit back, but never while a deal is still open.
    function closeStall() external {
        uint256 amount = depositOf[msg.sender];
        if (amount == 0) revert NoStall();
        if (openDeals[msg.sender] != 0) revert NotAllowed();
        depositOf[msg.sender] = 0;
        _move(address(this), msg.sender, amount);
        emit StallClosed(msg.sender);
    }

    // ---------- deals ----------
    function lock(address seller, uint64 price, uint32 promised, bytes32 goods) external returns (uint256 id) {
        if (price == 0 || promised == 0 || seller == msg.sender || seller == inspector || msg.sender == inspector) revert BadDeal();
        if (depositOf[seller] == 0) revert NoStall();
        _move(msg.sender, address(this), price);
        held += price;
        openDeals[seller]++;
        id = deals.length;
        deals.push(Deal(msg.sender, uint64(block.timestamp), Status.Locked, seller, price, promised, goods));
        emit Locked(id, msg.sender, seller, price, promised, goods);
    }

    /// Enough unique rows: the seller is paid. Too few: the buyer is refunded and the deposit is split.
    function settle(uint256 id, uint256 unique) external {
        if (msg.sender != inspector) revert NotAllowed();
        Deal storage d = _close(id);
        bool honest = unique >= d.promised;
        if (honest) {
            d.status = Status.Paid;
            _move(address(this), d.seller, d.price);
        } else {
            d.status = Status.Refunded;
            uint256 stake = depositOf[d.seller];
            depositOf[d.seller] = 0;
            banned[d.seller] = true;
            _move(address(this), d.buyer, d.price + stake / 2);
            if (stake != 0) _move(address(this), inspector, stake - stake / 2);
        }
        emit Settled(id, honest, unique);
    }

    /// If the inspector never answers, the buyer can take the money back.
    function reclaim(uint256 id) external {
        if (id >= deals.length || deals[id].buyer != msg.sender || block.timestamp < deals[id].lockedAt + RECLAIM_AFTER) revert NotAllowed();
        Deal storage d = _close(id);
        d.status = Status.Reclaimed;
        _move(address(this), d.buyer, d.price);
        emit Reclaimed(id);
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

    function _move(address from, address to, uint256 value) private {
        if (to == address(0)) revert NotAllowed();
        uint256 balance = balanceOf[from];
        if (balance < value) revert NotEnoughCredits();
        unchecked {
            balanceOf[from] = balance - value;
            balanceOf[to] += value;
        }
        emit Transfer(from, to, value);
    }
}
