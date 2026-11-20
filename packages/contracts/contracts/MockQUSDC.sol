// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title MockQUSDC — TEST ONLY. NOT REAL QUSDC. NO VALUE.
/// @notice Six-decimal ERC-20 used exclusively on local networks and QIE Testnet (chain 1983).
///         Deployment scripts refuse to deploy this contract to QIE Mainnet (chain 1990).
contract MockQUSDC is ERC20, Ownable {
    /// @notice Maximum amount any address may self-mint per call through the public test faucet.
    uint256 public constant FAUCET_LIMIT = 10_000 * 1e6;

    /// @notice Human-readable warning surfaced to explorers and UIs.
    string public constant WARNING = "TEST TOKEN ONLY - not QUSDC, not redeemable, no value";

    error FaucetLimitExceeded(uint256 requested, uint256 limit);

    constructor(address initialOwner) ERC20("Mock QUSDC (TEST ONLY)", "mQUSDC") Ownable(initialOwner) {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Owner-only test minting (used to fund scripted test wallets).
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// @notice Public test faucet so independent Testnet buyers can obtain test balances.
    function faucet(uint256 amount) external {
        if (amount > FAUCET_LIMIT) revert FaucetLimitExceeded(amount, FAUCET_LIMIT);
        _mint(msg.sender, amount);
    }
}
