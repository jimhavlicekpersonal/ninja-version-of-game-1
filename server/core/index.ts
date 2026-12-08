/**
 * The server core: every multiplayer rule, independent of HTTP and of the
 * database. server/app.ts puts it behind HTTP; server/inProcess.ts calls it
 * directly. A future server can reuse it with other adapters.
 */
import { japanBalanceReport } from './japanBalance';
import * as complaints from './complaints';
import * as compliance from './compliance';
import * as account from './account';
import * as age from './age';
import * as admin from './admin';
import type { ServerContext } from './context';
import * as duels from './duels';
import * as friends from './friends';
import * as gangWars from './gangWars';
import * as squads from './squads';
import * as groves from './groves';
import * as names from './names';
import * as groveRaid from './groveRaid';
import * as identity from './identity';
import * as links from './links';
import * as moderation from './moderation';
import * as purchases from './purchases';
import * as pushTokens from './pushTokens';
import * as pvp from './pvp';
import * as retention from './retention';
import * as stats from './stats';
import * as statsLocal from './statsLocal';
import * as referrals from './referrals';
import * as sharedReplays from './sharedReplays';
import * as rules from './rules';
import * as village from './village';
import * as villageImport from './villageImport';

export type { ServerContext } from './context';
export { ApiError } from './context';

/** What a stricter age band takes away that age.ts cannot import itself (third verification fixes 2026-11-14). */
const bandEffects: age.BandEffects = {
  async leaveMemberships(ctx, me) {
    // Quiet: the notice does not name the player (as on account deletion), and a war's roster lock does not hold them.
    if (await ctx.repo.getMembership(me.id)) await groves.leaveGrove(ctx, me, { quiet: true });
    if (await ctx.repo.squadOf(me.id)) await squads.leave(ctx, me, { quiet: true });
  },
};

export function createCore(ctx: ServerContext) {
  return {
    ctx,
    hello: () => identity.hello(ctx),
    balance: () => identity.balance(ctx),
    postStats: (body: unknown) => stats.postStats(ctx, body),
    deleteStats: (install: unknown) => stats.deleteStats(ctx, install),
    /** Hourly: incremental since the growth batch 2026-11-14 (`statsLocal.ts`); `rollupStatsFull` re-reads every event. */
    rollupStats: () => statsLocal.rollupIncremental(ctx),
    rollupStatsFull: () => stats.rollupStats(ctx),
    statsReport: (days: unknown) => stats.statsReport(ctx, days),
    revenueReport: (days: unknown) => stats.revenueReport(ctx, days),
    register: (name: unknown) => identity.register(ctx, name),
    authenticate: (token: string | undefined) => identity.authenticate(ctx, token),
    me: (p: Parameters<typeof identity.playerView>[0]) => identity.playerView(p, ctx.now()),
    rename: identity.rename.bind(null, ctx),
    deleteAccount: account.deleteAccount.bind(null, ctx),
    friends: friends.friends.bind(null, ctx),
    lookupPlayer: friends.lookup.bind(null, ctx),
    playerByCode: friends.byCode.bind(null, ctx),
    friendRequest: friends.request.bind(null, ctx),
    answerFriendRequest: friends.answer.bind(null, ctx),
    cancelFriendRequest: friends.cancel.bind(null, ctx),
    unfriend: friends.unfriend.bind(null, ctx),
    setPrivacy: friends.setPrivacy.bind(null, ctx),
    platformFriends: friends.platformFriends.bind(null, ctx),
    duelTicket: duels.duelTicket.bind(null, ctx),
    reportDuel: duels.reportDuel.bind(null, ctx),
    duels: duels.duels.bind(null, ctx),
    setDuelLayout: duels.setDuelLayout.bind(null, ctx),
    challenge: duels.challenge.bind(null, ctx),
    challenges: duels.challenges.bind(null, ctx),
    squad: squads.mySquad.bind(null, ctx),
    createSquad: squads.createSquad.bind(null, ctx),
    squadInvite: squads.invite.bind(null, ctx),
    answerSquadInvite: squads.answerInvite.bind(null, ctx),
    leaveSquad: (me: Parameters<typeof squads.leave>[1]) => squads.leave(ctx, me),
    squadLeader: squads.handOver.bind(null, ctx),
    squadChat: squads.chat.bind(null, ctx),
    postSquadChat: squads.postChat.bind(null, ctx),
    squadRequests: squads.requests.bind(null, ctx),
    squadRequestTroops: squads.requestTroops.bind(null, ctx),
    squadDonate: squads.donate.bind(null, ctx),
    gangWar: gangWars.war.bind(null, ctx),
    gangWarQueue: gangWars.queue.bind(null, ctx),
    gangWarCancel: gangWars.cancelQueue.bind(null, ctx),
    gangWarBase: gangWars.refreshBase.bind(null, ctx),
    gangWarTicket: gangWars.warTicket.bind(null, ctx),
    gangWarAttack: gangWars.warAttack.bind(null, ctx),
    gangWarClaim: gangWars.claim.bind(null, ctx),
    /** Every few minutes: battle-day and 2-hours-left pushes (step 68). */
    gangWarReminders: (stillHeld?: import('../jobs').StillHeld) => gangWars.gangWarReminders(ctx, stillHeld),
    /** Start-up: give players from before unique names their name key (step 59). */
    migrateNames: () => names.migrateNames(ctx),
    links: links.links.bind(null, ctx),
    link: links.link.bind(null, ctx),
    unlink: links.unlink.bind(null, ctx),
    signIn: links.signIn.bind(null, ctx),
    /** Re-audit: account protections (age bands, deletion codes, notices, sessions, Sign in with Apple notifications). */
    // Third verification fixes 2026-11-14: in UNDER13_MODE=offline an under-13 statement also leaves the Alliance and Gang.
    stateAge: (me: Parameters<typeof age.stateAge>[1], body: Parameters<typeof age.stateAge>[2]) => age.stateAge(ctx, me, body, bandEffects),
    acceptRules: rules.acceptRules.bind(null, ctx),
    /** Compliance switches 2026-11-14 (routes in server/complianceRoutes.ts). */
    compliance: {
      view: compliance.complianceView.bind(null, ctx),
      acceptTerms: compliance.acceptTerms.bind(null, ctx),
      setConsumptionConsent: compliance.setConsumptionConsent.bind(null, ctx),
      setReplayPrivacy: compliance.setReplayPrivacy.bind(null, ctx),
      replayPrivacy: compliance.replayPrivacyView.bind(null, ctx),
      checkUnder13Online: compliance.checkUnder13Online.bind(null, ctx),
      under13Mode: () => compliance.under13Mode(ctx),
    },
    deletionCode: account.deletionCode.bind(null, ctx),
    notices: moderation.notices.bind(null, ctx),
    markNoticesRead: moderation.markNoticesRead.bind(null, ctx),
    revokeOtherSessions: links.revokeOthers.bind(null, ctx),
    appleSignInNotification: (body: { payload?: unknown } | undefined) => links.appleSignInNotification(ctx, body),
    authNonce: () => links.issueNonce(ctx),
    submitComplaint: (body: unknown) => complaints.submitComplaint(ctx, body as never),
    signOutDevice: links.signOutDevice.bind(null, ctx),
    rotateToken: links.rotateToken.bind(null, ctx),
    /** Hourly with retention: extra device tokens unused for 400 days. */
    pruneTokens: () => links.pruneTokens(ctx),
    getVillage: village.getVillage.bind(null, ctx),
    startVillage: village.startVillage.bind(null, ctx),
    importVillage: villageImport.importVillage.bind(null, ctx),
    villageCommands: village.applyCommands.bind(null, ctx),
    ledger: village.ledger.bind(null, ctx),
    report: moderation.report.bind(null, ctx),
    block: moderation.block.bind(null, ctx),
    unblock: moderation.unblock.bind(null, ctx),
    blocks: moderation.blocks.bind(null, ctx),
    requestDeletion: account.requestDeletion.bind(null, ctx),
    purchaseIntent: purchases.purchaseIntent.bind(null, ctx),
    releaseIntent: purchases.releaseIntent.bind(null, ctx),
    redeem: purchases.redeem.bind(null, ctx),
    purchaseHistory: purchases.purchaseHistory.bind(null, ctx),
    appleNotification: purchases.appleNotification.bind(null, ctx),
    googleNotification: purchases.googleNotification.bind(null, ctx),
    webCheckout: purchases.webCheckout.bind(null, ctx),
    webCheckoutStatus: purchases.webCheckoutStatus.bind(null, ctx),
    webPrices: purchases.webPrices.bind(null, ctx),
    paddleNotification: purchases.paddleNotification.bind(null, ctx),
    /** Hourly: Google's Voided Purchases API since `since`. */
    pollVoided: purchases.pollVoided.bind(null, ctx),
    putPushToken: pushTokens.putPushToken.bind(null, ctx),
    deletePushToken: pushTokens.deletePushToken.bind(null, ctx),
    uploadBase: pvp.uploadBase.bind(null, ctx),
    match: pvp.match.bind(null, ctx),
    attack: pvp.attack.bind(null, ctx),
    startAttack: pvp.startAttack.bind(null, ctx),
    voidAttack: pvp.voidAttack.bind(null, ctx),
    defenses: pvp.defenses.bind(null, ctx),
    leaderboard: pvp.leaderboard.bind(null, ctx),
    powerLeaderboard: pvp.powerLeaderboard.bind(null, ctx),
    listGroves: groves.listGroves.bind(null, ctx),
    createGrove: groves.createGrove.bind(null, ctx),
    joinGrove: groves.joinGrove.bind(null, ctx),
    leaveGrove: groves.leaveGrove.bind(null, ctx),
    myGrove: groves.myGrove.bind(null, ctx),
    chat: groves.chat.bind(null, ctx),
    postChat: groves.postChat.bind(null, ctx),
    requests: groves.requests.bind(null, ctx),
    requestTroops: groves.requestTroops.bind(null, ctx),
    donate: groves.donate.bind(null, ctx),
    inbox: groves.inbox.bind(null, ctx),
    ackInbox: groves.ackInbox.bind(null, ctx),
    raid: groveRaid.raid.bind(null, ctx),
    raidTicket: groveRaid.raidTicket.bind(null, ctx),
    raidAttack: groveRaid.raidAttack.bind(null, ctx),
    claimRaid: groveRaid.claimRaid.bind(null, ctx),
    /** Retention: old replays, tickets and unreferenced base versions. */
    prune: (stillHeld?: import('../jobs').StillHeld) => retention.prune(ctx, stillHeld),
    pruneDormant: (stillHeld?: import('../jobs').StillHeld) => retention.pruneDormant(ctx, stillHeld),
    /** Growth batch 2026-11-14 (routes in server/routes/growth.ts). */
    growth: {
      referrals: (me: Parameters<typeof referrals.view>[1]) => referrals.view(ctx, me),
      linkReferral: referrals.link.bind(null, ctx),
      claimReferrals: referrals.claim.bind(null, ctx),
      shareReplay: sharedReplays.share.bind(null, ctx),
      sharedReplay: sharedReplays.get.bind(null, ctx),
      myReplays: sharedReplays.mine.bind(null, ctx),
      deleteSharedReplay: sharedReplays.remove.bind(null, ctx),
      statsLocalReport: statsLocal.statsLocalReport.bind(null, ctx),
      statsFunnel: statsLocal.statsFunnel.bind(null, ctx),
      battleOutcomes: statsLocal.battleOutcomes.bind(null, ctx),
    },
    /** Staff only (the admin API in server/app.ts). */
    admin: {
      deletionQueue: account.deletionQueue.bind(null, ctx),
      resolveDeletion: account.resolveDeletion.bind(null, ctx),
      reportQueue: moderation.reportQueue.bind(null, ctx),
      resolveReport: moderation.resolveReport.bind(null, ctx),
      search: admin.search.bind(null, ctx),
      player: admin.detail.bind(null, ctx),
      sessions: admin.sessions.bind(null, ctx),
      revokeSessions: admin.revokeSessions.bind(null, ctx),
      resetHonor: admin.resetHonor.bind(null, ctx),
      suspects: admin.suspects.bind(null, ctx),
      pairs: admin.pairs.bind(null, ctx),
      reverseRaids: admin.reverseRaids.bind(null, ctx),
      nameClashes: admin.nameClashes.bind(null, ctx),
      adjust: admin.adjust.bind(null, ctx),
      ban: admin.ban.bind(null, ctx),
      resetRating: admin.resetRating.bind(null, ctx),
      resetAge: admin.resetAge.bind(null, ctx),
      actions: admin.actions.bind(null, ctx),
      rename: admin.rename.bind(null, ctx),
      releaseImportHold: admin.releaseImportHold.bind(null, ctx),
      japanBalance: japanBalanceReport.bind(null, ctx),
      complaintQueue: complaints.complaintQueue.bind(null, ctx),
      resolveComplaint: complaints.resolveComplaint.bind(null, ctx),
    },
  };
}

export type ServerCore = ReturnType<typeof createCore>;
