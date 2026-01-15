"use client";

import { useState, useEffect } from "react";

interface FaucetConfig {
  token: {
    address: string;
    decimals: number;
    chainId: number;
    chainName: string;
  };
  faucet: {
    claimAmount: number;
    cooldownHours: number;
  };
  eth: {
    claimAmount: number;
    cooldownHours: number;
  };
}

interface ClaimStatus {
  canClaim: boolean;
  nextClaimTime?: number;
  lastClaimTime?: number;
  message: string;
}

export default function Faucet() {
  const [config, setConfig] = useState<FaucetConfig | null>(null);
  const [inputAddress, setInputAddress] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [claimStatus, setClaimStatus] = useState<ClaimStatus | null>(null);
  const [ethClaimStatus, setEthClaimStatus] = useState<ClaimStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [ethLoading, setEthLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState<string>("");
  const [ethTimeLeft, setEthTimeLeft] = useState<string>("");
  const [txHash, setTxHash] = useState<string>("");
  const [ethTxHash, setEthTxHash] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [ethError, setEthError] = useState<string>("");

  // Load configuration on mount from environment variables
  useEffect(() => {
    try {
      const config: FaucetConfig = {
        token: {
          address: process.env.NEXT_PUBLIC_TOKEN_ADDRESS || "0xe9fC6F3CcD332e84054D8Afd148ecE66BF18C2bA",
          decimals: 18,
          chainId: 84532,
          chainName: "Base Sepolia"
        },
        faucet: {
          claimAmount: parseInt(process.env.NEXT_PUBLIC_CLAIM_AMOUNT || "10", 10),
          cooldownHours: parseInt(process.env.NEXT_PUBLIC_COOLDOWN_HOURS || "20", 10)
        },
        eth: {
          claimAmount: parseFloat(process.env.NEXT_PUBLIC_ETH_CLAIM_AMOUNT || "0.0001"),
          cooldownHours: parseInt(process.env.NEXT_PUBLIC_ETH_COOLDOWN_HOURS || "20", 10)
        }
      };
      setConfig(config);
    } catch (err) {
        console.error("Failed to load config:", err);
        setError("Failed to load configuration");
    }
  }, []);

  // Check claim status
  const checkClaimStatus = async (addr: string) => {
    if (!addr) return;

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/claim-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: addr, type: "token" }),
      });

      const data = await response.json();
      setClaimStatus(data);
      setError("");
    } catch (err) {
      console.error("Failed to check token claim status:", err);
      setError("Failed to check token claim status");
    }
  };

  // Check ETH claim status
  const checkEthClaimStatus = async (addr: string) => {
    if (!addr) return;

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/claim-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: addr, type: "eth" }),
      });

      const data = await response.json();
      setEthClaimStatus(data);
      setEthError("");
    } catch (err) {
      console.error("Failed to check ETH claim status:", err);
      setEthError("Failed to check ETH claim status");
    }
  };

  // Check status when address changes
  useEffect(() => {
    if (!address) {
      setClaimStatus(null);
      setEthClaimStatus(null);
      return;
    }

    checkClaimStatus(address);
    checkEthClaimStatus(address);
    const interval = setInterval(() => {
      checkClaimStatus(address);
      checkEthClaimStatus(address);
    }, 5000);
    return () => clearInterval(interval);
  }, [address]);

  // Update countdown timer for tokens
  useEffect(() => {
    if (!claimStatus?.nextClaimTime) return;

    const updateTimer = () => {
      const now = Date.now() / 1000;
      const remaining = claimStatus.nextClaimTime! - now;

      if (remaining <= 0) {
        setTimeLeft("Ready to claim!");
      } else {
        const hours = Math.floor(remaining / 3600);
        const minutes = Math.floor((remaining % 3600) / 60);
        const seconds = Math.floor(remaining % 60);
        setTimeLeft(
          `${hours.toString().padStart(2, "0")}:${minutes
            .toString()
            .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
        );
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [claimStatus?.nextClaimTime]);

  // Update countdown timer for ETH
  useEffect(() => {
    if (!ethClaimStatus?.nextClaimTime) return;

    const updateTimer = () => {
      const now = Date.now() / 1000;
      const remaining = ethClaimStatus.nextClaimTime! - now;

      if (remaining <= 0) {
        setEthTimeLeft("Ready to claim!");
      } else {
        const hours = Math.floor(remaining / 3600);
        const minutes = Math.floor((remaining % 3600) / 60);
        const seconds = Math.floor(remaining % 60);
        setEthTimeLeft(
          `${hours.toString().padStart(2, "0")}:${minutes
            .toString()
            .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
        );
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [ethClaimStatus?.nextClaimTime]);

  const validateAddress = (addr: string): boolean => {
    return /^0x[a-fA-F0-9]{40}$/.test(addr);
  };

  const handleClaim = async () => {
    const trimmedAddress = inputAddress.trim();

    // Validate address
    if (!validateAddress(trimmedAddress)) {
      setError("Invalid Ethereum address format");
      setAddress("");
      setClaimStatus(null);
      return;
    }

    const normalizedAddress = trimmedAddress.toLowerCase();

    setLoading(true);
    setError("");
    setTxHash("");

    try {
      console.log(`Claiming ${config?.faucet.claimAmount} tokens for ${normalizedAddress}`);

      // First check claim status
      const statusResponse = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/claim-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: normalizedAddress }),
      });

      const statusData = await statusResponse.json();
      setClaimStatus(statusData);

      if (!statusData.canClaim) {
        const hours = Math.ceil((statusData.nextClaimTime - Date.now() / 1000) / 3600);
        setError(`You can claim again in ${hours} hour(s)`);
        setAddress(normalizedAddress);
        return;
      }

      // Then process claim
      const claimResponse = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: normalizedAddress }),
      });

      if (!claimResponse.ok) {
        const errorData = await claimResponse.json();
        throw new Error(errorData.error || "Claim failed");
      }

      const claimData = await claimResponse.json();
      setTxHash(claimData.transactionHash);
      setAddress(normalizedAddress);
      console.log("✅ Claim successful:", claimData);

      // Refresh status after claiming
      setTimeout(() => {
        checkClaimStatus(normalizedAddress);
      }, 2000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("❌ Claim error:", message);
      setError(message);
      setAddress("");
    } finally {
      setLoading(false);
    }
  };

  const handleEthClaim = async () => {
    const trimmedAddress = inputAddress.trim();

    // Validate address
    if (!validateAddress(trimmedAddress)) {
      setEthError("Invalid Ethereum address format");
      setAddress("");
      setEthClaimStatus(null);
      return;
    }

    const normalizedAddress = trimmedAddress.toLowerCase();

    setEthLoading(true);
    setEthError("");
    setEthTxHash("");

    try {
      console.log(`Claiming ${config?.eth.claimAmount} ETH for ${normalizedAddress}`);

      // First check claim status
      const statusResponse = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/claim-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: normalizedAddress, type: "eth" }),
      });

      const statusData = await statusResponse.json();
      setEthClaimStatus(statusData);

      if (!statusData.canClaim) {
        const hours = Math.ceil((statusData.nextClaimTime - Date.now() / 1000) / 3600);
        setEthError(`You can claim again in ${hours} hour(s)`);
        setAddress(normalizedAddress);
        return;
      }

      // Then process claim
      const claimResponse = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/api/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: normalizedAddress, type: "eth" }),
      });

      if (!claimResponse.ok) {
        const errorData = await claimResponse.json();
        throw new Error(errorData.error || "ETH claim failed");
      }

      const claimData = await claimResponse.json();
      setEthTxHash(claimData.transactionHash);
      setAddress(normalizedAddress);
      console.log("✅ ETH claim successful:", claimData);

      // Refresh status after claiming
      setTimeout(() => {
        checkEthClaimStatus(normalizedAddress);
      }, 2000);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("❌ ETH claim error:", message);
      setEthError(message);
      setAddress("");
    } finally {
      setEthLoading(false);
    }
  };

  return (
    <div style={{ padding: "32px", width: "50vw" }}>
      <div style={{ width: "45vw", margin: "0 auto" }}>
        <div style={{ 
          backgroundColor: "white", 
          borderRadius: "48px", 
          boxShadow: "0 25px 50px rgba(0, 0, 0, 0.1)",
          padding: "80px"
        }}>
          {/* Header */}
          <div style={{ textAlign: "center", marginBottom: "40px" }}>
            <div style={{ fontSize: "80px", marginBottom: "16px" }}>💧</div>
            <h1 style={{ fontSize: "56px", fontWeight: "bold", color: "#111827", marginBottom: "12px" }}>
              Faucet
            </h1>
            {config ? (
              <div>
                <p style={{ fontSize: "28px", color: "#4b5563", marginBottom: "12px" }}>
                  Claim {config.faucet.claimAmount} tokens or {config.eth.claimAmount} ETH
                </p>
                <p style={{ fontSize: "20px", color: "#6b7280" }}>
                  Every <span style={{ fontWeight: "700" }}>{config.faucet.cooldownHours} hours</span>
                </p>
              </div>
            ) : (
              <p style={{ fontSize: "28px", color: "#9ca3af" }}>Loading configuration...</p>
            )}
          </div>

          {/* Address Input Section */}
          <div style={{ marginBottom: "28px" }}>
            <label style={{ 
              display: "block", 
              fontSize: "28px", 
              fontWeight: "600", 
              color: "#111827",
              marginBottom: "16px"
            }}>
              Your Wallet Address
            </label>
            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
              <input
                type="text"
                placeholder="0x..."
                value={inputAddress}
                onChange={(e) => setInputAddress(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === "Enter") handleClaim();
                }}
                disabled={loading || ethLoading}
                style={{
                  flex: 1,
                  padding: "16px 20px",
                  fontSize: "20px",
                  border: "2px solid #d1d5db",
                  borderRadius: "16px",
                  outline: "none",
                  fontFamily: "monospace",
                  minHeight: "36px",
                  opacity: loading || ethLoading ? 0.6 : 1
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = "#a855f7";
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = "#d1d5db";
                }}
              />
              <button
                onClick={handleClaim}
                disabled={loading || ethLoading || !inputAddress.trim()}
                style={{
                  padding: "16px 20px",
                  background: loading || ethLoading || !inputAddress.trim() 
                    ? "#9ca3af" 
                    : "linear-gradient(135deg, #9333ea 0%, #ec4899 100%)",
                  color: "white",
                  fontWeight: "bold",
                  borderRadius: "16px",
                  fontSize: "16px",
                  border: "none",
                  cursor: loading || ethLoading || !inputAddress.trim() ? "not-allowed" : "pointer",
                  transition: "all 0.2s",
                  minHeight: "56px",
                  whiteSpace: "nowrap",
                  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.1)"
                }}
              >
                {loading ? "Processing..." : "Claim Token"}
              </button>
              <button
                onClick={handleEthClaim}
                disabled={loading || ethLoading || !inputAddress.trim()}
                style={{
                  padding: "16px 20px",
                  background: loading || ethLoading || !inputAddress.trim() 
                    ? "#9ca3af" 
                    : "linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)",
                  color: "white",
                  fontWeight: "bold",
                  borderRadius: "16px",
                  fontSize: "16px",
                  border: "none",
                  cursor: loading || ethLoading || !inputAddress.trim() ? "not-allowed" : "pointer",
                  transition: "all 0.2s",
                  minHeight: "56px",
                  whiteSpace: "nowrap",
                  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.1)"
                }}
              >
                {ethLoading ? "Processing..." : "Claim ETH"}
              </button>
            </div>
          </div>

          {/* Address Display */}
          {address && (
            <div style={{
              backgroundColor: "#f0f4ff",
              border: "2px solid #bfdbfe",
              borderRadius: "16px",
              padding: "20px",
              marginBottom: "28px"
            }}>
              <p style={{ fontSize: "18px", color: "#4b5563", marginBottom: "8px" }}>Current Address</p>
              <p style={{ fontSize: "18px", fontFamily: "monospace", color: "#1e3a8a", wordBreak: "break-all" }}>
                {address}
              </p>
            </div>
          )}

          {/* Token Claim Status */}
          {address && claimStatus && (
            <div style={{ marginBottom: "28px", display: "flex", flexDirection: "column", gap: "12px" }}>
              {/* Status - Show countdown only when claiming is not allowed */}
              {!claimStatus.canClaim && (
                <div style={{
                  backgroundColor: "#fffbeb",
                  border: "2px solid #f59e0b",
                  borderRadius: "16px",
                  padding: "20px"
                }}>
                  <p style={{ fontSize: "16px", color: "#78350f", marginBottom: "10px", fontWeight: "500" }}>
                    Token - Next claim available in
                  </p>
                  <p style={{ 
                    fontSize: "18px", 
                    fontFamily: "monospace", 
                    fontWeight: "bold", 
                    color: "#b45309"
                  }}>
                    {timeLeft}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ETH Claim Status */}
          {address && ethClaimStatus && (
            <div style={{ marginBottom: "28px", display: "flex", flexDirection: "column", gap: "12px" }}>
              {/* Status - Show countdown only when claiming is not allowed */}
              {!ethClaimStatus.canClaim && (
                <div style={{
                  backgroundColor: "#dbeafe",
                  border: "2px solid #0284c7",
                  borderRadius: "16px",
                  padding: "20px"
                }}>
                  <p style={{ fontSize: "16px", color: "#075985", marginBottom: "10px", fontWeight: "500" }}>
                    ETH - Next claim available in
                  </p>
                  <p style={{ 
                    fontSize: "18px", 
                    fontFamily: "monospace", 
                    fontWeight: "bold", 
                    color: "#0369a1"
                  }}>
                    {ethTimeLeft}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Error Message - Token */}
          {error && (
            <div style={{
              backgroundColor: "#fef2f2",
              border: "2px solid #f87171",
              borderRadius: "16px",
              padding: "20px",
              marginBottom: "28px"
            }}>
              <p style={{ fontSize: "18px", color: "#b91c1c", fontWeight: "500" }}>Token: {error}</p>
            </div>
          )}

          {/* Error Message - ETH */}
          {ethError && (
            <div style={{
              backgroundColor: "#fef2f2",
              border: "2px solid #f87171",
              borderRadius: "16px",
              padding: "20px",
              marginBottom: "28px"
            }}>
              <p style={{ fontSize: "18px", color: "#b91c1c", fontWeight: "500" }}>ETH: {ethError}</p>
            </div>
          )}

          {/* Success Message - Token */}
          {txHash && (
            <div style={{
              backgroundColor: "#f0fdf4",
              border: "2px solid #22c55e",
              borderRadius: "16px",
              padding: "16px",
              marginBottom: "28px"
            }}>
              <p style={{ fontSize: "16px", color: "#3b0764", marginBottom: "8px", fontWeight: "500" }}>
                Token Claim Amount
              </p>
              <p style={{ fontSize: "18px", fontWeight: "bold", color: "#6b21a8", marginBottom: "12px" }}>
                {config?.faucet.claimAmount || "0"} Tokens
              </p>
              <p style={{ fontSize: "16px", color: "#15803d", fontWeight: "bold", marginBottom: "8px" }}>
                ✅ Token claim successful!
              </p>
              <a
                href={`https://sepolia.basescan.org/tx/${txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: "#15803d",
                  fontFamily: "monospace",
                  fontSize: "14px",
                  textDecoration: "none",
                  fontWeight: "600",
                  display: "inline-block",
                  wordBreak: "break-all"
                }}
              >
                View on BaseScan →
              </a>
            </div>
          )}

          {/* Success Message - ETH */}
          {ethTxHash && (
            <div style={{
              backgroundColor: "#dbeafe",
              border: "2px solid #0284c7",
              borderRadius: "16px",
              padding: "16px",
              marginBottom: "28px"
            }}>
              <p style={{ fontSize: "16px", color: "#075985", marginBottom: "8px", fontWeight: "500" }}>
                ETH Claim Amount
              </p>
              <p style={{ fontSize: "18px", fontWeight: "bold", color: "#0369a1", marginBottom: "12px" }}>
                {config?.eth.claimAmount || "0"} ETH
              </p>
              <p style={{ fontSize: "16px", color: "#0369a1", fontWeight: "bold", marginBottom: "8px" }}>
                ✅ ETH claim successful!
              </p>
              <a
                href={`https://sepolia.basescan.org/tx/${ethTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  color: "#0369a1",
                  fontFamily: "monospace",
                  fontSize: "14px",
                  textDecoration: "none",
                  fontWeight: "600",
                  display: "inline-block",
                  wordBreak: "break-all"
                }}
              >
                View on BaseScan →
              </a>
            </div>
          )}

          {/* Token Address */}
          <div style={{
            marginTop: "28px",
            paddingTop: "28px",
            borderTop: "2px solid #e5e7eb"
          }}>
            <p style={{ fontSize: "18px", color: "#4b5563", marginBottom: "8px" }}>Token Contract</p>
            <p style={{ fontSize: "16px", fontFamily: "monospace", color: "#374151", fontWeight: "600", wordBreak: "break-all" }}>
              {config?.token.address || "Loading..."}
            </p>
          </div>
        </div>

        {/* Footer */}
        <p style={{ 
          textAlign: "center", 
          color: "#4b5563", 
          fontSize: "18px",
          marginTop: "28px",
          fontWeight: "500"
        }}>
          Network: Base Sepolia • Testnet Only
        </p>
      </div>
    </div>
  );
}
