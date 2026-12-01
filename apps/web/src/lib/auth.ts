import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { isAdminEmail } from "./admins";
import { recordUserSignIn, shouldTouchLastSeen, touchUser } from "./users";

const isDevAuthEnabled =
  process.env.NODE_ENV === "development" && process.env.DEV_AUTH_BYPASS === "true";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
    ...(isDevAuthEnabled
      ? [
          CredentialsProvider({
            id: "dev",
            name: "Dev Sign-In",
            credentials: {},
            async authorize() {
              return {
                id: "dev-student",
                name: "Dev Student",
                email: "dev.student@psgitech.ac.in",
                image: null,
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user }) {
      if (user.email && user.email.endsWith("@psgitech.ac.in")) {
        await recordUserSignIn(user);
        return true;
      }
      return "/unauthorized";
    },
    async jwt({ token, user }) {
      if (user) {
        token.isAdmin = isAdminEmail(user.email);
        token.lastSeenAt = Date.now();
      } else if (token.email && shouldTouchLastSeen(token.lastSeenAt)) {
        token.lastSeenAt = Date.now();
        await touchUser(token.email);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.isAdmin = token.isAdmin;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/unauthorized",
  },
  secret: process.env.NEXTAUTH_SECRET,
};
