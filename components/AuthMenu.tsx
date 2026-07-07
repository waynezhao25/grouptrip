"use client"

import { useEffect, useState } from "react"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"

type UserProfile = {
  email?: string
  name?: string
  avatarUrl?: string
}

export default function AuthMenu() {
  const [profile, setProfile] = useState<UserProfile | null>(null)

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return

    const supabase = createSupabaseBrowserClient()
    supabase.auth.getUser().then(({ data }) => {
      const user = data.user
      if (!user) return

      setProfile({
        email: user.email ?? undefined,
        name: user.user_metadata?.full_name ?? user.user_metadata?.name,
        avatarUrl: user.user_metadata?.avatar_url,
      })
    })
  }, [])

  async function signOut() {
    const supabase = createSupabaseBrowserClient()
    await supabase.auth.signOut()
    window.location.href = "/login"
  }

  return (
    <div className="mt-4 flex items-center gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 dark:bg-[#202020]">
      {profile?.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" className="h-9 w-9 rounded-full object-cover" src={profile.avatarUrl} />
      ) : (
        <div className="grid h-9 w-9 place-items-center rounded-full bg-cyan-700 text-sm font-bold text-white">
          {(profile?.name ?? profile?.email ?? "U").slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{profile?.name ?? "Signed in"}</p>
        <p className="truncate text-xs text-slate-500">{profile?.email}</p>
      </div>
      <button
        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-red-300 hover:text-red-700 
          dark:border-slate-600 dark:text-slate-300 dark:hover:border-red-300 dark:hover:text-red-300"
        onClick={signOut}
        type="button"
      >
        Sign out
      </button>
    </div>
  )
}
