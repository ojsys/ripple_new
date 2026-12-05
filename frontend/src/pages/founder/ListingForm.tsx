import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Briefcase, Check, Gift, HandHeart, ImagePlus, Plus, Trash2, Upload } from 'lucide-react'
import { api } from '@/lib/api'
import { cn, formatUSD } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Badge, Skeleton } from '@/components/ui/misc'
import { Field, FormAlert, control, SelectField, TextAreaField, TextField, readErrors, type FieldErrors } from '@/components/ui/form'
import { RichTextEditor } from '@/components/ui/RichTextEditor'
import { toast } from '@/components/ui/toast'

type Options = { categories: { id: number; name: string }[]; funding_types: { id: number; name: string; description: string }[] }
type RewardDraft = { key: string; id?: number; title: string; description: string; amount: string }
type Listing = Record<string, unknown> & {
  id: number; status: string; status_label: string; admin_notes: string | null; image: string | null
  rewards: { id: number; title: string; description: string; amount: number }[]
  delete_blocked: string | null; detail_url: string
}

const TEXT_FIELDS = [
  'listing_type', 'title', 'short_description', 'description', 'category', 'funding_type', 'funding_goal', 'location',
  'video_url', 'company_name', 'financing_type', 'equity_offered', 'valuation', 'interest_rate', 'repayment_period_months',
  'use_of_funds', 'srt_funding_goal', 'expected_return_rate', 'investment_duration_months', 'minimum_investment',
  'maximum_investment',
] as const
type Values = Record<(typeof TEXT_FIELDS)[number] | 'deadline', string> & { srt_enabled: boolean }

const EMPTY: Values = {
  listing_type: 'project', title: '', short_description: '', description: '', category: '', funding_type: '',
  funding_goal: '', deadline: '', location: '', video_url: '', company_name: '', financing_type: '', equity_offered: '',
  valuation: '', interest_rate: '', repayment_period_months: '', use_of_funds: '', srt_enabled: false,
  srt_funding_goal: '', expected_return_rate: '', investment_duration_months: '', minimum_investment: '', maximum_investment: '',
}

const STEPS = ['type', 'basics', 'funding', 'extras', 'story'] as const
type Step = (typeof STEPS)[number]
const STEP_FIELDS: Record<Step, string[]> = {
  type: ['listing_type'],
  basics: ['title', 'company_name', 'category', 'location', 'short_description'],
  funding: ['funding_type', 'funding_goal', 'deadline'],
  extras: ['financing_type', 'equity_offered', 'valuation', 'interest_rate', 'repayment_period_months', 'use_of_funds',
    'srt_enabled', 'srt_funding_goal', 'expected_return_rate', 'investment_duration_months', 'minimum_investment',
    'maximum_investment', 'rewards', 'reward_items'],
  story: ['description', 'image', 'video_url'],
}

const key = () => Math.random().toString(36).slice(2)
const toStr = (v: unknown) => (v === null || v === undefined ? '' : String(v))
/** Deadline is chosen as a date; listings close at the end of that day. */
const toDate = (iso: unknown) => {
  if (!iso) return ''
  const d = new Date(String(iso))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function ListingForm() {
  const { projectId } = useParams()
  const editing = !!projectId
  const options = useQuery({ queryKey: ['listing-options'], queryFn: () => api<Options>('/founder/listings/options/') })
  const listing = useQuery({
    queryKey: ['listing', projectId],
    queryFn: () => api<Listing>(`/founder/listings/${projectId}/`),
    enabled: editing,
    retry: false,
  })

  if (options.isLoading || (editing && listing.isLoading)) {
    return <div className="container-page max-w-4xl space-y-6 py-12"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-[32rem] rounded-3xl" /></div>
  }
  if (options.error || listing.error || !options.data) {
    return (
      <div className="container-page py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-950">We couldn't open this listing</h1>
        <p className="mt-2 text-ink-600">{readErrors(options.error || listing.error).detail}</p>
        <Link to="/my-projects/" className="mt-6 inline-block font-semibold text-brand-700 underline">Back to my listings</Link>
      </div>
    )
  }
  return <Form key={projectId ?? 'new'} options={options.data} listing={listing.data} />
}

function Form({ options, listing }: { options: Options; listing?: Listing }) {
  const editing = !!listing
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [values, setValues] = useState<Values>(() => {
    if (!listing) return EMPTY
    const v = { ...EMPTY }
    for (const f of TEXT_FIELDS) v[f] = toStr(listing[f])
    v.deadline = toDate(listing.deadline)
    v.srt_enabled = !!listing.srt_enabled
    return v
  })
  const [rewards, setRewards] = useState<RewardDraft[]>(() =>
    (listing?.rewards ?? []).map((r) => ({ key: key(), id: r.id, title: r.title, description: r.description, amount: String(r.amount) })))
  const [image, setImage] = useState<File | null>(null)
  const [categories, setCategories] = useState(options.categories)
  const [step, setStep] = useState<Step>(params.get('step') === 'rewards' ? 'extras' : editing ? 'basics' : 'type')
  const [errors, setErrors] = useState<FieldErrors & { reward_items?: unknown }>({})
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  const venture = values.listing_type === 'venture'
  const tone = venture ? 'venture' : 'primary'
  const set = (field: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [field]: e.target.value }))
  const err = (f: string) => (errors as FieldErrors)[f]
  const rewardErrors = (errors.reward_items as Record<string, string[]>[] | undefined) ?? []

  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const stepIndex = STEPS.indexOf(step)
  const labels: Record<Step, string> = { type: 'Type', basics: 'Basics', funding: 'Funding', extras: venture ? 'Investment' : 'Rewards', story: 'Story & media' }
  const stepHasError = (s: Step) => STEP_FIELDS[s].some((f) => f in errors)

  function go(s: Step) {
    setStep(s)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submit() {
    setBusy(true)
    setErrors({})
    setDetail('')
    const fd = new FormData()
    for (const f of TEXT_FIELDS) fd.append(f, values[f])
    fd.append('deadline', values.deadline ? `${values.deadline}T23:59` : '')
    fd.append('srt_enabled', venture && values.srt_enabled ? 'true' : 'false')
    fd.append('rewards', JSON.stringify(venture ? [] : rewards.map(({ id, title, description, amount }) => ({ id, title, description, amount }))))
    if (image) fd.append('image', image)
    try {
      const r = await api<{ id: number; detail: string; slug?: string }>(
        editing ? `/founder/listings/${listing!.id}/` : '/founder/listings/new/',
        { method: editing ? 'PATCH' : 'POST', body: fd },
      )
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['my-listings'] })
      qc.invalidateQueries({ queryKey: ['listing', String(r.id)] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      navigate(editing && r.slug ? `/projects/${r.slug}/` : '/my-projects/')
    } catch (e) {
      const r = readErrors(e)
      setErrors(r.errors)
      const first = STEPS.find((s) => STEP_FIELDS[s].some((f) => f in r.errors))
      setDetail(first ? 'Some details need attention. Steps with problems are marked in red.' : r.detail)
      if (first) go(first)
      setBusy(false)
    }
  }

  const [newCategory, setNewCategory] = useState<string | null>(null)
  async function addCategory() {
    const name = newCategory?.trim()
    if (!name) return
    try {
      const c = await api<{ id: number; name: string }>('/founder/categories/', { json: { name } })
      setCategories((cs) => (cs.some((x) => x.id === c.id) ? cs : [...cs, c].sort((a, b) => a.name.localeCompare(b.name))))
      setValues((v) => ({ ...v, category: String(c.id) }))
      setNewCategory(null)
    } catch (e) {
      toast(readErrors(e).detail, 'error')
    }
  }

  return (
    <div className="bg-ink-50/60 pb-28">
      <div className="container-page max-w-4xl py-8 lg:py-12">
        <Link to={editing ? listing!.detail_url : '/my-projects/'} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
          <ArrowLeft className="size-4" /> {editing ? 'Back to listing' : 'My listings'}
        </Link>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold text-ink-950 sm:text-4xl">
            {editing ? `Edit ${venture ? 'venture' : 'project'}` : 'Create a listing'}
          </h1>
          {editing && <Badge tone={listing!.status === 'approved' ? 'brand' : listing!.status === 'rejected' ? 'red' : 'amber'}>{listing!.status_label}</Badge>}
        </div>
        {editing && listing!.status === 'rejected' && listing!.admin_notes && (
          <div className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
            <p className="font-semibold">Reviewer notes</p><p className="mt-1">{listing!.admin_notes}</p>
          </div>
        )}

        <ol className="mt-8 flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <button type="button" onClick={() => go(s)}
                className={cn('w-full min-w-28 rounded-2xl px-3 py-2.5 text-left text-sm transition',
                  s === step ? 'bg-white shadow-card ring-1 ring-ink-100' : 'hover:bg-white/60')}>
                <span className={cn('flex size-6 items-center justify-center rounded-full text-xs font-bold',
                  stepHasError(s) ? 'bg-red-500 text-white'
                    : i < stepIndex ? (venture ? 'bg-indigo-600 text-white' : 'bg-brand-600 text-white')
                      : s === step ? 'bg-ink-950 text-white' : 'bg-ink-200 text-ink-600')}>
                  {i < stepIndex && !stepHasError(s) ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn('mt-1.5 block font-semibold', s === step ? 'text-ink-950' : 'text-ink-500')}>{labels[s]}</span>
              </button>
            </li>
          ))}
        </ol>

        <div className="mt-6"><FormAlert>{detail}</FormAlert></div>

        <section className="mt-6 rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink-100 sm:p-8">
          {step === 'type' && (
            <>
              <StepTitle title="What are you creating?" subtitle="You can't switch type once backers have paid, so pick the one that fits." />
              <div role="radiogroup" className="grid gap-4 sm:grid-cols-2">
                {([
                  { value: 'project', icon: HandHeart, title: 'Project', body: 'Raise donations for a cause, community initiative or creative work. Offer rewards to backers.', tone: 'brand' },
                  { value: 'venture', icon: Briefcase, title: 'Venture', body: 'Raise equity or debt investment for your company. Investors pay up front; you approve each one.', tone: 'venture' },
                ] as const).map((o) => {
                  const on = values.listing_type === o.value
                  return (
                    <button key={o.value} type="button" role="radio" aria-checked={on}
                      onClick={() => setValues((v) => ({ ...v, listing_type: o.value }))}
                      className={cn('rounded-2xl p-6 text-left ring-1 transition',
                        on ? (o.tone === 'venture' ? 'bg-indigo-50/60 ring-2 ring-indigo-500' : 'bg-brand-50/60 ring-2 ring-brand-500') : 'ring-ink-200 hover:ring-ink-300')}>
                      <span className={cn('flex size-12 items-center justify-center rounded-2xl',
                        o.tone === 'venture' ? 'bg-indigo-100 text-indigo-700' : 'bg-brand-100 text-brand-700')}>
                        <o.icon className="size-6" />
                      </span>
                      <p className="mt-4 text-lg font-bold text-ink-950">{o.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-600">{o.body}</p>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {step === 'basics' && (
            <div className="space-y-5">
              <StepTitle title="The basics" subtitle="What backers see first on cards and search results." />
              <TextField label={venture ? 'Venture title' : 'Project title'} value={values.title} onChange={set('title')} error={err('title')} maxLength={200}
                placeholder={venture ? 'e.g. Cold storage for smallholder farmers' : 'e.g. Solar power for 10 rural schools'} />
              {venture && <TextField label="Company name" value={values.company_name} onChange={set('company_name')} error={err('company_name')} maxLength={200} />}
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <SelectField label="Category" value={values.category} onChange={set('category')} error={err('category')}>
                    <option value="">Select a category</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </SelectField>
                  {newCategory === null ? (
                    <button type="button" onClick={() => setNewCategory('')} className="mt-1.5 text-sm font-semibold text-brand-700 hover:underline">+ Add a category</button>
                  ) : (
                    <div className="mt-2 flex gap-2">
                      <input autoFocus value={newCategory} maxLength={100} placeholder="Category name" aria-label="New category name"
                        onChange={(e) => setNewCategory(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } if (e.key === 'Escape') setNewCategory(null) }}
                        className={cn(control, 'h-9 text-sm')} />
                      <Button type="button" size="sm" onClick={addCategory} disabled={!newCategory.trim()}>Add</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setNewCategory(null)}>Cancel</Button>
                    </div>
                  )}
                </div>
                <TextField label="Location" optional value={values.location} onChange={set('location')} error={err('location')} placeholder="Lagos, Nigeria" maxLength={100} />
              </div>
              <TextAreaField label="Short summary" value={values.short_description} onChange={set('short_description')} error={err('short_description')}
                maxLength={255} rows={3} hint={`${values.short_description.length}/255. One or two sentences that capture the idea.`} />
            </div>
          )}

          {step === 'funding' && (
            <div className="space-y-5">
              <StepTitle title="Funding goal and timeline" subtitle={venture ? 'How much you are raising and when the round closes.' : 'How much you need and when the campaign ends.'} />
              {!venture && (
                <SelectField label="Funding type" value={values.funding_type} onChange={set('funding_type')} error={err('funding_type')}>
                  <option value="">Select a funding type</option>
                  {options.funding_types.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </SelectField>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <MoneyField label="Funding goal" value={values.funding_goal} onChange={set('funding_goal')} error={err('funding_goal')} />
                <TextField label="Closes on" type="date" value={values.deadline} onChange={set('deadline')} error={err('deadline')}
                  min={editing ? undefined : toDate(new Date().toISOString())} hint="Closes at 23:59 on this day." />
              </div>
            </div>
          )}

          {step === 'extras' && !venture && (
            <div className="space-y-5">
              <StepTitle title="Backer rewards" subtitle="Optional, but campaigns with rewards tend to raise more. Each reward sets a minimum donation." />
              {err('rewards') && <FormAlert>{err('rewards')!.join(' ')}</FormAlert>}
              {rewards.length === 0 && (
                <div className="rounded-2xl border border-dashed border-ink-300 p-8 text-center text-sm text-ink-500">
                  <Gift className="mx-auto size-8 text-ink-300" />
                  <p className="mt-2">No rewards yet.</p>
                </div>
              )}
              {rewards.map((r, i) => {
                const e = rewardErrors[i] ?? {}
                const update = (field: 'title' | 'description' | 'amount') => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  setRewards((rs) => rs.map((x) => (x.key === r.key ? { ...x, [field]: ev.target.value } : x)))
                return (
                  <div key={r.key} className="rounded-2xl bg-ink-50/70 p-5 ring-1 ring-ink-100">
                    <div className="mb-4 flex items-center justify-between">
                      <p className="text-sm font-bold text-ink-900">Reward {i + 1}</p>
                      <button type="button" onClick={() => setRewards((rs) => rs.filter((x) => x.key !== r.key))}
                        className="inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:text-red-700">
                        <Trash2 className="size-4" /> Remove
                      </button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                      <TextField label="Title" value={r.title} onChange={update('title')} error={e.title} maxLength={200} placeholder="e.g. Handwritten thank-you card" />
                      <MoneyField label="Minimum donation" value={r.amount} onChange={update('amount')} error={e.amount} />
                    </div>
                    <TextAreaField className="mt-4" label="What backers receive" rows={2} value={r.description} onChange={update('description')} error={e.description} />
                  </div>
                )
              })}
              <Button type="button" variant="secondary" onClick={() => setRewards((rs) => [...rs, { key: key(), title: '', description: '', amount: '' }])}>
                <Plus className="size-4" /> Add a reward
              </Button>
            </div>
          )}

          {step === 'extras' && venture && (
            <div className="space-y-6">
              <StepTitle title="Investment terms" subtitle="How investors are rewarded for backing your company." />
              <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
                {([['equity', 'Equity', 'Investors get a share of the company.'], ['debt', 'Debt', 'Investors are repaid with interest.']] as const).map(([v, t, b]) => (
                  <button key={v} type="button" role="radio" aria-checked={values.financing_type === v}
                    onClick={() => setValues((x) => ({ ...x, financing_type: v }))}
                    className={cn('rounded-2xl p-4 text-left ring-1 transition',
                      values.financing_type === v ? 'bg-indigo-50/60 ring-2 ring-indigo-500' : 'ring-ink-200 hover:ring-ink-300')}>
                    <p className="font-bold text-ink-950">{t} financing</p>
                    <p className="mt-0.5 text-sm text-ink-600">{b}</p>
                  </button>
                ))}
              </div>
              {err('financing_type') && <p className="text-sm text-red-600">{err('financing_type')!.join(' ')}</p>}
              {values.financing_type === 'equity' && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <TextField label="Equity offered (%)" inputMode="decimal" value={values.equity_offered} onChange={set('equity_offered')} error={err('equity_offered')} placeholder="10" />
                  <MoneyField label="Company valuation" value={values.valuation} onChange={set('valuation')} error={err('valuation')} />
                </div>
              )}
              {values.financing_type === 'debt' && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <TextField label="Interest rate (% per year)" inputMode="decimal" value={values.interest_rate} onChange={set('interest_rate')} error={err('interest_rate')} placeholder="8" />
                  <TextField label="Repayment period (months)" inputMode="numeric" value={values.repayment_period_months} onChange={set('repayment_period_months')} error={err('repayment_period_months')} placeholder="24" />
                </div>
              )}
              <TextAreaField label="Use of funds" optional rows={4} value={values.use_of_funds} onChange={set('use_of_funds')} error={err('use_of_funds')}
                placeholder="How will you spend the money? e.g. 40% equipment, 30% hiring, 30% marketing" />

              <div className="rounded-2xl bg-ink-50/70 p-5 ring-1 ring-ink-100">
                <label className="flex items-start gap-3">
                  <input type="checkbox" checked={values.srt_enabled} onChange={(e) => setValues((v) => ({ ...v, srt_enabled: e.target.checked }))} className="mt-1 size-4 accent-indigo-600" />
                  <span>
                    <span className="block font-semibold text-ink-950">Accept SRT partner investment</span>
                    <span className="text-sm text-ink-600">SRT partners can also invest using platform tokens, with the return and limits you set here.</span>
                  </span>
                </label>
                {values.srt_enabled && (
                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <MoneyField label="SRT funding goal" value={values.srt_funding_goal} onChange={set('srt_funding_goal')} error={err('srt_funding_goal')} />
                    {values.financing_type !== 'debt' && (
                      <TextField label="Expected annual return (%)" inputMode="decimal" value={values.expected_return_rate} onChange={set('expected_return_rate')} error={err('expected_return_rate')} />
                    )}
                    <TextField label="Investment duration (months)" inputMode="numeric" value={values.investment_duration_months} onChange={set('investment_duration_months')} error={err('investment_duration_months')} />
                    <MoneyField label="Minimum investment" value={values.minimum_investment} onChange={set('minimum_investment')} error={err('minimum_investment')} />
                    <MoneyField label="Maximum investment" optional value={values.maximum_investment} onChange={set('maximum_investment')} error={err('maximum_investment')} hint="Leave blank for no limit." />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 'story' && (
            <div className="space-y-6">
              <StepTitle title="Tell your story" subtitle="Explain the problem, your solution, the team, and what the money will make possible." />
              <Field id="story-editor" label="Story" error={err('description')}>
                <RichTextEditor id="story-editor" value={values.description} invalid={!!err('description')}
                  onChange={(html) => setValues((v) => ({ ...v, description: html }))} />
              </Field>
              <Field id="cover-image" label="Cover image" error={err('image')} hint="A wide photo works best (at least 1200×675).">
                <label htmlFor="cover-image" className={cn('group relative flex aspect-[16/9] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-ink-50 transition hover:border-brand-400',
                  err('image') ? 'border-red-300' : 'border-ink-200')}>
                  {preview || listing?.image ? (
                    <>
                      <img src={preview ?? listing!.image!} alt="" className="absolute inset-0 size-full object-cover" />
                      <span className="relative inline-flex items-center gap-2 rounded-full bg-ink-950/70 px-4 py-2 text-sm font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                        <Upload className="size-4" /> Replace image
                      </span>
                    </>
                  ) : (
                    <span className="text-center text-ink-500">
                      <ImagePlus className="mx-auto size-10 text-ink-300" />
                      <span className="mt-2 block font-semibold text-ink-800">Upload a cover image</span>
                      <span className="text-sm">JPG or PNG</span>
                    </span>
                  )}
                  <input id="cover-image" type="file" accept="image/*" className="sr-only" onChange={(e) => { setImage(e.target.files?.[0] ?? null); setErrors(({ image: _, ...rest }) => rest) }} />
                </label>
              </Field>
              <TextField label="Video link" optional type="url" value={values.video_url} onChange={set('video_url')} error={err('video_url')} placeholder="https://youtube.com/watch?v=…" />
            </div>
          )}
        </section>

        {editing && <DangerZone listing={listing!} />}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-white/90 backdrop-blur">
        <div className="container-page flex max-w-4xl items-center justify-between gap-3 py-3">
          <Button type="button" variant="ghost" onClick={() => go(STEPS[stepIndex - 1])} disabled={stepIndex === 0}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <div className="flex items-center gap-2">
            {editing && step !== 'story' && (
              <Button type="button" variant="secondary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
            )}
            {step !== 'story' ? (
              <Button type="button" variant={tone} onClick={() => go(STEPS[stepIndex + 1])}>Next <ArrowRight className="size-4" /></Button>
            ) : (
              <Button type="button" variant={tone} onClick={submit} disabled={busy}>
                {busy ? 'Saving…' : editing ? 'Save changes' : 'Submit for review'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function StepTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-xl font-bold text-ink-950">{title}</h2>
      <p className="mt-1 text-sm text-ink-600">{subtitle}</p>
    </div>
  )
}

function MoneyField(props: React.ComponentProps<typeof TextField>) {
  const value = Number(props.value)
  return (
    <TextField inputMode="decimal" placeholder="0.00"
      hint={props.hint ?? (value > 0 ? `${formatUSD(value)} USD` : 'In US dollars')} {...props}
      onChange={(e) => { e.target.value = e.target.value.replace(/[^\d.]/g, ''); props.onChange?.(e) }} />
  )
}

function DangerZone({ listing }: { listing: Listing }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function remove() {
    setBusy(true)
    try {
      const r = await api<{ detail: string }>(`/founder/listings/${listing.id}/`, { method: 'DELETE' })
      toast(r.detail, 'success')
      qc.invalidateQueries({ queryKey: ['my-listings'] })
      navigate('/my-projects/')
    } catch (e) {
      toast(readErrors(e).detail, 'error')
      setBusy(false)
    }
  }

  return (
    <section className="mt-10 rounded-3xl p-6 ring-1 ring-red-200 sm:p-8">
      <h2 className="font-bold text-ink-950">Delete this listing</h2>
      {listing.delete_blocked ? (
        <p className="mt-1 text-sm text-ink-600">{listing.delete_blocked}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-600">This removes the listing, its rewards and updates. It can't be undone.</p>
          <div className="mt-4 flex gap-2">
            {confirming ? (
              <>
                <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
                <Button type="button" variant="danger" size="sm" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Yes, delete it'}</Button>
              </>
            ) : (
              <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(true)}><Trash2 className="size-4" /> Delete listing</Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
