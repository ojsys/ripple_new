import {
  ArrowLeftRight, BadgeCheck, Banknote, Briefcase, ChartLine, CirclePlus, Coins, Folder, Heart,
  LayoutDashboard, Shield, ShoppingCart, TrendingUp, UserPen, Circle, type LucideIcon,
} from 'lucide-react'

const MENU_ICONS: Record<string, LucideIcon> = {
  'layout-dashboard': LayoutDashboard, 'user-pen': UserPen, folder: Folder, 'circle-plus': CirclePlus,
  banknote: Banknote, coins: Coins, 'shopping-cart': ShoppingCart, briefcase: Briefcase,
  'trending-up': TrendingUp, heart: Heart, 'chart-line': ChartLine, 'badge-check': BadgeCheck,
  'arrow-left-right': ArrowLeftRight, shield: Shield,
}

export function MenuIcon({ name, className }: { name: string; className?: string }) {
  const Icon = MENU_ICONS[name] ?? Circle
  return <Icon className={className} aria-hidden />
}

/** Brand marks (lucide no longer ships logos). */
const SOCIAL_PATHS: Record<string, string> = {
  facebook: 'M14 8.5V6.8c0-.8.2-1.3 1.4-1.3H17V2.6c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v1.9H8v3.2h2.6V22H14V11.7h2.6l.4-3.2z',
  twitter: 'M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.2-8.3L2 3h6.3l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z',
  linkedin: 'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5M3 9.75h4V21H3zm7 0h3.8v1.6h.06c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.77 2.65 4.77 6.1V21h-4v-4.9c0-1.17-.02-2.68-1.63-2.68-1.64 0-1.89 1.28-1.89 2.6V21H10z',
  instagram: 'M12 7.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2m0 7.6a3 3 0 1 1 0-6 3 3 0 0 1 0 6m5.9-7.8a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0M21.9 8.2c-.1-1.6-.4-3-1.6-4.2S17.4 2.2 15.8 2.1C14.2 2 9.8 2 8.2 2.1 6.6 2.2 5.2 2.5 4 3.7S2.2 6.6 2.1 8.2C2 9.8 2 14.2 2.1 15.8c.1 1.6.4 3 1.6 4.2s2.6 1.5 4.2 1.6c1.6.1 6 .1 7.6 0 1.6-.1 3-.4 4.2-1.6s1.5-2.6 1.6-4.2c.1-1.6.1-6 0-7.6m-2.1 9.7a3.1 3.1 0 0 1-1.7 1.7c-1.2.5-4 .4-5.3.4s-4.1.1-5.3-.4a3.1 3.1 0 0 1-1.7-1.7c-.5-1.2-.4-4-.4-5.3s-.1-4.1.4-5.3A3.1 3.1 0 0 1 5.5 4.6c1.2-.5 4-.4 5.3-.4s4.1-.1 5.3.4a3.1 3.1 0 0 1 1.7 1.7c.5 1.2.4 4 .4 5.3s.1 4.1-.4 5.3',
  youtube: 'M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8M9.8 15V9l5.7 3z',
}

export function SocialIcon({ platform, className }: { platform: string; className?: string }) {
  const d = SOCIAL_PATHS[platform]
  if (!d) return null
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d={d} />
    </svg>
  )
}
