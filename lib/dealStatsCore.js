// Daily counts per product (no database): the id of a row, how long rows are kept, and which counter a reaction adds to.
import { istToday } from "./dealsCore.js";

export const STAT_KEEP_DAYS = 400; // a bit over a year
export const statId = (dealId, day) => `${dealId}:${day}`;
export const statPurgeAt = (now = new Date()) => new Date(now.getTime() + STAT_KEEP_DAYS * 86_400_000);
/** like → likes, unlike → unlikes, share → shares, directions → directions (the map opened from this product); a click isn't counted here (the trending page ignores clicks). */
export const STAT_FIELD = { like: "likes", unlike: "unlikes", share: "shares", directions: "directions" };
export const statDay = (date = new Date()) => istToday(date);
