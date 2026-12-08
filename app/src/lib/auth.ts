import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins/organization";
import { db, schema } from "@/db";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
  },
  plugins: [
    organization({
      // MVP: satu akun = satu organisasi.
      organizationLimit: 1,
      // Undangan anggota tim berlaku 7 hari. Link dibagikan manual (tanpa email).
      invitationExpiresIn: 7 * 24 * 60 * 60,
    }),
    nextCookies(), // harus plugin terakhir
  ],
});
