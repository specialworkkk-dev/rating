const MIN_PASSWORD = 12; // a team member can reach a lot, like the super admin

/** The rule for a team member's password: 12 or more characters, and 72 bytes at most (bcrypt only reads the first 72). Returns a message or null. */
export function checkTeamPassword(pw) {
  if (typeof pw !== "string" || pw.length < MIN_PASSWORD) return `The password must be at least ${MIN_PASSWORD} characters`;
  if (Buffer.byteLength(pw) > 72) return "That password is too long. Please use 72 bytes or fewer (about 24 letters if you type in Hindi or Gujarati).";
  return null;
}
