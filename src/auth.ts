
import { z } from "zod"
import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import { env } from "@/lib/env"
import * as bcrypt from "bcryptjs"
import { limitLogin } from "@/lib/rate-limit"
import { authConfig } from "./auth.config"

const login = z.object({ email: z.string().trim().email(), password: z.string().min(1) })

export const { handlers, auth } = NextAuth({
    ...authConfig,
    secret: env.AUTH_SECRET,
    providers: [
        Credentials({
            async authorize(credentials) {
                const parsed = login.safeParse(credentials)
                if (!parsed.success) return null
                const { email, password } = parsed.data
                const key = `login-${email}`

                return limitLogin(key, async () => {
                    const user = await prisma.teacher.findUnique({
                        where: { email },
                    })

                    if (!user) return null

                    const passwordsMatch = await bcrypt.compare(
                        password,
                        user.password
                    )

                    if (passwordsMatch) return { id: user.id, name: user.name, email: user.email }
                    return null
                })
            },
        }),
    ],
})
