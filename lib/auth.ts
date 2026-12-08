import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { authConfig } from '@/lib/auth.config';
import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { rateLimit } from '@/lib/rate-limit';
import { USER_STATUS } from '@/lib/settings';

const ACTIVE = USER_STATUS.active;
const SESSION_RECHECK_MS = 60_000;

// Wraps Auth.js per architecture.md's Authentication section. `getSession`
// is the name that section documents for server components/actions to call;
// `auth` is Auth.js's own name for the same function, re-exported as an
// alias so both spellings resolve to one implementation. The Credentials
// provider (and the Node crypto it needs via lib/password.ts) lives only
// here, not in lib/auth.config.ts — see that file for why.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === 'string'
            ? credentials.email
            : undefined;
        const password =
          typeof credentials?.password === 'string'
            ? credentials.password
            : undefined;
        if (!email || !password) return null;

        // Rate-limited unconditionally per security.md's Rate Limiting section
        // ("Login and signup, to slow down credential stuffing").
        const limit = await rateLimit(
          `login:${email.toLowerCase()}`,
          10,
          60_000,
        );
        if (!limit.allowed) return null;

        const user = await db.user.findUnique({
          where: { email },
          include: { role: true },
        });
        // A removed member keeps their row (their audit history points at
        // it) but can't sign in — see Settings → Members.
        if (!user || user.status !== ACTIVE) return null;

        const validPassword = await verifyPassword(password, user.passwordHash);
        if (!validPassword) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          organizationId: user.organizationId,
          roleId: user.roleId,
          roleName: user.role.name,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    // The session is a JWT, so the role it carries is the one from sign-in.
    // Re-read role and status at most once a minute, so a role change or a
    // removal from Settings → Members takes effect within a minute rather
    // than at the next sign-in. A removed or missing user gets no session.
    // middleware.ts uses lib/auth.config.ts (Edge, no database) and only
    // checks that a session exists, so it doesn't need this.
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      if (params.user) return { ...token, checkedAt: Date.now() };
      if (!token.sub) return token;
      if (Date.now() - (token.checkedAt ?? 0) < SESSION_RECHECK_MS) {
        return token;
      }
      const user = await db.user.findUnique({
        where: { id: token.sub },
        select: {
          status: true,
          organizationId: true,
          roleId: true,
          role: { select: { name: true } },
        },
      });
      if (!user || user.status !== ACTIVE) return null;
      return {
        ...token,
        organizationId: user.organizationId,
        roleId: user.roleId,
        roleName: user.role.name,
        checkedAt: Date.now(),
      };
    },
  },
});

export const getSession = auth;
