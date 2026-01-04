import { NextRequest, NextResponse } from "next/server";

// In-memory store for claim history by type (in production, use a database)
const claimHistory: Record<string, Record<string, number>> = {
  token: {},
  eth: {},
};

export async function POST(request: NextRequest) {
  try {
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

    // Get cooldown hours from environment variables
    const tokenCooldownHours = parseInt(process.env.NEXT_PUBLIC_COOLDOWN_HOURS || "20", 10);
    const ethCooldownHours = parseInt(process.env.ETH_COOLDOWN_HOURS || "20", 10);
    
    const COOLDOWN_SECONDS = (type === "token" 
      ? tokenCooldownHours 
      : ethCooldownHours) * 60 * 60;

    const normalizedAddress = address.toLowerCase();
    const lastClaimTime = claimHistory[type][normalizedAddress];
    const now = Date.now() / 1000;

    let canClaim = false;
    let nextClaimTime: number | undefined;

    if (!lastClaimTime) {
      // Never claimed before
      canClaim = true;
    } else {
      const timeSinceLastClaim = now - lastClaimTime;
      if (timeSinceLastClaim >= COOLDOWN_SECONDS) {
        canClaim = true;
      } else {
        nextClaimTime = lastClaimTime + COOLDOWN_SECONDS;
      }
    }

    return NextResponse.json({
      canClaim,
      lastClaimTime,
      nextClaimTime,
      cooldownHours: type === "token" ? tokenCooldownHours : ethCooldownHours,
      message: canClaim
        ? `You can claim ${type} now`
        : `Please wait before claiming ${type} again`,
    });
  } catch (error) {
    console.error("Error checking claim status:", error);
    return NextResponse.json(
      { error: "Failed to check claim status" },
      { status: 500 }
    );
  }
}


