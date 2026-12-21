import { cache } from "react";
import Feedback from "@/models/Feedback";

/**
 * Unread messages for a shop. cache(): the header and the page both ask for it on the same screen,
 * and it is looked up once per request, not twice.
 */
export const unreadFeedback = cache(async (shopId) => Feedback.countDocuments({ shopId, isRead: false }).exec()); // a real promise: a query object can only be awaited once
