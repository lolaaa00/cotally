// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title CotallyOrders
/// @notice Merchant-committed group purchase offers with quantity-triggered uniform pricing and
///         pull-based settlement. One immutable payment token per deployment. No owner, no upgrade,
///         no fees, no administrative withdrawal.
/// @dev    Exposure limits (immutable, set at deployment): every order's maximum potential deposits
///         (baseUnitPrice × maxUnits) are capped, and so is the total outstanding liability across all
///         orders. New deposits are refused while the contract's token balance is below its recorded
///         liabilities (e.g. after a privileged token burn). These limits reduce how much value is exposed
///         to the payment token's issuer controls; they cannot restore burned tokens, and during a deficit
///         claims are paid first-come, first-served until the balance runs out.
/// @dev    Financial entitlements only. Acceptance of an order is NOT evidence that any product or
///         service was delivered.
///
///         Lifecycle (derived, see `getOrderStatus`):
///           closed := block.timestamp >= fundingDeadline || totalUnits == maxUnits
///           cancelled                                   -> CANCELLED
///           accepted                                    -> ACCEPTED
///           !closed                                     -> OPEN
///           closed && totalUnits <  minUnits            -> FAILED_MINIMUM
///           closed && totalUnits >= minUnits && now <  acceptanceDeadline -> AWAITING_ACCEPTANCE
///           closed && totalUnits >= minUnits && now >= acceptanceDeadline -> FAILED_ACCEPTANCE
///
///         Outgoing transfers happen only in `claimMerchantProceeds`, `claimRebate` and `claimRefund`.
contract CotallyOrders is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ------------------------------------------------------------------------------------------
    // Bounds (see docs/architecture/CONTRACT.md for justification and tests in test/)
    // ------------------------------------------------------------------------------------------

    /// @notice Maximum number of discount tiers per order.
    uint256 public constant MAX_TIERS = 8;
    /// @notice Maximum number of units an order may offer.
    uint32 public constant MAX_UNITS = 10_000;
    /// @notice Upper bound on the base unit price, in token base units (1e12 tokens at 6 decimals).
    uint128 public constant MAX_UNIT_PRICE = 1e18;
    /// @notice Minimum time between creation and funding deadline.
    uint64 public constant MIN_FUNDING_WINDOW = 60;
    /// @notice Maximum time between creation and funding deadline.
    uint64 public constant MAX_FUNDING_WINDOW = 30 days;
    /// @notice Minimum gap between funding deadline and acceptance deadline.
    uint64 public constant MIN_ACCEPTANCE_WINDOW = 60;
    /// @notice Maximum gap between funding deadline and acceptance deadline.
    uint64 public constant MAX_ACCEPTANCE_WINDOW = 7 days;

    // ------------------------------------------------------------------------------------------
    // Types
    // ------------------------------------------------------------------------------------------

    enum OrderStatus {
        OPEN,
        AWAITING_ACCEPTANCE,
        ACCEPTED,
        FAILED_MINIMUM,
        FAILED_ACCEPTANCE,
        CANCELLED
    }

    struct Tier {
        uint32 thresholdUnits;
        uint128 pricePerUnit;
    }

    struct CreateOrderParams {
        address payoutRecipient;
        bytes32 offerHash;
        uint128 baseUnitPrice;
        uint32 minUnits;
        uint32 maxUnits;
        uint64 fundingDeadline;
        uint64 acceptanceDeadline;
    }

    struct Order {
        // slot 0
        address merchant;
        uint64 fundingDeadline;
        uint32 minUnits;
        // slot 1
        address payoutRecipient;
        uint64 acceptanceDeadline;
        uint32 maxUnits;
        // slot 2
        bytes32 offerHash;
        // slot 3
        uint128 baseUnitPrice;
        uint128 clearingPrice; // 0 until accepted
        // slot 4
        uint32 totalUnits;
        uint8 tierCount;
        bool accepted;
        bool cancelled;
        bool merchantClaimed;
        uint64 createdAt;
        // slot 5
        uint256 totalDeposits; // credited deposits (exact amounts received)
        // slot 6
        uint256 merchantEntitlement; // fixed on acceptance
        // slot 7
        uint256 totalWithdrawn; // merchant proceeds + rebates + refunds paid out of this order
    }

    struct BuyerPosition {
        uint32 units;
        bool rebateClaimed;
        bool refundClaimed;
        uint256 deposited;
    }

    // ------------------------------------------------------------------------------------------
    // Storage
    // ------------------------------------------------------------------------------------------

    /// @notice The only token this deployment accepts. Immutable.
    IERC20 public immutable paymentToken;

    /// @notice Largest allowed `baseUnitPrice × maxUnits` for any single order, in token base units.
    uint256 public immutable maxOrderDeposit;

    /// @notice Largest allowed `totalLiabilities` after any deposit, in token base units.
    uint256 public immutable maxTotalLiabilities;

    /// @notice Number of orders created; order IDs are 1..orderCount.
    uint256 public orderCount;

    /// @notice Sum of all outstanding (unclaimed) financial entitlements across every order.
    /// @dev    Invariant: paymentToken.balanceOf(this) >= totalLiabilities (surplus = unsolicited transfers).
    uint256 public totalLiabilities;

    mapping(uint256 orderId => Order) private _orders;
    mapping(uint256 orderId => mapping(uint256 index => Tier)) private _tiers;
    mapping(uint256 orderId => mapping(address buyer => BuyerPosition)) private _positions;

    // ------------------------------------------------------------------------------------------
    // Events
    // ------------------------------------------------------------------------------------------

    event OrderCreated(
        uint256 indexed orderId,
        address indexed merchant,
        address indexed payoutRecipient,
        bytes32 offerHash,
        uint128 baseUnitPrice,
        uint32 minUnits,
        uint32 maxUnits,
        uint64 fundingDeadline,
        uint64 acceptanceDeadline,
        Tier[] tiers
    );

    event OrderJoined(
        uint256 indexed orderId,
        address indexed buyer,
        uint32 units,
        uint256 amount,
        uint32 buyerTotalUnits,
        uint32 orderTotalUnits
    );

    event OrderAccepted(
        uint256 indexed orderId,
        address indexed merchant,
        uint32 totalUnits,
        uint128 clearingPrice,
        uint256 merchantEntitlement,
        uint256 totalRebates
    );

    event MerchantProceedsClaimed(
        uint256 indexed orderId, address indexed payoutRecipient, address indexed caller, uint256 amount
    );

    event RebateClaimed(uint256 indexed orderId, address indexed buyer, uint256 amount);

    event RefundClaimed(uint256 indexed orderId, address indexed buyer, uint256 amount);

    event OrderCancelled(uint256 indexed orderId, address indexed merchant);

    // ------------------------------------------------------------------------------------------
    // Errors
    // ------------------------------------------------------------------------------------------

    error InvalidPaymentToken();
    error InvalidPayoutRecipient();
    error InvalidOfferHash();
    error InvalidBasePrice();
    error InvalidUnitBounds();
    error InvalidTierCount();
    error InvalidTierThreshold(uint256 index);
    error InvalidTierPrice(uint256 index);
    error InvalidFundingDeadline();
    error InvalidAcceptanceDeadline();
    error OrderNotFound(uint256 orderId);
    error InvalidStatus(uint256 orderId, OrderStatus status);
    error InvalidUnits();
    error ExceedsCapacity(uint32 requested, uint32 remaining);
    error UnsupportedTokenBehaviour(uint256 expected, uint256 received);
    error NotMerchant();
    error AlreadyContributed();
    error AlreadyClaimed();
    error NoPosition();
    error NothingToClaim();
    error InvalidExposureCaps();
    error OrderDepositCapExceeded(uint256 potentialDeposits, uint256 cap);
    error LiabilityCapExceeded(uint256 liabilitiesAfter, uint256 cap);
    error PoolInsolvent(uint256 balance, uint256 liabilities);

    // ------------------------------------------------------------------------------------------
    // Constructor
    // ------------------------------------------------------------------------------------------

    /// @param token                The only accepted payment token.
    /// @param maxOrderDeposit_     Cap on any order's potential deposits (baseUnitPrice × maxUnits).
    /// @param maxTotalLiabilities_ Cap on total outstanding liabilities; must be at least `maxOrderDeposit_`.
    constructor(IERC20 token, uint256 maxOrderDeposit_, uint256 maxTotalLiabilities_) {
        if (address(token) == address(0) || address(token).code.length == 0) revert InvalidPaymentToken();
        if (maxOrderDeposit_ == 0 || maxTotalLiabilities_ < maxOrderDeposit_) revert InvalidExposureCaps();
        paymentToken = token;
        maxOrderDeposit = maxOrderDeposit_;
        maxTotalLiabilities = maxTotalLiabilities_;
    }

    // ------------------------------------------------------------------------------------------
    // Merchant actions
    // ------------------------------------------------------------------------------------------

    /// @notice Publish an immutable offer. No tokens move.
    /// @param p     Offer terms. `msg.sender` becomes the merchant.
    /// @param tiers Strictly increasing thresholds within [minUnits, maxUnits] with strictly decreasing
    ///              positive prices, all below `baseUnitPrice`.
    function createOrder(CreateOrderParams calldata p, Tier[] calldata tiers) external returns (uint256 orderId) {
        _validateCreate(p, tiers);

        orderId = ++orderCount;
        Order storage o = _orders[orderId];
        o.merchant = msg.sender;
        o.payoutRecipient = p.payoutRecipient;
        o.offerHash = p.offerHash;
        o.baseUnitPrice = p.baseUnitPrice;
        o.minUnits = p.minUnits;
        o.maxUnits = p.maxUnits;
        o.fundingDeadline = p.fundingDeadline;
        o.acceptanceDeadline = p.acceptanceDeadline;
        o.tierCount = uint8(tiers.length);
        o.createdAt = uint64(block.timestamp);

        for (uint256 i = 0; i < tiers.length; ++i) {
            _tiers[orderId][i] = tiers[i];
        }

        emit OrderCreated(
            orderId,
            msg.sender,
            p.payoutRecipient,
            p.offerHash,
            p.baseUnitPrice,
            p.minUnits,
            p.maxUnits,
            p.fundingDeadline,
            p.acceptanceDeadline,
            tiers
        );
    }

    /// @notice Accept an eligible order once funding has closed (deadline or sold out) and before the
    ///         acceptance deadline. Fixes the uniform clearing price. Does not transfer tokens.
    function acceptOrder(uint256 orderId) external {
        Order storage o = _existing(orderId);
        if (msg.sender != o.merchant) revert NotMerchant();
        OrderStatus s = _status(o);
        if (s != OrderStatus.AWAITING_ACCEPTANCE) revert InvalidStatus(orderId, s);

        uint128 price = _priceAt(orderId, o.tierCount, o.baseUnitPrice, o.totalUnits);
        uint256 entitlement = uint256(o.totalUnits) * uint256(price);

        o.accepted = true;
        o.clearingPrice = price;
        o.merchantEntitlement = entitlement;

        // totalDeposits == entitlement + Σ rebates, because every buyer deposited base × units.
        emit OrderAccepted(orderId, o.merchant, o.totalUnits, price, entitlement, o.totalDeposits - entitlement);
    }

    /// @notice Cancel an open order that has received no contributions. Irreversible.
    function cancelOrder(uint256 orderId) external {
        Order storage o = _existing(orderId);
        if (msg.sender != o.merchant) revert NotMerchant();
        OrderStatus s = _status(o);
        if (s != OrderStatus.OPEN) revert InvalidStatus(orderId, s);
        if (o.totalUnits != 0) revert AlreadyContributed();
        o.cancelled = true;
        emit OrderCancelled(orderId, msg.sender);
    }

    /// @notice Pay an accepted order's merchant entitlement to its immutable payout recipient.
    /// @dev    Callable by anyone so proceeds cannot be stranded if the merchant key is lost; funds can only
    ///         ever go to `payoutRecipient`.
    function claimMerchantProceeds(uint256 orderId) external nonReentrant {
        Order storage o = _existing(orderId);
        if (!o.accepted) revert InvalidStatus(orderId, _status(o));
        if (o.merchantClaimed) revert AlreadyClaimed();

        uint256 amount = o.merchantEntitlement;
        o.merchantClaimed = true;
        o.totalWithdrawn += amount;
        totalLiabilities -= amount;

        emit MerchantProceedsClaimed(orderId, o.payoutRecipient, msg.sender, amount);
        paymentToken.safeTransfer(o.payoutRecipient, amount);
    }

    // ------------------------------------------------------------------------------------------
    // Buyer actions
    // ------------------------------------------------------------------------------------------

    /// @notice Reserve `units` by depositing `units × baseUnitPrice`. Requires prior ERC-20 approval.
    function joinOrder(uint256 orderId, uint32 units) external nonReentrant {
        Order storage o = _existing(orderId);
        OrderStatus s = _status(o);
        if (s != OrderStatus.OPEN) revert InvalidStatus(orderId, s);
        if (units == 0) revert InvalidUnits();
        uint32 remaining = o.maxUnits - o.totalUnits;
        if (units > remaining) revert ExceedsCapacity(units, remaining);

        uint256 amount = uint256(units) * uint256(o.baseUnitPrice);

        // Exposure controls: refuse new money into a pool that is already short, and keep total
        // outstanding liabilities within the deployment cap.
        uint256 beforeBal = paymentToken.balanceOf(address(this));
        if (beforeBal < totalLiabilities) revert PoolInsolvent(beforeBal, totalLiabilities);
        uint256 liabilitiesAfter = totalLiabilities + amount;
        if (liabilitiesAfter > maxTotalLiabilities) revert LiabilityCapExceeded(liabilitiesAfter, maxTotalLiabilities);

        // Balance-delta check rejects fee-on-transfer / deflationary behaviour. State is written only after
        // the exact amount is confirmed received; nonReentrant prevents re-entry during the transfer.
        paymentToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = paymentToken.balanceOf(address(this)) - beforeBal;
        if (received != amount) revert UnsupportedTokenBehaviour(amount, received);

        BuyerPosition storage pos = _positions[orderId][msg.sender];
        pos.units += units;
        pos.deposited += amount;
        o.totalUnits += units;
        o.totalDeposits += amount;
        totalLiabilities += amount;

        emit OrderJoined(orderId, msg.sender, units, amount, pos.units, o.totalUnits);
    }

    /// @notice Withdraw the caller's rebate from an accepted order: units × (base − clearing).
    /// @dev    A zero rebate (no tier reached) is not claimable and reverts with NothingToClaim.
    function claimRebate(uint256 orderId) external nonReentrant {
        Order storage o = _existing(orderId);
        if (!o.accepted) revert InvalidStatus(orderId, _status(o));
        BuyerPosition storage pos = _positions[orderId][msg.sender];
        if (pos.units == 0) revert NoPosition();
        if (pos.rebateClaimed) revert AlreadyClaimed();

        uint256 amount = _rebateOf(o, pos);
        if (amount == 0) revert NothingToClaim();

        pos.rebateClaimed = true;
        o.totalWithdrawn += amount;
        totalLiabilities -= amount;

        emit RebateClaimed(orderId, msg.sender, amount);
        paymentToken.safeTransfer(msg.sender, amount);
    }

    /// @notice Withdraw the caller's full deposit from a failed order (minimum missed, or merchant did not
    ///         accept in time). No merchant, API or administrator involvement.
    function claimRefund(uint256 orderId) external nonReentrant {
        Order storage o = _existing(orderId);
        OrderStatus s = _status(o);
        if (s != OrderStatus.FAILED_MINIMUM && s != OrderStatus.FAILED_ACCEPTANCE) revert InvalidStatus(orderId, s);
        BuyerPosition storage pos = _positions[orderId][msg.sender];
        if (pos.units == 0) revert NoPosition();
        if (pos.refundClaimed || pos.rebateClaimed) revert AlreadyClaimed();

        uint256 amount = pos.deposited;
        pos.refundClaimed = true;
        o.totalWithdrawn += amount;
        totalLiabilities -= amount;

        emit RefundClaimed(orderId, msg.sender, amount);
        paymentToken.safeTransfer(msg.sender, amount);
    }

    // ------------------------------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------------------------------

    /// @notice Token balance held, total recorded liabilities and any shortfall (0 when fully backed).
    function solvency() external view returns (uint256 balance, uint256 liabilities, uint256 deficit) {
        balance = paymentToken.balanceOf(address(this));
        liabilities = totalLiabilities;
        deficit = balance < liabilities ? liabilities - balance : 0;
    }

    function getOrder(uint256 orderId) external view returns (Order memory) {
        return _existing(orderId);
    }

    function getTiers(uint256 orderId) external view returns (Tier[] memory out) {
        Order storage o = _existing(orderId);
        uint256 n = o.tierCount;
        out = new Tier[](n);
        for (uint256 i = 0; i < n; ++i) {
            out[i] = _tiers[orderId][i];
        }
    }

    function getOrderStatus(uint256 orderId) external view returns (OrderStatus) {
        return _status(_existing(orderId));
    }

    function getBuyerPosition(uint256 orderId, address buyer) external view returns (BuyerPosition memory) {
        _existing(orderId);
        return _positions[orderId][buyer];
    }

    /// @notice Clearing price. `isFinal` is true only once the order is accepted; otherwise `price` is the
    ///         provisional tier price at the current funded quantity and may still fall as more units fund.
    function getClearingPrice(uint256 orderId) external view returns (uint128 price, bool isFinal) {
        Order storage o = _existing(orderId);
        if (o.accepted) return (o.clearingPrice, true);
        return (_priceAt(orderId, o.tierCount, o.baseUnitPrice, o.totalUnits), false);
    }

    /// @notice Price per unit that would apply at a hypothetical funded quantity.
    function priceAtUnits(uint256 orderId, uint32 units) external view returns (uint128) {
        Order storage o = _existing(orderId);
        return _priceAt(orderId, o.tierCount, o.baseUnitPrice, units);
    }

    /// @notice Amounts `account` could claim right now as a buyer.
    function getClaimableAmount(uint256 orderId, address account)
        external
        view
        returns (uint256 rebate, uint256 refund)
    {
        return _claimable(orderId, account);
    }

    function getClaimableRebate(uint256 orderId, address buyer) external view returns (uint256 rebate) {
        (rebate,) = _claimable(orderId, buyer);
    }

    function getClaimableRefund(uint256 orderId, address buyer) external view returns (uint256 refund) {
        (, refund) = _claimable(orderId, buyer);
    }

    function getMerchantClaimableProceeds(uint256 orderId) external view returns (uint256) {
        Order storage o = _existing(orderId);
        if (!o.accepted || o.merchantClaimed) return 0;
        return o.merchantEntitlement;
    }

    // ------------------------------------------------------------------------------------------
    // Internal
    // ------------------------------------------------------------------------------------------

    function _existing(uint256 orderId) private view returns (Order storage o) {
        if (orderId == 0 || orderId > orderCount) revert OrderNotFound(orderId);
        o = _orders[orderId];
    }

    function _status(Order storage o) private view returns (OrderStatus) {
        if (o.cancelled) return OrderStatus.CANCELLED;
        if (o.accepted) return OrderStatus.ACCEPTED;
        // solhint-disable-next-line not-rely-on-time
        bool closed = block.timestamp >= o.fundingDeadline || o.totalUnits == o.maxUnits;
        if (!closed) return OrderStatus.OPEN;
        if (o.totalUnits < o.minUnits) return OrderStatus.FAILED_MINIMUM;
        // solhint-disable-next-line not-rely-on-time
        if (block.timestamp < o.acceptanceDeadline) return OrderStatus.AWAITING_ACCEPTANCE;
        return OrderStatus.FAILED_ACCEPTANCE;
    }

    function _priceAt(uint256 orderId, uint256 tierCount, uint128 base, uint32 units) private view returns (uint128 price) {
        price = base;
        for (uint256 i = 0; i < tierCount; ++i) {
            Tier storage t = _tiers[orderId][i];
            if (units < t.thresholdUnits) break;
            price = t.pricePerUnit;
        }
    }

    function _claimable(uint256 orderId, address account) private view returns (uint256 rebate, uint256 refund) {
        Order storage o = _existing(orderId);
        BuyerPosition storage pos = _positions[orderId][account];
        if (pos.units == 0) return (0, 0);
        if (o.accepted) {
            rebate = pos.rebateClaimed ? 0 : _rebateOf(o, pos);
        } else {
            OrderStatus s = _status(o);
            if ((s == OrderStatus.FAILED_MINIMUM || s == OrderStatus.FAILED_ACCEPTANCE) && !pos.refundClaimed) {
                refund = pos.deposited;
            }
        }
    }

    function _rebateOf(Order storage o, BuyerPosition storage pos) private view returns (uint256) {
        return pos.deposited - uint256(pos.units) * uint256(o.clearingPrice);
    }

    function _validateCreate(CreateOrderParams calldata p, Tier[] calldata tiers) private view {
        address recipient = p.payoutRecipient;
        if (recipient == address(0) || recipient == address(this) || recipient == address(paymentToken)) {
            revert InvalidPayoutRecipient();
        }
        if (p.offerHash == bytes32(0)) revert InvalidOfferHash();
        if (p.baseUnitPrice == 0 || p.baseUnitPrice > MAX_UNIT_PRICE) revert InvalidBasePrice();
        if (p.minUnits == 0 || p.maxUnits < p.minUnits || p.maxUnits > MAX_UNITS) revert InvalidUnitBounds();
        if (tiers.length == 0 || tiers.length > MAX_TIERS) revert InvalidTierCount();
        uint256 potential = uint256(p.baseUnitPrice) * uint256(p.maxUnits);
        if (potential > maxOrderDeposit) revert OrderDepositCapExceeded(potential, maxOrderDeposit);

        // solhint-disable-next-line not-rely-on-time
        uint256 nowTs = block.timestamp;
        if (p.fundingDeadline < nowTs + MIN_FUNDING_WINDOW || p.fundingDeadline > nowTs + MAX_FUNDING_WINDOW) {
            revert InvalidFundingDeadline();
        }
        if (
            p.acceptanceDeadline < uint256(p.fundingDeadline) + MIN_ACCEPTANCE_WINDOW
                || p.acceptanceDeadline > uint256(p.fundingDeadline) + MAX_ACCEPTANCE_WINDOW
        ) revert InvalidAcceptanceDeadline();

        uint32 prevThreshold = 0;
        uint128 prevPrice = p.baseUnitPrice;
        for (uint256 i = 0; i < tiers.length; ++i) {
            Tier calldata t = tiers[i];
            if (t.thresholdUnits <= prevThreshold || t.thresholdUnits < p.minUnits || t.thresholdUnits > p.maxUnits) {
                revert InvalidTierThreshold(i);
            }
            if (t.pricePerUnit == 0 || t.pricePerUnit >= prevPrice) revert InvalidTierPrice(i);
            prevThreshold = t.thresholdUnits;
            prevPrice = t.pricePerUnit;
        }
    }
}
