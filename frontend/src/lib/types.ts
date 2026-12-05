export type MenuItem = { label: string; href: string; icon: string }

export type SessionUser = {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  user_type: 'founder' | 'donor' | 'investor' | 'partner'
  user_type_label: string
  avatar: string | null
  is_staff: boolean
  is_srt_partner: boolean
  profile_completed: boolean
  menu: MenuItem[]
  staff_menu: MenuItem[]
}

export type Session = {
  csrfToken: string
  messages: { level: string; message: string }[]
  user: SessionUser | null
  impersonator: { name: string; stop_url: string } | null
  site: {
    name: string
    logo: string | null
    favicon: string | null
    usd_to_ngn_rate: number
    socials: { platform: string; url: string }[]
    announcements: { id: number; message: string; style: 'info' | 'alert' | 'success' }[]
  }
  urls: Record<
    | 'login' | 'signup' | 'logout' | 'password_reset' | 'dashboard' | 'create_project' | 'contact' | 'incubator'
    | 'incubator_apply' | 'sponsorship' | 'srt_ventures' | 'become_partner'
    | 'terms' | 'privacy' | 'cookies' | 'investor_terms' | 'newsletter',
    string
  >
}

export type ListingType = 'project' | 'venture'

export type ProjectCard = {
  id: number
  slug: string
  title: string
  short_description: string | null
  image: string | null
  category: string | null
  location: string | null
  listing_type: ListingType
  financing_type: 'equity' | 'debt' | null
  company_name: string | null
  funding_goal: number
  total_raised: number
  percent_funded: number
  days_remaining: number | null
  deadline: string
  created_at: string
  is_featured: boolean
  stage: string
  risk_level: string
  equity_offered: number | null
  interest_rate: number | null
  creator: { id: number; name: string; avatar: string | null }
}

export type ProjectDetail = ProjectCard & {
  description: string
  video_url: string | null
  funding_type: string | null
  status: 'pending' | 'approved' | 'rejected'
  valuation: number | null
  repayment_period_months: number | null
  use_of_funds: string | null
  srt_enabled: boolean
  expected_return_rate: number | null
  investment_duration_months: number | null
  minimum_investment: number | null
  maximum_investment: number | null
  backers_count: number
  rewards: { id: number; title: string; description: string; amount: number }[]
  updates: { id: number; title: string; content: string; created_at: string }[]
  is_owner: boolean
  actions: {
    pledge: string
    invest: string
    srt_invest: string | null
    edit: string | null
    add_update: string | null
  }
  related: ProjectCard[]
}

export type Cta = { text: string; href: string }
export type Testimonial = {
  id: number; name: string; position: string; company: string | null
  image: string | null; content: string; rating: number
}

export type HomeData = {
  hero: { title: string; subtitle: string; background: string | null; primary: Cta; secondary: Cta }
  stats: { value: string; label: string }[]
  how_it_works: { show: boolean; title: string; subtitle: string; steps: { title: string; description: string }[] }
  featured: { show: boolean; title: string; subtitle: string; projects: ProjectCard[]; ventures: ProjectCard[] }
  srt: { show: boolean; title: string; subtitle: string; description: string; image: string | null; cta: Cta }
  incubator: {
    show: boolean; title: string; subtitle: string; description: string; image: string | null
    youtube_url: string | null; stats: { value: string; label: string }[]; cta: Cta
    gallery: { image: string | null; caption: string }[]
  }
  alumni: {
    show: boolean
    items: {
      id: number; name: string; startup_name: string; cohort: string; industry: string
      photo: string | null; outcome_tag: string; outcome_tag_label: string; outcome: string
    }[]
  }
  testimonials: { show: boolean; title: string; subtitle: string; items: Testimonial[] }
  partners: { show: boolean; title: string; items: { name: string; logo: string | null; url: string | null }[] }
  cta: { show: boolean; title: string; subtitle: string; primary: Cta; secondary: Cta }
  newsletter: { show: boolean; title: string; subtitle: string }
}

export type ProjectListResponse = {
  results: ProjectCard[]
  count: number
  page: number
  num_pages: number
  categories: { id: number; name: string }[]
}

export type AboutData = {
  page: {
    title: string; content: string; mission: string; vision: string
    image: string | null; video_url: string | null
  } | null
  team: { id: number; name: string; position: string; bio: string; image: string | null; linkedin_url: string | null }[]
  testimonials: Testimonial[]
}
