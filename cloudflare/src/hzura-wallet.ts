/**
 * HZURA Casino API — seamless wallet callback.
 *
 * HZURA sends signed JSON POSTs (BALANCE / DEBIT / CREDIT / ROLLBACK) to
 * `POST /casino/hzura/wallet` and expects an answer within 3.5 seconds.
 * Contract: https://www.hzura.com/developers/casino-api#seamless
 *
 * Signature: X-Hzura-Signature = HMAC-SHA256(secret, `${X-Hzura-Timestamp}.${rawBody}`),
 * lowercase hex, timestamp in Unix seconds (reject when > 300 s away).
 *
 * Storage: one Durable Object holds simulated USD balances so the free HZURA
 * sandbox can be tested end to end before the real coin-wallet integration.
 * Each sandbox player starts with a fake balance (default $1,000.00); the
 * production wallet will answer from the Sigo coin ledger instead.
 */

export interface HzuraWalletEnv {
  HZURA_WALLET_SIGNING_SECRET?: string;
  HZURA_WALLET?: DurableObjectNamespace;
  HZURA_SANDBOX_START_CENTS?: string;
}

const DEFAULT_START_CENTS = 100_000;
const TIMESTAMP_TOLERANCE_SECONDS = 300;
const MAX_BODY_BYTES = 2048;
const PLAYER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const TX_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

type WalletOperation = "BALANCE" | "DEBIT" | "CREDIT" | "ROLLBACK";

interface WalletCommand {
  operation: WalletOperation;
  player_id: string;
  transaction_id: string | null;
  reference_transaction_id: string | null;
  amount_cents: number | null;
}

interface TxRecord {
  operation: "DEBIT" | "CREDIT" | "ROLLBACK";
  player_id: string;
  amount_cents: number;
  outcome: "applied" | "refused";
  balance_cents?: number;
  error?: string;
  message?: string;
  status?: number;
}

function walletJson(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Parses a USD amount ("10.00", "0.00", 10) into integer cents. */
function parseAmountToCents(value: unknown): number | null {
  let text: string;
  if (typeof value === "number" && Number.isFinite(value)) text = String(value);
  else if (typeof value === "string") text = value.trim();
  else return null;
  const match = /^(\d{1,12})(?:\.(\d{1,8}))?$/.exec(text);
  if (!match) return null;
  const fraction = match[2] ?? "";
  // USD has two decimals; reject non-zero sub-cent digits.
  if (fraction.length > 2 && /[1-9]/.test(fraction.slice(2))) return null;
  const cents = Number(match[1]) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, data: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, data);
  return Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Worker entry for `POST /casino/hzura/wallet`. */
export async function handleHzuraWalletCallback(req: Request, env: HzuraWalletEnv): Promise<Response> {
  const secret = env.HZURA_WALLET_SIGNING_SECRET;
  if (!secret) {
    return walletJson({ error: "wallet_not_configured", message: "Wallet signing secret is not set" }, 503);
  }

  const rawBytes = new Uint8Array(await req.arrayBuffer());
  if (rawBytes.length > MAX_BODY_BYTES) {
    return walletJson({ error: "invalid_request", message: "Body is too large" }, 400);
  }

  const timestamp = req.headers.get("x-hzura-timestamp") ?? "";
  const signature = (req.headers.get("x-hzura-signature") ?? "").toLowerCase();
  const timestampNumber = Number(timestamp);
  if (!timestamp || !Number.isFinite(timestampNumber)) {
    return walletJson({ error: "invalid_signature", message: "Missing or invalid timestamp" }, 401);
  }
  if (Math.abs(Date.now() / 1000 - timestampNumber) > TIMESTAMP_TOLERANCE_SECONDS) {
    return walletJson({ error: "invalid_signature", message: "Timestamp is outside the tolerance window" }, 401);
  }

  const prefix = new TextEncoder().encode(`${timestamp}.`);
  const signedPayload = new Uint8Array(prefix.length + rawBytes.length);
  signedPayload.set(prefix, 0);
  signedPayload.set(rawBytes, prefix.length);
  const expected = await hmacSha256Hex(secret, signedPayload);
  if (!signature || !safeEqual(signature, expected)) {
    return walletJson({ error: "invalid_signature", message: "Signature does not match" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(rawBytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return walletJson({ error: "invalid_request", message: "Body must be a JSON object" }, 400);
  }

  const operation = body.operation;
  if (operation !== "BALANCE" && operation !== "DEBIT" && operation !== "CREDIT" && operation !== "ROLLBACK") {
    return walletJson({ error: "invalid_request", message: "Unknown operation" }, 400);
  }

  const playerId = body.player_id;
  if (typeof playerId !== "string" || !PLAYER_ID_PATTERN.test(playerId)) {
    return walletJson({ error: "invalid_request", message: "Invalid player_id" }, 400);
  }

  if (body.currency !== "USD") {
    return walletJson({ error: "invalid_request", message: "Unsupported currency" }, 400);
  }

  let transactionId: string | null = null;
  let referenceTransactionId: string | null = null;
  let amountCents: number | null = null;

  if (operation !== "BALANCE") {
    if (typeof body.transaction_id !== "string" || !TX_ID_PATTERN.test(body.transaction_id)) {
      return walletJson({ error: "invalid_request", message: "Invalid transaction_id" }, 400);
    }
    transactionId = body.transaction_id;
    amountCents = parseAmountToCents(body.amount);
    if (amountCents === null) {
      return walletJson({ error: "invalid_request", message: "Invalid amount" }, 400);
    }
  }

  if (operation === "ROLLBACK") {
    if (typeof body.reference_transaction_id !== "string" || !TX_ID_PATTERN.test(body.reference_transaction_id)) {
      return walletJson({ error: "invalid_request", message: "Invalid reference_transaction_id" }, 400);
    }
    referenceTransactionId = body.reference_transaction_id;
  }

  const namespace = env.HZURA_WALLET;
  if (!namespace) {
    return walletJson({ error: "wallet_not_configured", message: "Wallet storage is not bound" }, 503);
  }

  const command: WalletCommand = {
    operation,
    player_id: playerId,
    transaction_id: transactionId,
    reference_transaction_id: referenceTransactionId,
    amount_cents: amountCents,
  };
  const stub = namespace.get(namespace.idFromName("sandbox-usd-v1"));
  return await stub.fetch("https://hzura-wallet.internal/apply", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(command),
  });
}

/** Sandbox USD wallet for the HZURA seamless-wallet contract. */
export class HzuraSandboxWallet {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: HzuraWalletEnv,
  ) {}

  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/apply") {
      return walletJson({ error: "not_found" }, 404);
    }
    let command: WalletCommand;
    try {
      command = (await request.json()) as WalletCommand;
    } catch {
      return walletJson({ error: "invalid_request" }, 400);
    }
    return await this.state.storage.transaction(async (txn) => {
      const balanceKey = `bal:${command.player_id}`;
      let balance = await txn.get<number>(balanceKey);
      if (typeof balance !== "number") {
        balance = this.startCents();
        await txn.put(balanceKey, balance);
      }

      if (command.operation === "BALANCE") {
        return walletJson({ balance: formatCents(balance) });
      }

      const txid = command.transaction_id as string;
      const txKey = `tx:${txid}`;
      const existing = await txn.get<TxRecord>(txKey);
      if (existing) {
        if (existing.outcome === "refused") {
          return walletJson({ error: existing.error, message: existing.message }, existing.status ?? 400);
        }
        return walletJson({ balance: formatCents(balance), transaction_id: txid });
      }

      if (command.operation === "DEBIT") {
        const amount = command.amount_cents as number;
        const refundMarker = await txn.get<{ rollback_txid: string }>(`rb:${txid}`);
        if (refundMarker) {
          const record: TxRecord = {
            operation: "DEBIT",
            player_id: command.player_id,
            amount_cents: amount,
            outcome: "refused",
            error: "invalid_request",
            message: "Transaction was already refunded",
            status: 400,
          };
          await txn.put(txKey, record);
          return walletJson({ error: record.error, message: record.message }, 400);
        }
        if (amount > balance) {
          const record: TxRecord = {
            operation: "DEBIT",
            player_id: command.player_id,
            amount_cents: amount,
            outcome: "refused",
            error: "insufficient_balance",
            message: "Balance is too low",
            status: 409,
          };
          await txn.put(txKey, record);
          return walletJson({ error: "insufficient_balance", message: "Balance is too low" }, 409);
        }
        balance -= amount;
        await txn.put(balanceKey, balance);
        const record: TxRecord = {
          operation: "DEBIT",
          player_id: command.player_id,
          amount_cents: amount,
          outcome: "applied",
          balance_cents: balance,
        };
        await txn.put(txKey, record);
        return walletJson({ balance: formatCents(balance), transaction_id: txid });
      }

      if (command.operation === "CREDIT") {
        const amount = command.amount_cents as number;
        balance += amount;
        await txn.put(balanceKey, balance);
        const record: TxRecord = {
          operation: "CREDIT",
          player_id: command.player_id,
          amount_cents: amount,
          outcome: "applied",
          balance_cents: balance,
        };
        await txn.put(txKey, record);
        return walletJson({ balance: formatCents(balance), transaction_id: txid });
      }

      // ROLLBACK: refunds the DEBIT named in reference_transaction_id.
      const reference = command.reference_transaction_id as string;
      const debit = await txn.get<TxRecord>(`tx:${reference}`);
      const refundMarkerKey = `rb:${reference}`;
      const refunded = await txn.get<{ rollback_txid: string }>(refundMarkerKey);
      if (debit && debit.outcome === "applied" && debit.operation === "DEBIT" && debit.player_id === command.player_id) {
        if (!refunded) {
          balance += debit.amount_cents;
          await txn.put(balanceKey, balance);
          await txn.put(refundMarkerKey, { rollback_txid: txid });
        }
      } else if (!debit && !refunded) {
        // Rollback arrived before its DEBIT: remember the id so the late DEBIT is refused.
        await txn.put(refundMarkerKey, { rollback_txid: txid });
      }
      const record: TxRecord = {
        operation: "ROLLBACK",
        player_id: command.player_id,
        amount_cents: command.amount_cents ?? 0,
        outcome: "applied",
        balance_cents: balance,
      };
      await txn.put(txKey, record);
      return walletJson({ balance: formatCents(balance), transaction_id: txid });
    });
  }

  private startCents(): number {
    const configured = Number(this.env.HZURA_SANDBOX_START_CENTS);
    return Number.isSafeInteger(configured) && configured >= 0 ? configured : DEFAULT_START_CENTS;
  }
}
