// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// Test-only adversarial ERC-20 implementations. Never deployed outside local tests.

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev Plain ERC-20 with configurable decimals (e.g. 18) to prove arithmetic is decimals-agnostic.
contract DecimalsToken is ERC20 {
    uint8 private immutable _dec;

    constructor(uint8 dec_) ERC20("Decimals Token", "DEC") {
        _dec = dec_;
    }

    function decimals() public view override returns (uint8) {
        return _dec;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev Charges a 1% fee on every transfer (burned). COTALLY must reject deposits through this token.
contract FeeOnTransferToken is ERC20 {
    constructor() ERC20("Fee Token", "FEE") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0), fee);
            super._update(from, to, value - fee);
        } else {
            super._update(from, to, value);
        }
    }
}

/// @dev Returns false instead of reverting when `failTransfers` is set. SafeERC20 must treat this as failure.
contract FalseReturnToken is ERC20 {
    bool public failTransfers;

    constructor() ERC20("False Token", "FALSE") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setFail(bool v) external {
        failTransfers = v;
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        if (failTransfers) return false;
        return super.transfer(to, value);
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        if (failTransfers) return false;
        return super.transferFrom(from, to, value);
    }
}

/// @dev Simulates an issuer pause / freeze: transfers revert while paused.
contract PausableMockToken is ERC20 {
    bool public paused;

    error TokenPaused();

    constructor() ERC20("Pausable Token", "PAUSE") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setPaused(bool v) external {
        paused = v;
    }

    function _update(address from, address to, uint256 value) internal override {
        if (paused) revert TokenPaused();
        super._update(from, to, value);
    }
}

/// @dev USDT-style token whose transfer/transferFrom return no value. SafeERC20 must support it.
contract NoReturnToken {
    string public constant name = "No Return Token";
    string public constant symbol = "NORET";
    uint8 public constant decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
    }

    function approve(address spender, uint256 amount) external {
        allowance[msg.sender][spender] = amount;
    }

    function transfer(address to, uint256 amount) external {
        require(balanceOf[msg.sender] >= amount, "bal");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
    }

    function transferFrom(address from, address to, uint256 amount) external {
        require(balanceOf[from] >= amount, "bal");
        require(allowance[from][msg.sender] >= amount, "allow");
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
    }
}

interface ICotallyLike {
    function claimRebate(uint256 orderId) external;
    function claimRefund(uint256 orderId) external;
    function claimMerchantProceeds(uint256 orderId) external;
    function joinOrder(uint256 orderId, uint32 units) external;
}

/// @dev Token that calls back into COTALLY during transfers (ERC-777-like hook) to attempt reentrancy.
contract ReentrantToken is ERC20 {
    enum Mode {
        NONE,
        REBATE,
        REFUND,
        MERCHANT,
        JOIN
    }

    ICotallyLike public target;
    Mode public mode;
    uint256 public orderId;
    bool public reentryAttempted;
    bool public reentrySucceeded;
    bytes public lastRevertData;

    constructor() ERC20("Reentrant Token", "REENT") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function arm(ICotallyLike target_, Mode mode_, uint256 orderId_) external {
        target = target_;
        mode = mode_;
        orderId = orderId_;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        Mode m = mode;
        if (m == Mode.NONE || address(target) == address(0)) return;
        if (from != address(target) && to != address(target)) return;
        mode = Mode.NONE; // single attempt
        reentryAttempted = true;
        bytes memory data;
        if (m == Mode.REBATE) data = abi.encodeCall(ICotallyLike.claimRebate, (orderId));
        else if (m == Mode.REFUND) data = abi.encodeCall(ICotallyLike.claimRefund, (orderId));
        else if (m == Mode.MERCHANT) data = abi.encodeCall(ICotallyLike.claimMerchantProceeds, (orderId));
        else data = abi.encodeCall(ICotallyLike.joinOrder, (orderId, 1));
        (bool ok, bytes memory ret) = address(target).call(data);
        reentrySucceeded = ok;
        lastRevertData = ret;
    }
}

/// @dev Models an issuer with a privileged burn (like QUSDC's VAULT_ROLE): anyone may burn from any address.
contract IssuerBurnToken is ERC20 {
    constructor() ERC20("Issuer Burn Token", "IBT") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function burnFrom(address from, uint256 amount) external {
        _burn(from, amount);
    }
}
