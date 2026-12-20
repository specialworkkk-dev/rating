// The key that signs scan tickets. Only the server has it. No key = no tickets (ratings still work, they just
// can't count toward the burn once the ticket rule is on).
export const ticketSecret = () => process.env.TICKET_SECRET || process.env.AUTH_SECRET || "";
