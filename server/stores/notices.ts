/** Helpers both adapters share: store notifications that set refund state, and Alliance notices that name a player. */

/** Store notifications that set a purchase's refund state (backend A29: the latest by signed time wins). */
export const STATE_NOTICES = new Set(['REFUND', 'REVOKE', 'REFUND_REVERSED']);

// The Alliance notices that name a player: shared with the game, which hides those naming a blocked player (API-1).
export { nameNoticePatterns, noticesNaming, renamedNotice } from '../../src/backend/social/allianceNotices';
