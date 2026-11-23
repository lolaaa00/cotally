import { defineConfig } from "hardhat/config";
import hardhatViem from "@nomicfoundation/hardhat-viem";
import hardhatViemAssertions from "@nomicfoundation/hardhat-viem-assertions";
import hardhatNodeTestRunner from "@nomicfoundation/hardhat-node-test-runner";
import hardhatNetworkHelpers from "@nomicfoundation/hardhat-network-helpers";

/**
 * Compiler settings are pinned and shared by every network so Testnet and Mainnet deployments
 * use identical bytecode (modulo the immutable payment-token reference).
 *
 * evmVersion "shanghai": QIE Mainnet was probed on 2026-11-20 and accepts PUSH0 but rejects the
 * Cancun opcodes TSTORE (0x5d) and MCOPY (0x5e). See evidence/local/qie-rpc-probe.json.
 *
 * Remote networks are intentionally NOT configured here: deployments use scripts/ (viem) so the
 * private key is never handed to a long-lived config and Mainnet requires explicit authorisation.
 */
export default defineConfig({
  plugins: [hardhatViem, hardhatViemAssertions, hardhatNodeTestRunner, hardhatNetworkHelpers],
  solidity: {
    profiles: {
      default: {
        version: "0.8.28",
        settings: {
          optimizer: { enabled: true, runs: 200 },
          evmVersion: "shanghai",
          metadata: { bytecodeHash: "ipfs" },
        },
      },
    },
  },
  networks: {
    // Hardhat 3 uses "default" for network.create() and "node" for `hardhat node`. Both must run QIE's EVM version.
    default: { type: "edr-simulated", chainType: "l1", hardfork: "shanghai" },
    node: { type: "edr-simulated", chainType: "l1", hardfork: "shanghai" },
  },
  paths: {
    tests: { nodejs: "test" },
  },
});
