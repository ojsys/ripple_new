import { forwardRef, type AnchorHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

/** Paths rendered by the React app. Everything else is still a Django page, so it gets a full page load. */
const SPA_PATTERNS = [
  /^\/$/,
  /^\/projects\/$/,
  /^\/ventures\/$/,
  /^\/projects\/(?!create\/)(?!\d+\/)[-\w]+\/$/,
  /^\/about\/$/,
  /^\/cms\/about\/$/,
  /^\/accounts\/(login|signup|password_reset|password_reset\/done|reset\/done|complete-profile|registration-payment|profile|edit-profile)\/$/,
  /^\/accounts\/reset\/[^/]+\/[^/]+\/$/,
  /^\/projects\/\d+\/(pledge|invest)\/$/,
  /^\/my-(donations|investments)\/$/,
  /^\/accounts\/dashboard\/$/,
  /^\/my-projects\/$/,
  /^\/projects\/create\/$/,
  /^\/projects\/\d+\/(edit|add-update)\/$/,
  /^\/my-ventures\/pending-investments\/$/,
  /^\/funding\/withdrawals\/$/,
  /^\/funding\/withdraw\/\d+\/$/,
  /^\/funding\/withdrawals\/[^/]+\/$/,
  /^\/srt\/(dashboard\/|become-partner\/|buy-tokens\/|invest\/|investments\/|transactions\/|profile\/|withdraw\/|withdrawals\/)?$/,
  /^\/srt\/projects\/\d+\/invest\/$/,
  /^\/srt\/investments\/[^/]+\/(modify\/)?$/,
  /^\/srt\/withdrawal\/[^/]+\/$/,
  /^\/cms\/(contact|team|testimonials|terms-of-service|investor-terms|privacy-policy|cookie-policy)\/$/,
  /^\/cms\/legal\/[a-z_]+\/$/,
  /^\/(incubator|sponsorship)\/((apply|thank-you)\/)?$/,
  /^\/lms\/(dashboard\/)?$/,
  /^\/lms\/(module|lesson)\/\d+\/$/,
  /^\/core\/superadmin\/(srt\/)?$/,
  /^\/srt\/staff\/pending-purchases\/$/,
  /^\/funding\/withdrawals\/staff\/$/,
]

export function isSpaPath(href: string) {
  if (!href.startsWith('/') || href.startsWith('//')) return false
  const path = href.split(/[?#]/)[0]
  return SPA_PATTERNS.some((re) => re.test(path))
}

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }

export const SmartLink = forwardRef<HTMLAnchorElement, Props>(function SmartLink({ href, ...rest }, ref) {
  if (isSpaPath(href)) return <Link ref={ref} to={href} {...rest} />
  const external = /^https?:\/\//.test(href)
  return <a ref={ref} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest} />
})
