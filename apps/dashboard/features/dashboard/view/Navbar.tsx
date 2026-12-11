"use client"

import { useState } from "react"
import Image from "next/image"
import {
  CircleUserRound,
  LogOut,
  Server,
  User,
  Users,
  Warehouse,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { logout } from "@/actions/auth.actions"
import { replaceToAuthPath } from "@/lib/auth-navigation"
import type { LandingPageNavItem } from "@/features/dashboard/model/landing-page"
import { LandingPageProjectDropdown } from "@/features/dashboard/view/LandingPageProjectDropdown"
import { NavbarClock } from "@/features/dashboard/view/NavbarClock"
import { UserAvatar } from "@/features/dashboard/view/UserAvatar"
import { NotificationBell } from "@/features/notifications/view/NotificationBell"
import { dashboardPageInsetClassName } from "@/features/overview/view/overview-card-density"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"

type NavbarProps = {
  firstName: string
  lastName: string
  role: string
  imageUrl?: string | null
  userId?: string | null
  landingPageNavItems: LandingPageNavItem[]
  showTeamAndOps?: boolean
  showWarehouse?: boolean
}

function buildInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0)
  const last = lastName.trim().charAt(0)
  return `${first}${last}`.trim().toUpperCase() || "DU"
}

export function Navbar({
  firstName,
  lastName,
  role,
  imageUrl = null,
  userId = null,
  landingPageNavItems,
  showTeamAndOps = true,
  showWarehouse = false,
}: NavbarProps) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const fullName = `${firstName} ${lastName}`.trim()
  const initials = buildInitials(firstName, lastName)
  const hideProjectDropdown = pathname === "/dashboard/warehouse"

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <header className="flex h-20 items-center justify-between border-b border-[#eceded] bg-white">
      <div
        className={cn(
          "mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4",
          dashboardPageInsetClassName
        )}
      >
        <div className="flex min-w-0 items-center gap-5">
          <Link
            href="/dashboard"
            className="inline-flex shrink-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Go to dashboard home"
          >
            <Image
              src="/main-logo.svg"
              alt="Arohaa brand logo"
              width={130}
              height={44}
              className="h-11 w-auto object-contain"
              priority
            />
          </Link>
          {!hideProjectDropdown ? (
            <LandingPageProjectDropdown pages={landingPageNavItems} />
          ) : null}
        </div>
        <div className="flex items-center gap-[15px]">
          <NavbarClock />
          <NotificationBell />
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-[12px] rounded-lg px-1.5 py-1 transition-colors outline-none hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Open profile menu"
              >
                <UserAvatar
                  initials={initials}
                  imageUrl={imageUrl}
                  userId={userId}
                  alt={fullName}
                  size="nav"
                />
                <div className="hidden text-left sm:block">
                  <p className="text-[16px] leading-tight font-semibold text-[#111827]">
                    {fullName}
                  </p>
                  <p className="text-[14px] leading-tight text-[#6b7280]">
                    {role}
                  </p>
                </div>
                <CircleUserRound
                  className="size-4 text-muted-foreground sm:hidden"
                  aria-hidden
                />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 p-2">
              <div className="flex flex-col gap-0.5">
                {showTeamAndOps ? (
                  <>
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="justify-start px-2.5"
                    >
                      <Link href="/dashboard/ops" onClick={closeMenu}>
                        <Server className="size-4" aria-hidden />
                        Ops
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="justify-start px-2.5"
                    >
                      <Link href="/dashboard/team" onClick={closeMenu}>
                        <Users className="size-4" aria-hidden />
                        Team
                      </Link>
                    </Button>
                  </>
                ) : null}
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="justify-start px-2.5"
                >
                  <Link href="/dashboard/profile" onClick={closeMenu}>
                    <User className="size-4" aria-hidden />
                    Profile
                  </Link>
                </Button>
                {showWarehouse ? (
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="justify-start px-2.5"
                  >
                    <Link href="/dashboard/warehouse" onClick={closeMenu}>
                      <Warehouse className="size-4" aria-hidden />
                      Warehouse
                    </Link>
                  </Button>
                ) : null}
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    closeMenu()
                    void logout()
                      .then(() =>
                        replaceToAuthPath("/login", { trapBack: "login" })
                      )
                      .catch(() =>
                        replaceToAuthPath("/login", { trapBack: "login" })
                      )
                  }}
                >
                  <Button
                    type="submit"
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <LogOut className="size-4" aria-hidden />
                    Logout
                  </Button>
                </form>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </header>
  )
}
