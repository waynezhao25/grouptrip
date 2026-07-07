import { NextResponse } from "next/server"
import type { User } from "@supabase/supabase-js"
import { createSupabaseServerClient } from "@/lib/supabase/server"

type RequireUserResult =
  | { user: User; response: null }
  | { user: null; response: NextResponse }

export async function getCurrentUser() {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return user
}

export async function requireUser(): Promise<RequireUserResult> {
  const user = await getCurrentUser()

  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: "You must be signed in." }, { status: 401 }),
    }
  }

  return { user, response: null }
}
