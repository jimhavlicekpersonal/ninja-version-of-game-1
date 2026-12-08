/**
 * Ports: what the game needs from a multiplayer server, as plain async
 * interfaces. The game only talks to these. Adapters implement them:
 *   - HttpServerAdapter (src/net/httpAdapter.ts): any server speaking the
 *     protocol in protocol.ts over HTTPS (ours, or a future one).
 *   - InProcessServerAdapter (server/inProcess.ts): calls our server core
 *     directly, for tests and local sandboxes.
 */
import { rememberServerMessage } from '../../../locales/runtime';
import type { AuthNonceResponse, AgeRequest, AgeResponse, RulesRequest, RulesResponse, AttackResponse, AttackStartResponse, BalanceResponse, BattleSubmission, BlocksResponse, ChallengeView, ChallengesResponse, ChatResponse, ChatView, CommandBatch, CommandBatchResponse, DefensesResponse, DeletionCodeResponse, DonateRequest, DonateResponse, DuelLayoutRequest, DuelReportResponse, DuelTicketRequest, DuelTicketResponse, DuelsResponse, ErrorCode, FriendRequestBody, MessageRef, FriendRequestResult, FriendsResponse, GangWarAttackResponse, GangWarClaimResponse, GangWarResponse, GangWarTicketRequest, GangWarTicketResponse, GauntletBoardResponse, GroveView, GrovesResponse, HelloResponse, InboxResponse, IntentReleaseRequest, IntentReleaseResponse, LeaderboardResponse, LedgerResponse, LinkCredential, LinkProvider, LinksResponse, MatchResponse, NoticesResponse, PlatformFriendsRequest, PlatformFriendsResponse, PlayerCard, PlayerView, PowerLeaderboardResponse, PrivacyRequest, PurchaseHistoryResponse, PurchaseIntentRequest, PurchaseIntentResponse, PushTokenRequest, RaidAttackResponse, RaidClaimResponse, RaidTicketResponse, RaidView, RedeemRequest, RedeemResponse, RegisterResponse, ReportRequest, ReportResponse, RequestView, RequestsResponse, RevokeOthersResponse, SquadResponse, UploadBaseRequest, VillageResponse } from './protocol';

/** A failed server call, with the protocol error code. */
export class ServerError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'network',
    message: string,
    /**
     * The message as codes (`ErrorBody.key`/`params`/`more`), when the server sent them and this build
     * knows every code; the English `message` is also remembered with them (`rememberServerMessage`), so
     * every display path shows them in the player's language.
     */
    readonly parts?: MessageRef[],
  ) {
    super(message);
    if (parts?.length) rememberServerMessage(message, parts);
  }
  /**
   * Network problems, server hiccups and rate limits can be retried later;
   * rule violations cannot. (A rate-limited battle report stays in the outbox
   * instead of becoming a practice result.)
   */
  get retryable(): boolean {
    return this.code === 'network' || this.code === 'rate_limited' || this.status >= 500;
  }
}

interface IdentityPort {
  hello(): Promise<HelloResponse>;
  /** The signed balance bundle (step 76); servers without the feature have none. Optional so test ports can leave it out. */
  balance?(): Promise<BalanceResponse>;
  register(name: string): Promise<RegisterResponse>;
  me(): Promise<PlayerView>;
  rename(name: string): Promise<PlayerView>;
  /** Delete this player's online account on the server, then forget its credentials on this device. */
  deleteAccount(): Promise<void>;
  /** Forget this device's credentials here only (a token the server no longer accepts). */
  forgetIdentity?(): void;
  /** Friends (roadmap step 59; servers with the `friends` feature). */
  friends(): Promise<FriendsResponse>;
  /** One player by exact name (404 when there is none, or they hide from name search). */
  lookupPlayer(name: string): Promise<PlayerCard>;
  playerByCode(code: string): Promise<PlayerCard>;
  sendFriendRequest(req: FriendRequestBody): Promise<FriendRequestResult>;
  answerFriendRequest(id: string, accept: boolean): Promise<void>;
  cancelFriendRequest(id: string): Promise<void>;
  unfriend(playerId: string): Promise<void>;
  setPrivacy(req: PrivacyRequest): Promise<FriendsResponse>;
  /** Step 61: which of my platform friends play Kagemura. */
  platformFriends(req: PlatformFriendsRequest): Promise<PlatformFriendsResponse>;
  /** Friendly Duels (step 62; feature `duels`). */
  duelTicket(req: DuelTicketRequest): Promise<DuelTicketResponse>;
  reportDuel(sub: BattleSubmission): Promise<DuelReportResponse>;
  duels(since?: number): Promise<DuelsResponse>;
  setDuelLayout(req: DuelLayoutRequest): Promise<void>;
  challenge(friendId: string): Promise<ChallengeView>;
  challenges(): Promise<ChallengesResponse>;
  /** Gangs (step 63; feature `gangs`). */
  squad(): Promise<SquadResponse>;
  createSquad(name: string): Promise<SquadResponse>;
  squadInvite(friendId: string): Promise<SquadResponse>;
  answerSquadInvite(id: string, accept: boolean): Promise<SquadResponse>;
  leaveSquad(): Promise<SquadResponse>;
  squadLeader(playerId: string): Promise<SquadResponse>;
  squadChat(after?: string): Promise<ChatResponse>;
  postSquadChat(text: string): Promise<ChatView>;
  squadRequests(): Promise<RequestsResponse>;
  squadRequestTroops(capacity: number): Promise<RequestView>;
  squadDonate(requestId: string, req: DonateRequest): Promise<DonateResponse>;
  /** Gang Wars (steps 65-66; feature `gang-wars`). */
  gangWar(): Promise<GangWarResponse>;
  gangWarQueue(): Promise<GangWarResponse>;
  gangWarCancel(): Promise<GangWarResponse>;
  gangWarBase(): Promise<GangWarResponse>;
  gangWarTicket(req: GangWarTicketRequest): Promise<GangWarTicketResponse>;
  gangWarAttack(sub: BattleSubmission): Promise<GangWarAttackResponse>;
  gangWarClaim(warId: string): Promise<GangWarClaimResponse>;
  /** Linked sign-ins (roadmap step 24). */
  links(): Promise<LinksResponse>;
  link(provider: LinkProvider, credential: LinkCredential): Promise<LinksResponse>;
  unlink(provider: LinkProvider): Promise<LinksResponse>;
  /** Become the player linked to this sign-in on this device (its own token; other devices keep theirs). */
  signIn(provider: LinkProvider, credential: LinkCredential, device?: string): Promise<RegisterResponse>;
}

interface PvpPort {
  uploadBase(req: UploadBaseRequest): Promise<void>;
  /** Null when there is nobody to attack right now. */
  match(): Promise<MatchResponse | null>;
  submitAttack(sub: BattleSubmission): Promise<AttackResponse>;
  /** The player tapped Attack: the raid now counts and its seed is sent (feature `attack-commit`, re-audit; seed: protocol 10). */
  startAttack?(ticket: string, stake?: number): Promise<AttackStartResponse>;
  /** Leave a scouted base without attacking (only before it started). */
  voidAttack?(ticket: string): Promise<{ voided: boolean }>;
  defenses(since: number): Promise<DefensesResponse>;
  leaderboard(limit?: number): Promise<LeaderboardResponse>;
  /** The Power Ranking (roadmap step 31). */
  powerLeaderboard(limit?: number): Promise<PowerLeaderboardResponse>;
  /** REQ-B: the week's Gauntlet among friends and Gang mates (feature `gauntlet-board`). */
  gauntletBoard?(key: string): Promise<GauntletBoardResponse>;
}

interface GrovePort {
  listGroves(query?: string): Promise<GrovesResponse>;
  createGrove(name: string): Promise<GroveView>;
  joinGrove(id: string): Promise<GroveView>;
  leaveGrove(): Promise<void>;
  /** API-1: the leader removes a member (feature `alliance-remove`); the Alliance as the leader now sees it. */
  removeGroveMember(playerId: string): Promise<GroveView>;
  /** Null when the player is not in a Grove. */
  myGrove(): Promise<GroveView | null>;
  chat(after?: string): Promise<ChatResponse>;
  postChat(text: string): Promise<ChatView>;
  requests(): Promise<RequestsResponse>;
  requestTroops(capacity: number): Promise<RequestView>;
  donate(requestId: string, req: DonateRequest): Promise<DonateResponse>;
  inbox(): Promise<InboxResponse>;
  ackInbox(ids: string[]): Promise<void>;
}

interface GroveRaidPort {
  raid(): Promise<RaidView>;
  raidTicket(target: number): Promise<RaidTicketResponse>;
  submitRaidAttack(sub: BattleSubmission): Promise<RaidAttackResponse>;
  claimRaid(week: number): Promise<RaidClaimResponse>;
}

/** A village kept on the server (roadmap Phase 2; feature `server-economy`). */
interface VillagePort {
  /** Null when this player's village lives on the device. */
  getVillage(): Promise<VillageResponse | null>;
  /** Start keeping a (new) village on the server, or get the one there. */
  startVillage(): Promise<VillageResponse>;
  /** Move this device's village to the server (once; refused if it could not exist at its Keep). */
  importVillage(file: unknown): Promise<VillageResponse>;
  sendCommands(batch: CommandBatch): Promise<CommandBatchResponse>;
  ledger(limit?: number): Promise<LedgerResponse>;
}

/** Store purchases checked by the server (roadmap Phase 4; features `purchases-apple`, `purchases-google`). */
interface PurchasePort {
  purchaseIntent(req: PurchaseIntentRequest): Promise<PurchaseIntentResponse>;
  /** A purchase was cancelled or is pending (GLOBAL-005). */
  releaseIntent(req: IntentReleaseRequest): Promise<IntentReleaseResponse>;
  redeem(req: RedeemRequest): Promise<RedeemResponse>;
  purchaseHistory(): Promise<PurchaseHistoryResponse>;
}

/** Server-sent push (roadmap step 40; feature `push`). */
interface PushPort {
  putPushToken(req: PushTokenRequest): Promise<void>;
  deletePushToken(token: string): Promise<void>;
}

/** Reports and blocks (Apple 1.2). */
interface ModerationPort {
  report(req: ReportRequest): Promise<ReportResponse>;
  block(playerId: string): Promise<void>;
  unblock(playerId: string): Promise<void>;
  blocks(): Promise<BlocksResponse>;
}

/**
 * Account protections (re-audit: minors, deletion, notices, sessions). Optional,
 * so test ports and adapters for older servers can leave them out; the game
 * also checks the server's features (`age-bands`, `deletion-codes`, `notices`,
 * `sessions`) before calling.
 */
interface AccountPort {
  stateAge?(req: AgeRequest): Promise<AgeResponse>;
  /** Report section 5 step 7 (feature `rules-acceptance`): this account accepted the community rules. */
  acceptRules?(req: RulesRequest): Promise<RulesResponse>;
  deletionCode?(): Promise<DeletionCodeResponse>;
  notices?(): Promise<NoticesResponse>;
  markNoticesRead?(ids: string[]): Promise<void>;
  revokeOtherSessions?(): Promise<RevokeOthersResponse>;
  /** Backend A15 (feature `signin-nonce`): a one-time nonce for the next Apple/Google sign-in. */
  authNonce?(): Promise<AuthNonceResponse>;
  /** Backend A16 (feature `session-control`): sign out this device; `409 conflict` when it holds the account's last key. */
  signOutDevice?(): Promise<void>;
  /**
   * Backend A16 (feature `session-control`): replace this device's token. True once the new token answered a
   * request (the server then forgets the old one); false when the answer was lost, so the old token stays in use
   * and the new one is kept aside for a 401 (a confirmation the server saw but whose answer never arrived).
   */
  rotateToken?(): Promise<boolean>;
}

/** Everything a multiplayer server provides. */
export interface ServerPort extends IdentityPort, PvpPort, GrovePort, GroveRaidPort, ModerationPort, VillagePort, PurchasePort, PushPort, AccountPort {
  /** Human-readable, e.g. the server URL. */
  readonly label: string;
  /** Credentials for this device's player, if registered. */
  hasIdentity(): boolean;
  /**
   * The app may be killed from now on (GLOBAL-010, 2026-11-16 ledger P7-19): small writes go with `keepalive`, so
   * the browser finishes them after the page is gone. `false` when it is back.
   */
  leaving?(on: boolean): void;
}
