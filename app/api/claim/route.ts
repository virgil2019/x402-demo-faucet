import { NextRequest, NextResponse } from "next/server";
import { Wallet, Contract, parseEther } from "ethers";

// In-memory store for claim history by type
const claimHistory: Record<string, Record<string, number>> = {
  token: {},
  eth: {},
};

// ERC20 ABI - Transfer function
const ERC20_ABI = [
  "function transfer(address to, uint256 amount) public returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
];

export async function POST(request: NextRequest) {
  try {
    const TOKEN_ADDRESS = process.env.NEXT_PUBLIC_TOKEN_ADDRESS;
    const RPC_URL = process.env.FAUCET_RPC_URL;
    const PRIVATE_KEY = process.env.FAUCET_PRIVATE_KEY;
    const TOKEN_CLAIM_AMOUNT = process.env.NEXT_PUBLIC_CLAIM_AMOUNT || "10";
    const ETH_CLAIM_AMOUNT = process.env.ETH_CLAIM_AMOUNT || "0.0001";
    const TOKEN_DECIMALS = parseInt(process.env.TOKEN_DECIMALS || "18", 10);
    const TOKEN_COOLDOWN_SECONDS = (parseInt(process.env.NEXT_PUBLIC_COOLDOWN_HOURS || "20", 10)) * 60 * 60;
    const ETH_COOLDOWN_SECONDS = (parseInt(process.env.ETH_COOLDOWN_HOURS || "20", 10)) * 60 * 60;

    const { address, type = "token" } = await request.json();

    if (!address) {
      return NextResponse.json(
        { error: "Address is required" },
        { status: 400 }
      );
    }

    if (type !== "token" && type !== "eth") {
      return NextResponse.json(
        { error: "Type must be 'token' or 'eth'" },
        { status: 400 }
      );
    }

    if (!PRIVATE_KEY) {
      console.error("Faucet private key is not configured");
      return NextResponse.json(
        { error: "Faucet not configured" },
        { status: 500 }
      );
    }

    if (!TOKEN_ADDRESS) {
      console.error("Token address is not configured");
      return NextResponse.json(
        { error: "Token address not configured" },
        { status: 500 }
      );
    }

    if (!RPC_URL) {
      console.error("RPC URL is not configured");
      return NextResponse.json(
        { error: "RPC URL not configured" },
        { status: 500 }
      );
    }

    const normalizedAddress = address.toLowerCase();
    const COOLDOWN_SECONDS = type === "token" ? TOKEN_COOLDOWN_SECONDS : ETH_COOLDOWN_SECONDS;

    // Check cooldown period
    const lastClaimTime = claimHistory[type][normalizedAddress];
    const now = Date.now() / 1000;

    if (lastClaimTime) {
      const timeSinceLastClaim = now - lastClaimTime;
      if (timeSinceLastClaim < COOLDOWN_SECONDS) {
        const remainingTime = COOLDOWN_SECONDS - timeSinceLastClaim;
        return NextResponse.json(
          {
            error: `Please wait ${Math.ceil(remainingTime / 3600)} hours before claiming ${type} again`,
            nextClaimTime: lastClaimTime + COOLDOWN_SECONDS,
          },
          { status: 429 }
        );
      }
    }

    // Validate address format
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return NextResponse.json(
        { error: "Invalid Ethereum address" },
        { status: 400 }
      );
    }

    // Initialize ethers provider and signer
    const provider = new (await import("ethers")).JsonRpcProvider(RPC_URL);
    const signer = new Wallet(PRIVATE_KEY, provider);

    if (type === "token") {
      // Transfer ERC20 tokens
      const tokenContract = new Contract(TOKEN_ADDRESS, ERC20_ABI, signer);

      // Check faucet balance
      const faucetBalance = await tokenContract.balanceOf(signer.address);
      const claimAmountBN =
        BigInt(TOKEN_CLAIM_AMOUNT) * BigInt(10 ** TOKEN_DECIMALS);

      if (faucetBalance < claimAmountBN) {
        console.error(
          `Insufficient faucet balance. Available: ${faucetBalance}, Required: ${claimAmountBN}`
        );
        return NextResponse.json(
          { error: "Faucet has insufficient balance" },
          { status: 503 }
        );
      }

      console.log(`Transferring ${TOKEN_CLAIM_AMOUNT} tokens to ${address}`);
      const tx = await tokenContract.transfer(address, claimAmountBN);
      console.log(`Token transaction sent: ${tx.hash}`);

      const receipt = await tx.wait();

      if (!receipt || receipt.status === 0) {
        return NextResponse.json(
          { error: "Transaction failed" },
          { status: 500 }
        );
      }

      // Record claim time
      claimHistory[type][normalizedAddress] = now;
      console.log(`✅ Token claim successful for ${address}, tx: ${tx.hash}`);

      return NextResponse.json({
        success: true,
        transactionHash: tx.hash,
        amount: TOKEN_CLAIM_AMOUNT,
        type: "token",
        recipient: address,
        timestamp: new Date().toISOString(),
      });
    } else {
      // Transfer ETH
      console.log(`Transferring ${ETH_CLAIM_AMOUNT} ETH to ${address}`);
      const tx = await signer.sendTransaction({
        to: address,
        value: parseEther(ETH_CLAIM_AMOUNT),
      });
      console.log(`ETH transaction sent: ${tx.hash}`);

      const receipt = await tx.wait();

      if (!receipt || receipt.status === 0) {
        return NextResponse.json(
          { error: "ETH transaction failed" },
          { status: 500 }
        );
      }

      // Record claim time
      claimHistory[type][normalizedAddress] = now;
      console.log(`✅ ETH claim successful for ${address}, tx: ${tx.hash}`);

      return NextResponse.json({
        success: true,
        transactionHash: tx.hash,
        amount: ETH_CLAIM_AMOUNT,
        type: "eth",
        recipient: address,
        timestamp: new Date().toISOString(),
      });
    }
  } catch (error) {
    console.error("Claim error:", error);

    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";

    return NextResponse.json(
      { error: `Claim failed: ${errorMessage}` },
      { status: 500 }
    );
  }
}


