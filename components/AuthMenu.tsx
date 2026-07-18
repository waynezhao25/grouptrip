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
  const [isOpen, setIsOpen] = useState(false)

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
    <div className="relative">
      <button
        className="flex w-full items-center gap-2 rounded-[4px] px-1.5 py-1 text-left text-[#e9e9e7] hover:bg-white/[0.06]"
        onClick={() => setIsOpen(current => !current)}
        type="button"
      >
        {profile?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="" className="h-5 w-5 rounded object-cover" src={profile.avatarUrl} />
        ) : (
          <div className="grid h-5 w-5 place-items-center rounded bg-[#2383e2] text-[11px] font-semibold text-white">
            {(profile?.name ?? profile?.email ?? "U").slice(0, 1).toUpperCase()}
          </div>
        )}
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
          {profile?.name ?? profile?.email ?? "Signed in"}
        </span>
        <span className="text-[13px] text-[#9b9a97]">v</span>
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-8 z-20 rounded-md border border-white/10 bg-[#252525] p-2 shadow-2xl">
          <div className="px-2 py-2">
            <p className="truncate text-[13px] font-semibold text-[#e9e9e7]">
              {profile?.name ?? "Signed in"}
            </p>
            <p className="mt-0.5 truncate text-[12px] text-[#9b9a97]">{profile?.email}</p>
          </div>
          <button
            className="mt-1 w-full rounded-[4px] px-2 py-1.5 text-left text-[13px] text-[#e9e9e7] hover:bg-white/[0.06]"
            onClick={signOut}
            type="button"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
