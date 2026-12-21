// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract Circle {
    address payable[] public members;
    mapping(address => bool) public member;
    mapping(address => uint256) public lastPaid;
    uint256 public amount;
    uint256 public round = 1;
    uint256 public deadline;
    uint256 public count;
    bool public cancelled;

    event Contribution(uint256 indexed roundId, address indexed sender);
    event Payout(uint256 indexed roundId, address indexed recipient, uint256 value);
    event RoundStarted(uint256 indexed roundId, address indexed starter, uint256 deadline);
    event Refund(uint256 indexed roundId, address indexed sender);

    string public circleName;

    constructor(address payable[] memory group, uint256 installment, string memory name) {
        require(bytes(name).length <= 96, "Name too long");
        circleName = name;
        require(block.chainid == 11155111 || block.chainid == 31337, "Test networks only");
        require(group.length <= 32 && group.length >= 2 && installment > 0, "Invalid terms");
        // Shuffle the full rotation before accepting contributions. Testnet only:
        // a proposer can influence this seed and a creator can redeploy.
        bytes32 seed = keccak256(abi.encode(block.prevrandao, address(this), group));
        for (uint256 n = group.length; n > 1; --n) {
            uint256 j = uint256(keccak256(abi.encode(seed, n))) % n;
            (group[n - 1], group[j]) = (group[j], group[n - 1]);
        }
        for (uint256 i; i < group.length; ++i) {
            address payable who = group[i];
            require(who != address(0) && !member[who], "Invalid member");
            member[who] = true;
            members.push(who);
        }
        amount = installment;
        _start();
    }

    function roster() external view returns (address payable[] memory) { return members; }
    // At most 32 entries. Fetch the payment flags in one read at a pinned block.
    function paymentFlags() external view returns (bool[] memory paid) {
        paid = new bool[](members.length);
        for (uint256 i; i < members.length; ++i) {
            paid[i] = lastPaid[members[i]] == round;
        }
    }
    function shuffledRotation() external pure returns (bool) { return true; }

    function startNextRound(uint256 expectedRound) external {
        require(member[msg.sender], "Members only");
        require(!cancelled && deadline == 0 && round <= members.length, "Not waiting");
        require(round == expectedRound, "Round changed");
        _start();
    }

    function _start() private {
        deadline = block.timestamp + 30 days;
        emit RoundStarted(round, msg.sender, deadline);
    }

    function contribute(uint256 expectedRound) external payable {
        uint256 id = round;
        require(!cancelled && id <= members.length && block.timestamp < deadline, "Closed");
        require(expectedRound == id, "Round changed");
        require(member[msg.sender] && lastPaid[msg.sender] != id, "Ineligible");
        require(msg.value == amount, "Wrong amount");
        lastPaid[msg.sender] = id;
        emit Contribution(id, msg.sender);
        if (++count == members.length) _settle();
    }

    // The last contribution and payout succeed or revert together.
    function _settle() private {
        uint256 id = round++;
        address payable recipient = members[id - 1];
        uint256 pot = count * amount;
        count = 0;
        // Reserve the next round number, but keep contributions closed until started.
        deadline = 0;
        emit Payout(id, recipient, pot);
        (bool ok,) = recipient.call{value: pot}("");
        require(ok, "Transfer failed");
    }

    function refund() external {
        require(deadline != 0 && block.timestamp >= deadline && round <= members.length, "Unavailable");
        require(count < members.length && lastPaid[msg.sender] == round, "No refund");
        cancelled = true;
        lastPaid[msg.sender] = 0;
        --count;
        emit Refund(round, msg.sender);
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        require(ok, "Refund failed");
    }
}

