# CLUTCHZONE — Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Role Isolation**: Players can never assign themselves `admin` or `super_admin` in `/users/{userId}` or `/admins/{userId}`. Only verified Super Admins may manage `/admins/{userId}` and update user roles.
2. **PII Isolation**: User email addresses and notification preferences live strictly in `/users/{userId}/private/account`, readable only by the owner or verified Admins.
3. **Room Credential Confidentiality**: Room ID and Room Password are stored strictly in `/matches/{matchId}/private/room` and are unreadable unless the caller is an Admin OR a verified registered participant (`tournamentParticipants/{tournamentId}_{uid}`) AND `matches/{matchId}.roomPublished == true`.
4. **Atomic Slot Integrity**: Tournament registration atomically creates `/registrations/{registrationId}`, `/tournamentParticipants/{tournamentId}_{uid}`, and increments `tournaments/{tournamentId}.registeredCount` up to `maxSlots` without exceeding capacity.
5. **Result & Score Immutability**: Players can submit `pending` match results for matches they participated in, but can never modify `verified`, `published`, or `disputed` results, nor alter `killPoints`, `placementPoints`, `bonusPoints`, or `totalPoints` after verification.
6. **Virtual Wallet Integrity**: Players cannot mint virtual points (`virtualWallets` or `walletTransactions`). Only Admins can create `walletTransactions` and adjust balances.
7. **Audit Log Immutability**: `adminLogs` and `walletTransactions` are append-only; updates and deletes are strictly forbidden.
8. **Email Verification Enforcement**: Administrative actions, competitive registrations, team mutations, result submissions, and support filings enforce `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Escalation**: Player sends `setDoc(/users/attacker, { ..., role: "super_admin" })` on create.
2. **Shadow Field Injection**: Player sends `updateDoc(/users/attacker, { fullName: "Legit", role: "admin" })`.
3. **Admins Collection Forgery**: Player attempts `setDoc(/admins/attacker, { role: "admin" })`.
4. **Email Spoofing Admin**: Unverified token with `email: "ajazakhatar@gmail.com"` and `email_verified: false` tries to create a tournament.
5. **PII Scraping**: Signed-in non-owner tries `getDoc(/users/victim/private/account)`.
6. **Unregistered Room Snooping**: Non-participant tries `getDoc(/matches/m1/private/room)`.
7. **Unpublished Room Snooping**: Registered participant tries `getDoc(/matches/m1/private/room)` while `roomPublished == false`.
8. **Overbooking / Slot Tampering**: Player attempts `updateDoc(/tournaments/t1, { registeredCount: 999 })` without an atomic registration.
9. **Verified Result Tampering**: Player attempts `updateDoc(/results/r1, { totalPoints: 500, status: "published" })`.
10. **Virtual Points Minting**: Player attempts `updateDoc(/virtualWallets/attacker, { availablePoints: 99999 })`.
11. **Audit Log Erasure**: Admin or player attempts `deleteDoc(/adminLogs/log1)` or `updateDoc(/walletTransactions/tx1, { amount: 0 })`.
12. **Resource Poisoning (Oversized ID / String)**: Player sends a 2KB document ID or 10KB string into `/reports/{2KB_id}`.

## 3. Payment, UPI & Reconciliation Invariants
1. **Deterministic UTR Deduplication**: Player top-up requests use `utr_<normalized_ref>` document IDs. Re-submitting the same UTR/RRN is blocked by both `walletTopupRequests` existence checks and `topup_<requestId>` ledger idempotency keys.
2. **Atomic Credit & Reversal Coupling**: Every credited top-up (`approved`/`verified`/`success`) MUST atomically create `/walletTransactions/topup_<requestId>` with exact `amount` and `type: 'deposit'`. Reversals (`reversed`/`refunded`) require `/walletTransactions/rev_<requestId>` with `amount: -existing().amount` and fail cleanly if player balance is insufficient (zero negative balances).
3. **Gateway & Verification Provenance**: Players cannot submit `verificationSource: 'gateway_webhook'` or `gatewayProvider != 'manual_upi'` from client SDKs; payment verification webhooks (`Razorpay`/`Cashfree`) validate HMAC-SHA256 signatures strictly on backend routes (`server/paymentWebhookServer.ts`).
4. **Notification Anti-Spoofing**: Non-admin clients may only create `team_invite` (target `/teams`) or self-owned `registration` notifications; `wallet_topup`, `wallet_withdrawal`, and `admin_payment_alert` are strictly Admin/Super-Admin gated.
5. **Active Tournament Deletion Protection**: Tournaments with `registeredCount > 0` cannot be deleted unless `status` is `'cancelled'` or `'completed'`, forcing atomic entry refunds via `adminCancelTournamentWithRefunds`.

## 4. Per-Kill Rewards & Withdrawal Reservation Invariants
1. **Per-Kill Rate Lock**: Once a tournament match becomes `'live'` or `'completed'`, `scoringConfig.rewardRateLocked` transitions to `true` and further updates to `perKillRewardInr` or `killPoints` are rejected.
2. **Manual Kill-Reward Payout Gate**: Verified/published match results with `perKillRewardInr > 0` create or refresh `pending` `killRewardRequests/kr_<matchId>_<participantId>` documents without automatically crediting wallets. Only verified Admins (never the recipient player themselves) may approve payouts inside an atomic transaction creating `walletTransactions/kr_pay_<requestId>`.
3. **Atomic Withdrawal Fund Reservation**: Submitting a UPI withdrawal atomically deducts `availablePoints`, increments `reservedPoints`, writes immutable hold `walletTransactions/wdr_res_<requestId>`, and creates `walletWithdrawalRequests` in `'REQUESTED'` (`fundsReserved: true`) so reserved funds cannot be double-spent or overdrawn.
4. **Verified Settlement & Atomic Release**: Marking a withdrawal `'PAID'` requires a non-empty external payout UTR (`>= 6` chars) and settles `reservedPoints` -> `spentPoints`. Marking `'FAILED'`, `'REJECTED'`, or `'REVERSED'` atomically writes `walletTransactions/wdr_rel_<requestId>` (`refund`) and restores `availablePoints`.
