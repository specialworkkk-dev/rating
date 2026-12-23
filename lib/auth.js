import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { connectDB } from "@/lib/db";
import { getClientIp, hashIp, ipGroup, MINUTE, rateLimit, underLimit } from "@/lib/rateLimit";
import User from "@/models/User";

// Used when the email is unknown, so a failed login takes the same time either way.
// Made on first use (hashing takes ~130 ms, and doing it when the file loads slowed every cold start of every page and API that checks who is signed in).
let dummyHash;
const dummyHashOnce = () => (dummyHash ||= bcrypt.hashSync("not-a-real-password", 10));

class TooManyAttempts extends CredentialsSignin {
  code = "too_many_attempts";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/app/login" },
  logger: {
    // A wrong password is expected, not a server error worth logging.
    error(err) {
      if (err?.type === "CredentialsSignin") return;
      console.error("[auth]", err);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        const email = String(credentials?.email || "").trim().toLowerCase();
        const password = String(credentials?.password || "");
        if (!email || !password) return null;

        // Two limits: per network + email (10 tries / 15 min), and per email alone from anywhere
        // (100 WRONG passwords / hour, so correct logins never use it up), which stops guessing
        // one account's password from many addresses. Both fail closed: if the limiter can't count, nobody gets to try.
        const rl = await rateLimit(`login:${hashIp(ipGroup(getClientIp(request)))}:${email}`, { limit: 10, windowMs: 15 * MINUTE, failClosed: true });
        if (!rl.ok) throw new TooManyAttempts();
        const emailLimit = { limit: 100, windowMs: 60 * MINUTE, failClosed: true };
        if (!(await underLimit(`login-email:${email}`, emailLimit))) throw new TooManyAttempts();

        await connectDB();
        const user = await User.findOne({ email }).lean();
        const ok = await bcrypt.compare(password, user?.passwordHash || dummyHashOnce());
        if (!user || !ok || user.disabled) {
          await rateLimit(`login-email:${email}`, emailLimit); // only wrong tries count toward the per-account cap
          return null;
        }

        return { id: String(user._id), name: user.name, email: user.email, role: user.role, pwv: user.pwv || 0 };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.role = user.role;
        token.pwv = user.pwv || 0;
        token.loginAt = Date.now(); // admin logins expire sooner (see lib/session.js)
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid;
      session.user.role = token.role;
      session.user.pwv = token.pwv || 0;
      session.user.loginAt = token.loginAt || 0;
      return session;
    },
  },
});
