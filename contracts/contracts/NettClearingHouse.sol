// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title NETT - Confidential Clearing House
/// @notice Multilateral netting of encrypted obligations. Members post margin,
///         record encrypted debts, and clearing cycles settle only net positions.
///         Per-obligation amounts are never revealed; only aggregate cycle
///         statistics (gross volume, net moved) are made publicly decryptable.
contract NettClearingHouse is ZamaEthereumConfig {
    struct Member {
        string name;
        bool active;
        uint64 joinedCycle;
    }

    struct CycleRecord {
        euint64 gross;
        euint64 netMoved;
        uint256 obligations;
        uint256 memberCount;
        uint256 clearedAt;
    }

    uint256 public constant MAX_MEMBERS = 8;
    uint64 public constant FAUCET_AMOUNT = 100_000_000_000; // 100,000.000000 (6 decimals)
    uint256 public constant FAUCET_COOLDOWN = 1 hours;

    address[] public memberList;
    mapping(address => Member) public members;
    mapping(address => uint256) public lastFaucetAt;

    mapping(address => euint64) private _freeMargin;
    mapping(address => euint64) private _committed;
    mapping(address => euint64) private _inflow;
    mapping(address => mapping(address => euint64)) private _owed;

    address[] private _pairDebtors;
    address[] private _pairCreditors;
    mapping(address => mapping(address => bool)) private _pairActive;

    uint64 public cycleId = 1;
    uint256 public obligationCount;
    euint64 private _grossVolume;

    mapping(uint64 => CycleRecord) private _cycles;

    event MemberJoined(address indexed member, string name);
    event MarginFunded(address indexed member);
    event ObligationRecorded(address indexed debtor, address indexed creditor, uint64 indexed cycle);
    event CycleCleared(uint64 indexed cycle, uint256 obligations, uint256 memberCount);

    modifier onlyMember() {
        require(members[msg.sender].active, "NETT: not a member");
        _;
    }

    constructor() {
        _grossVolume = FHE.asEuint64(0);
        FHE.allowThis(_grossVolume);
    }

    // ------------------------------------------------------------------
    // Membership
    // ------------------------------------------------------------------

    function register(string calldata name) external {
        require(!members[msg.sender].active, "NETT: already a member");
        require(memberList.length < MAX_MEMBERS, "NETT: member cap reached");
        require(bytes(name).length > 0 && bytes(name).length <= 32, "NETT: bad name");

        members[msg.sender] = Member({name: name, active: true, joinedCycle: cycleId});
        memberList.push(msg.sender);

        _freeMargin[msg.sender] = FHE.asEuint64(0);
        _committed[msg.sender] = FHE.asEuint64(0);
        _inflow[msg.sender] = FHE.asEuint64(0);
        _allowSelf(msg.sender);

        emit MemberJoined(msg.sender, name);
    }

    /// @notice Credits test margin. Test liquidity only - clearly labeled in the app.
    function fundMargin() external onlyMember {
        require(block.timestamp >= lastFaucetAt[msg.sender] + FAUCET_COOLDOWN, "NETT: faucet cooldown");
        lastFaucetAt[msg.sender] = block.timestamp;

        _freeMargin[msg.sender] = FHE.add(_freeMargin[msg.sender], FHE.asEuint64(FAUCET_AMOUNT));
        FHE.allowThis(_freeMargin[msg.sender]);
        FHE.allow(_freeMargin[msg.sender], msg.sender);

        emit MarginFunded(msg.sender);
    }

    // ------------------------------------------------------------------
    // Obligations
    // ------------------------------------------------------------------

    /// @notice Record an encrypted debt owed by the caller to `creditor`.
    ///         The amount is clamped to the caller's free margin under FHE:
    ///         if insufficient, zero is committed (checked client-side first).
    function recordObligation(
        address creditor,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external onlyMember {
        require(members[creditor].active, "NETT: creditor not a member");
        require(creditor != msg.sender, "NETT: self obligation");

        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        ebool covered = FHE.le(requested, _freeMargin[msg.sender]);
        euint64 amount = FHE.select(covered, requested, FHE.asEuint64(0));

        _freeMargin[msg.sender] = FHE.sub(_freeMargin[msg.sender], amount);
        _committed[msg.sender] = FHE.add(_committed[msg.sender], amount);
        _inflow[creditor] = FHE.add(_inflow[creditor], amount);
        _grossVolume = FHE.add(_grossVolume, amount);

        if (_pairActive[msg.sender][creditor]) {
            _owed[msg.sender][creditor] = FHE.add(_owed[msg.sender][creditor], amount);
        } else {
            _owed[msg.sender][creditor] = amount;
            _pairActive[msg.sender][creditor] = true;
            _pairDebtors.push(msg.sender);
            _pairCreditors.push(creditor);
        }
        obligationCount += 1;

        FHE.allowThis(_freeMargin[msg.sender]);
        FHE.allow(_freeMargin[msg.sender], msg.sender);
        FHE.allowThis(_committed[msg.sender]);
        FHE.allow(_committed[msg.sender], msg.sender);
        FHE.allowThis(_inflow[creditor]);
        FHE.allow(_inflow[creditor], creditor);
        FHE.allowThis(_owed[msg.sender][creditor]);
        FHE.allow(_owed[msg.sender][creditor], msg.sender);
        FHE.allow(_owed[msg.sender][creditor], creditor);
        FHE.allowThis(_grossVolume);

        emit ObligationRecorded(msg.sender, creditor, cycleId);
    }

    // ------------------------------------------------------------------
    // Clearing
    // ------------------------------------------------------------------

    /// @notice Nets all recorded obligations. Every member's margin adjusts by
    ///         inflow minus committed outflow in a single pass. Only aggregate
    ///         gross volume and net settlement are made publicly decryptable.
    function runClearingCycle() external onlyMember {
        require(obligationCount > 0, "NETT: nothing to clear");

        euint64 netMoved = FHE.asEuint64(0);
        uint256 n = memberList.length;

        for (uint256 i = 0; i < n; i++) {
            address m = memberList[i];
            euint64 in_ = _inflow[m];
            euint64 out_ = _committed[m];

            _freeMargin[m] = FHE.add(_freeMargin[m], in_);

            ebool isNetDebtor = FHE.ge(out_, in_);
            euint64 netPayable = FHE.select(isNetDebtor, FHE.sub(out_, in_), FHE.asEuint64(0));
            netMoved = FHE.add(netMoved, netPayable);

            _committed[m] = FHE.asEuint64(0);
            _inflow[m] = FHE.asEuint64(0);
            _allowSelf(m);
        }

        uint256 pairs = _pairDebtors.length;
        for (uint256 i = 0; i < pairs; i++) {
            address d = _pairDebtors[i];
            address c = _pairCreditors[i];
            _owed[d][c] = FHE.asEuint64(0);
            FHE.allowThis(_owed[d][c]);
            FHE.allow(_owed[d][c], d);
            FHE.allow(_owed[d][c], c);
            _pairActive[d][c] = false;
        }
        delete _pairDebtors;
        delete _pairCreditors;

        FHE.makePubliclyDecryptable(_grossVolume);
        FHE.makePubliclyDecryptable(netMoved);

        _cycles[cycleId] = CycleRecord({
            gross: _grossVolume,
            netMoved: netMoved,
            obligations: obligationCount,
            memberCount: n,
            clearedAt: block.timestamp
        });

        emit CycleCleared(cycleId, obligationCount, n);

        cycleId += 1;
        obligationCount = 0;
        _grossVolume = FHE.asEuint64(0);
        FHE.allowThis(_grossVolume);
    }

    // ------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------

    function freeMarginOf(address member) external view returns (euint64) {
        return _freeMargin[member];
    }

    function committedOf(address member) external view returns (euint64) {
        return _committed[member];
    }

    function inflowOf(address member) external view returns (euint64) {
        return _inflow[member];
    }

    function owedBetween(address debtor, address creditor) external view returns (euint64) {
        return _owed[debtor][creditor];
    }

    function getMembers() external view returns (address[] memory addrs, string[] memory names) {
        uint256 n = memberList.length;
        addrs = new address[](n);
        names = new string[](n);
        for (uint256 i = 0; i < n; i++) {
            addrs[i] = memberList[i];
            names[i] = members[memberList[i]].name;
        }
    }

    function getActivePairs() external view returns (address[] memory debtors, address[] memory creditors) {
        return (_pairDebtors, _pairCreditors);
    }

    function getCycleRecord(uint64 id)
        external
        view
        returns (euint64 gross, euint64 netMoved, uint256 obligations, uint256 memberCount, uint256 clearedAt)
    {
        CycleRecord storage r = _cycles[id];
        return (r.gross, r.netMoved, r.obligations, r.memberCount, r.clearedAt);
    }

    // ------------------------------------------------------------------
    // Internal
    // ------------------------------------------------------------------

    function _allowSelf(address m) private {
        FHE.allowThis(_freeMargin[m]);
        FHE.allow(_freeMargin[m], m);
        FHE.allowThis(_committed[m]);
        FHE.allow(_committed[m], m);
        FHE.allowThis(_inflow[m]);
        FHE.allow(_inflow[m], m);
    }
}
