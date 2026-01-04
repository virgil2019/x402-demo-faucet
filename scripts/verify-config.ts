#!/usr/bin/env node

/**
 * Configuration Verification Script
 * 
 * Usage: npx ts-node scripts/verify-config.ts
 * 
 * This script verifies that all required environment variables are set
 * and that the faucet wallet has sufficient balance.
 */

import { Wallet, JsonRpcProvider, Contract } from "ethers";

const ERC20_ABI = [
  "function balanceOf(address account) view returns (uint256)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
];

async function main() {
  console.log("🔍 Verifying Faucet Configuration...\n");

  // Check environment variables
  console.log("📋 Checking environment variables...");

  const requiredVars = [
    "NEXT_PUBLIC_TOKEN_ADDRESS",
    "NEXT_PUBLIC_CLAIM_AMOUNT",
    "NEXT_PUBLIC_COOLDOWN_HOURS",
    "FAUCET_PRIVATE_KEY",
    "FAUCET_RPC_URL",
  ];

  const missing = requiredVars.filter((v) => !process.env[v]);

  if (missing.length > 0) {
    console.error(`❌ Missing environment variables: ${missing.join(", ")}`);
    console.error("   Please create .env.local with all required variables");
    process.exit(1);
  }

  console.log("✅ All required environment variables are set\n");

  // Parse configuration
  const tokenAddress = process.env.NEXT_PUBLIC_TOKEN_ADDRESS as `0x${string}`;
  const claimAmount = process.env.NEXT_PUBLIC_CLAIM_AMOUNT;
  const cooldownHours = process.env.NEXT_PUBLIC_COOLDOWN_HOURS;
  const privateKey = process.env.FAUCET_PRIVATE_KEY;
  const rpcUrl = process.env.FAUCET_RPC_URL;

  console.log("📝 Current Configuration:");
  console.log(`   Token Address: ${tokenAddress}`);
  console.log(`   Claim Amount: ${claimAmount} tokens`);
  console.log(`   Cooldown: ${cooldownHours} hours`);
  console.log(`   RPC URL: ${rpcUrl}`);
  console.log(`   Private Key: ${privateKey?.slice(0, 20)}...`);
  console.log();

  // Validate address format
  console.log("🔐 Validating wallet configuration...");

  if (!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)) {
    console.error("❌ Invalid token address format");
    process.exit(1);
  }

  if (!privateKey || !/^0x[a-fA-F0-9]{64}$/.test(privateKey)) {
    console.error("❌ Invalid private key format");
    process.exit(1);
  }

  console.log("✅ Address formats are valid\n");

  // Validate RPC URL
  if (!rpcUrl) {
    console.error("❌ RPC URL is not configured");
    process.exit(1);
  }

  // Test RPC connection
  console.log("🌐 Testing RPC connection...");

  try {
    const provider = new JsonRpcProvider(rpcUrl);
    const chainId = await provider.getNetwork();
    console.log(`✅ RPC connection successful (Chain ID: ${chainId.chainId})`);
    console.log();
  } catch (error) {
    console.error("❌ Failed to connect to RPC:", error);
    process.exit(1);
  }

  // Test faucet wallet
  console.log("💼 Testing faucet wallet...");

  try {
    const provider = new JsonRpcProvider(rpcUrl);
    const signer = new Wallet(privateKey, provider);
    console.log(`✅ Wallet address: ${signer.address}`);
    console.log();
  } catch (error) {
    console.error("❌ Failed to load wallet:", error);
    process.exit(1);
  }

  // Check token balance
  console.log("💰 Checking token balance...");

  try {
    const provider = new JsonRpcProvider(rpcUrl);
    const signer = new Wallet(privateKey, provider);
    const tokenContract = new Contract(tokenAddress, ERC20_ABI, provider);

    // Get token info
    let tokenName = "Unknown";
    let tokenSymbol = "Unknown";
    let tokenDecimals = 18;

    try {
      tokenName = await tokenContract.name();
      tokenSymbol = await tokenContract.symbol();
      tokenDecimals = await tokenContract.decimals();
    } catch {
      console.warn("⚠️  Could not fetch token metadata");
    }

    // Get balance
    const balance = await tokenContract.balanceOf(signer.address);
    const balanceFormatted = Number(balance) / 10 ** tokenDecimals;

    console.log(`   Token: ${tokenName} (${tokenSymbol})`);
    console.log(`   Decimals: ${tokenDecimals}`);
    console.log(
      `   Faucet Balance: ${balanceFormatted.toFixed(2)} ${tokenSymbol}`
    );

    const requiredPerClaim = BigInt(claimAmount!) * BigInt(10 ** tokenDecimals);
    if (balance < requiredPerClaim) {
      console.warn(
        `⚠️  Balance is less than claim amount (${claimAmount} tokens)`
      );
      console.warn("   The faucet will fail when users try to claim");
    } else {
      console.log(`✅ Balance is sufficient for claims`);
    }
    console.log();
  } catch (error) {
    console.error("❌ Failed to check token balance:", error);
    process.exit(1);
  }

  // Summary
  console.log("✅ Configuration verification completed successfully!");
  console.log("\n📌 Summary:");
  console.log(`   • Token Address: ${tokenAddress}`);
  console.log(`   • Claim Amount: ${claimAmount} tokens per user`);
  console.log(`   • Cooldown: ${cooldownHours} hours`);
  console.log(`   • Faucet Wallet: ${new Wallet(privateKey).address}`);
  console.log("\n🚀 Ready to launch! Start with: npm run dev");
}

main().catch((error) => {
  console.error("❌ Configuration verification failed:");
  console.error(error);
  process.exit(1);
});

