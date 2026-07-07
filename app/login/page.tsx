"use client"

import { useState } from "react"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"

export default function LoginPage() {
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  async function signInWithGoogle() {
    setIsLoading(true)
    setError("")

    const supabase = createSupabaseBrowserClient()
    const next = new URLSearchParams(window.location.search).get("next") ?? "/"
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`

    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    })

    if (signInError) {
      setError(signInError.message)
      setIsLoading(false)
    }
  }

  const isConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f7f2] px-6 text-slate-950">
      <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-bold uppercase text-cyan-700">GroupTrip</p>
        <h1 className="mt-3 text-3xl font-bold">Sign in to plan trips</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Use Google to keep your trips, destinations, notes, and collaborators tied to your account.
        </p>

        {!isConfigured && (
          <p className="mt-5 rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-800">
            Add your Supabase URL and anon key to the environment before signing in.
          </p>
        )}

        {error && <p className="mt-5 rounded-md bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

        <button
          className="mt-6 w-full rounded-md bg-slate-950 px-4 py-3 text-sm font-bold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          disabled={isLoading || !isConfigured}
          onClick={signInWithGoogle}
          type="button"
        >
          {isLoading ? "Redirecting..." : "Continue with Google"}
        </button>
      </section>
    </main>
  )
}
