import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ExternalLink,
  Globe2,
  LogOut,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  Pencil,
  Clock3,
  ShieldCheck,
  AlertCircle,
  LoaderCircle,
  RefreshCw,
  UserRound,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Website, WebsiteForm, HubUser } from './types'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faFacebook, faFacebookMessenger, faTiktok } from '@fortawesome/free-brands-svg-icons'

const CATEGORIES = ['Technology', 'Design', 'Business', 'Education', 'Entertainment', 'Community', 'Productivity', 'Other']

const emptyForm: WebsiteForm = {
  name: '',
  url: '',
  description: '',
  category: 'Technology',
  logo_url: null,
}

function normalizeUrl(value: string) {
  try {
    const candidate = /^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`
    const url = new URL(candidate)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only HTTP or HTTPS URLs are allowed')
    return url.toString()
  } catch {
    throw new Error('Enter a valid HTTP or HTTPS website URL')
  }
}

async function uploadLogo(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Logo must be a PNG, JPG, or WEBP image')
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Logo must be 5 MB or smaller')
  const { data: sessionData } = await supabase.auth.getSession()
  const userId = sessionData.session?.user.id
  if (!userId) throw new Error('You must be logged in to upload a logo')
  const extension = file.name.split('.').pop()?.toLowerCase() || 'png'
  const fileName = `${userId}/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('website-logos').upload(fileName, file, {
    cacheControl: '3600',
    upsert: false,
  })
  if (error) throw error
  const { data } = supabase.storage.from('website-logos').getPublicUrl(fileName)
  return data.publicUrl
}

function Logo({ website, size = 'large' }: { website: Pick<Website, 'name' | 'logo_url'>; size?: 'large' | 'small' }) {
  const [failed, setFailed] = useState(false)
  const sizeClass = size === 'small' ? 'h-11 w-11' : 'h-14 w-14'
  return (
    <div className={`${sizeClass} shrink-0 overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-800`}>
      {website.logo_url && !failed ? (
        <img src={website.logo_url} alt={`${website.name} logo`} className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-500/30 to-blue-500/20 text-xl font-bold text-indigo-300">
          {website.name.slice(0, 1).toUpperCase()}
        </div>
      )}
    </div>
  )
}

function WebsiteModal({ open, onClose, onSaved, onSuccess, initial, approvedMode = false, submittedBy }: {
  open: boolean
  onClose: () => void
  onSaved: () => void | Promise<void>
  onSuccess?: (message: string) => void
  initial?: Website
  approvedMode?: boolean
  submittedBy?: string
}) {
  const [form, setForm] = useState<WebsiteForm>(emptyForm)
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setForm(initial ? {
        name: initial.name,
        url: initial.url,
        description: initial.description,
        category: initial.category,
        logo_url: initial.logo_url,
      } : emptyForm)
      setFile(null)
      setError('')
    }
  }, [open, initial])

  if (!open) return null

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      let logoUrl = form.logo_url
      if (file) logoUrl = await uploadLogo(file)
      const payload = { ...form, url: normalizeUrl(form.url), logo_url: logoUrl }
      if (initial) {
        const { error: updateError } = await supabase.from('websites').update(payload).eq('id', initial.id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase.from('websites').insert({
          ...payload,
          is_approved: approvedMode,
          submitted_by: approvedMode ? null : (submittedBy || null),
        })
        if (insertError) throw insertError
      }
      onSaved()
      onSuccess?.(initial
        ? 'Website updated successfully.'
        : approvedMode
          ? 'Website added successfully.'
          : 'Website submitted! Waiting for admin approval before appearing on Proxii HUB.')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-700/70 bg-slate-900 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-400">{approvedMode ? 'Admin' : 'Community'}</p>
            <h2 className="mt-1 text-xl font-bold text-white">{initial ? 'Edit website' : approvedMode ? 'Add a website' : 'Submit a website'}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close modal"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">Website name
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field-input" placeholder="Acme" />
            </label>
            <label className="field-label">Category
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="field-input">
                {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
          </div>
          <label className="field-label">Website URL
            <input required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className="field-input" placeholder="https://example.com" />
          </label>
          <label className="field-label">Description
            <textarea required rows={4} maxLength={180} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="field-input resize-none" placeholder="What does this website do?" />
          </label>
          <label className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 p-4 hover:border-indigo-500/70">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400"><Upload size={18} /></div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-200">Profile picture / logo</p>
              <p className="truncate text-xs text-slate-500">{file ? file.name : 'PNG, JPG or WEBP'}</p>
            </div>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
          <button disabled={saving} className="primary-button w-full justify-center" type="submit">
            {saving ? 'Saving...' : initial ? 'Save changes' : approvedMode ? 'Add website' : 'Submit for review'}
          </button>
        </form>
      </div>
    </div>
  )
}

function Header({ isAdmin = false, user, onOpenAuth, onSubmit, onLogout }: {
  isAdmin?: boolean
  user?: Pick<HubUser, 'id' | 'username'> | null
  onOpenAuth?: (mode: 'login' | 'signup') => void
  onSubmit?: () => void
  onLogout?: () => void
}) {
  return (
    <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="/favicon.png" alt="" className="h-10 w-10 rounded-xl object-contain" />
          <span className="text-lg font-black tracking-tight sm:text-xl">
            <span className="text-blue-400">PROXII</span>{' '}<span className="text-violet-400">HUB</span>
          </span>
        </Link>
        {isAdmin ? (
          <Link to="/" className="secondary-button"><ExternalLink size={15} /> View hub</Link>
        ) : user ? (
          <div className="flex items-center gap-2">
            <span className="hidden max-w-28 truncate text-sm font-semibold text-slate-300 sm:inline"><span className="text-slate-500">@</span>{user.username}</span>
            <button onClick={onSubmit} className="primary-button px-3"><Plus size={15} /><span className="hidden sm:inline">Submit Website</span></button>
            <button onClick={onLogout} className="secondary-button px-3" aria-label="Log out"><LogOut size={15} /><span className="hidden sm:inline">Log Out</span></button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button onClick={() => onOpenAuth?.('login')} className="secondary-button px-3">Log In</button>
            <button onClick={() => onOpenAuth?.('signup')} className="primary-button px-3">Sign Up</button>
          </div>
        )}
      </div>
    </header>
  )
}

function PublicHub({ user, onAuthenticated, onLogout }: {
  user: Pick<HubUser, 'id' | 'username'> | null
  onAuthenticated: (user: Pick<HubUser, 'id' | 'username'>) => void
  onLogout: () => void
}) {
  const [websites, setWebsites] = useState<Website[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [submitOpen, setSubmitOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submissionMessage, setSubmissionMessage] = useState('')
  const [authShouldSubmit, setAuthShouldSubmit] = useState(false)

  async function loadWebsites() {
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('websites')
      .select('*')
      .eq('is_approved', true)
      .order('created_at', { ascending: false })
    if (fetchError) setError(fetchError.message)
    setWebsites(data || [])
    setLoading(false)
  }

  useEffect(() => { void loadWebsites() }, [])

  const categories = useMemo(() => ['All', ...Array.from(new Set(websites.map((item) => item.category)))], [websites])
  const filtered = websites.filter((item) => {
    const matchesSearch = `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase())
    return matchesSearch && (category === 'All' || item.category === category)
  })

  function openSubmission() {
    if (!user) {
      setAuthMode('login')
      setAuthShouldSubmit(true)
      setAuthOpen(true)
      return
    }
    setSubmitOpen(true)
  }

  function handleAuthenticated(authenticatedUser: Pick<HubUser, 'id' | 'username'>) {
    onAuthenticated(authenticatedUser)
    setAuthOpen(false)
    if (authShouldSubmit) {
      setAuthShouldSubmit(false)
      setSubmitOpen(true)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <Header user={user} onOpenAuth={(mode) => { setAuthMode(mode); setAuthShouldSubmit(false); setAuthOpen(true) }} onSubmit={openSubmission} onLogout={onLogout} />
      <main>
        <section className="relative overflow-hidden border-b border-slate-800/70">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,.14),transparent_35%),radial-gradient(circle_at_top_right,rgba(59,130,246,.08),transparent_30%)]" />
          <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
            <div className="max-w-3xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-300"><ShieldCheck size={14} /> Curated web directory</div>
              <h1 className="text-4xl font-bold tracking-tight text-white sm:text-6xl">Discover the best of<br /><span className="bg-gradient-to-r from-indigo-400 to-blue-400 bg-clip-text text-transparent">the internet.</span></h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-400 sm:text-lg">Explore handpicked websites, tools, and communities all in one place.</p>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
          <div className="mb-8 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} className="h-12 w-full rounded-2xl border border-slate-800 bg-slate-900/70 pl-11 pr-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500/70 focus:ring-4 focus:ring-indigo-500/10" placeholder="Search websites..." />
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-12 rounded-2xl border border-slate-800 bg-slate-900/70 px-4 text-sm text-slate-300 outline-none focus:border-indigo-500/70">
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
            <button onClick={openSubmission} className="primary-button h-12 justify-center"><Plus size={18} /> Submit a website</button>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-6 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-5 py-4 text-sm text-amber-200">
              Supabase is not configured yet. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env`.
            </div>
          )}
          {error && <div className="mb-6 rounded-2xl border border-red-500/25 bg-red-500/10 px-5 py-4 text-sm text-red-300">{error}</div>}
          {submissionMessage && (
            <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-5 py-4 text-sm text-emerald-300">
              <Check size={18} /><span className="flex-1">{submissionMessage}</span>
              <button type="button" onClick={() => setSubmissionMessage('')} className="opacity-60 hover:opacity-100" aria-label="Dismiss"><X size={16} /></button>
            </div>
          )}

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1,2,3,4,5,6].map((n) => <div key={n} className="h-64 animate-pulse rounded-3xl border border-slate-800 bg-slate-900/40" />)}</div>
          ) : filtered.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((website) => (
                <article key={website.id} className="group flex min-h-64 flex-col rounded-3xl border border-slate-800/90 bg-slate-900/50 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-indigo-500/40 hover:bg-slate-900 hover:shadow-2xl hover:shadow-indigo-950/30">
                  <div className="flex items-start justify-between gap-4">
                    <Logo website={website} />
                    <span className="rounded-full border border-indigo-400/15 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold text-indigo-300">{website.category}</span>
                  </div>
                  <h2 className="mt-5 text-lg font-bold text-white">{website.name}</h2>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-400">{website.description}</p>
                  <a href={normalizeUrl(website.url)} target="_blank" rel="noreferrer" className="mt-auto flex items-center justify-between border-t border-slate-800 pt-4 text-sm font-semibold text-slate-300 transition-colors group-hover:text-indigo-300">
                    Visit website <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-800 py-20 text-center"><Globe2 className="mx-auto text-slate-700" size={40} /><p className="mt-4 font-semibold text-slate-300">No websites found</p><p className="mt-1 text-sm text-slate-500">Try another search or category.</p></div>
          )}
        </section>
      </main>
      <footer className="border-t border-slate-800/80 bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <img src="/favicon.png" alt="" className="h-9 w-9 rounded-xl object-contain" />
            <div><p className="text-sm font-bold text-white">PROXII HUB</p><p className="mt-1 text-xs text-slate-500">Discover, submit, and share the web.</p></div>
          </div>
          <div className="flex items-center gap-2">
            <a href="https://www.facebook.com/oliver.duterte.legandin" target="_blank" rel="noreferrer" aria-label="Facebook" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-400 transition hover:border-blue-500/50 hover:bg-blue-500/10 hover:text-blue-400"><FontAwesomeIcon icon={faFacebook} /></a>
            <a href="https://www.facebook.com/oliver.duterte.legandin" target="_blank" rel="noreferrer" aria-label="Facebook Messenger" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-400 transition hover:border-sky-500/50 hover:bg-sky-500/10 hover:text-sky-400"><FontAwesomeIcon icon={faFacebookMessenger} /></a>
            <a href="https://www.tiktok.com/@jokes_034?is_from_webapp=1&sender_device=pc" target="_blank" rel="noreferrer" aria-label="TikTok" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-400 transition hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-violet-400"><FontAwesomeIcon icon={faTiktok} /></a>
          </div>
        </div>
        <div className="border-t border-slate-800/60 py-4 text-center text-xs text-slate-600">© {new Date().getFullYear()} Proxii HUB. All rights reserved.</div>
      </footer>
      <WebsiteModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onSaved={loadWebsites}
        onSuccess={(message) => setSubmissionMessage(message)}
        submittedBy={user?.username}
      />
      <AccountModal open={authOpen} initialMode={authMode} onClose={() => setAuthOpen(false)} onAuthenticated={handleAuthenticated} />
    </div>
  )
}

function AdminLogin({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState(import.meta.env.VITE_ADMIN_EMAIL || '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) {
      setError('Invalid administrator credentials.')
      setBusy(false)
      return
    }

    const { data: adminRow, error: roleError } = await supabase
      .from('app_admins')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle()
    if (roleError || !adminRow) {
      await supabase.auth.signOut()
      setError('This account is not authorized for administration.')
      setBusy(false)
      return
    }

    onLogin()
    setBusy(false)
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-5 py-12">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(99,102,241,.16),transparent_42%)]" />
      <form onSubmit={submit} className="relative w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/80 p-7 shadow-2xl shadow-black/40 backdrop-blur-xl">
        <div className="mb-7 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400"><ShieldCheck size={24} /></div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-400">Private control</p>
            <p className="mt-1 text-sm text-slate-500">Proxii HUB Administration</p>
          </div>
        </div>
        <h1 className="text-2xl font-bold text-white">Administrator sign in</h1>
        <p className="mt-2 text-sm text-slate-400">Enter an authorized Supabase administrator account.</p>
        <div className="mt-6 space-y-4">
          <label className="field-label">Admin email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" placeholder="admin@example.com" />
          </label>
          <label className="field-label">Password
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field-input" placeholder="••••••••" />
          </label>
        </div>
        {error && <p className="mt-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        <button disabled={busy} className="primary-button mt-5 w-full justify-center" type="submit">{busy ? 'Signing in...' : 'Enter dashboard'} <ArrowRight size={17} /></button>
      </form>
    </div>
  )
}

function AdminDashboard({ onLogout }: { onLogout: () => void }) {
  const [websites, setWebsites] = useState<Website[]>([])
  const [loading, setLoading] = useState(true)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editWebsite, setEditWebsite] = useState<Website | undefined>()

  async function load(showLoading = true) {
    if (showLoading) setLoading(true)
    setError('')
    const { data, error: loadError } = await supabase
      .from('websites')
      .select('*')
      .order('created_at', { ascending: false })
    if (loadError) setError(`Could not load websites: ${loadError.message}`)
    setWebsites(data || [])
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  function showSuccess(message: string) {
    setSuccess(message)
    setError('')
  }

  async function approve(id: string) {
    setActionBusy(id)
    setError('')
    const { error: updateError } = await supabase.from('websites').update({ is_approved: true }).eq('id', id)
    setActionBusy(null)
    if (updateError) {
      setError(`Could not approve website: ${updateError.message}`)
      return
    }
    showSuccess('Website approved and added to the live Hub.')
    await load(false)
  }

  async function deleteWebsite(id: string, logoUrl: string | null, confirmationMessage: string) {
    if (!confirm(confirmationMessage)) return
    setActionBusy(id)
    setError('')
    const { error: deleteError } = await supabase.from('websites').delete().eq('id', id)
    if (!deleteError && logoUrl?.includes('/storage/v1/object/public/website-logos/')) {
      const fileName = logoUrl.split('/website-logos/').pop()
      if (fileName) await supabase.storage.from('website-logos').remove([decodeURIComponent(fileName)])
    }
    setActionBusy(null)
    if (deleteError) {
      setError(`Could not delete website: ${deleteError.message}`)
      return
    }
    showSuccess('Website deleted successfully.')
    await load(false)
  }

  const pending = websites.filter((item) => !item.is_approved)
  const approved = websites.filter((item) => item.is_approved)

  return (
    <div className="min-h-screen bg-slate-950">
      <Header isAdmin />
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="flex items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-400">Management</p><h1 className="mt-2 text-3xl font-bold text-white">Dashboard</h1></div>
          <div className="flex gap-2">
            <button onClick={onLogout} className="secondary-button"><LogOut size={15} /><span className="hidden sm:inline">Logout</span></button>
            <button onClick={() => setAddOpen(true)} className="primary-button"><Plus size={17} /> <span className="hidden sm:inline">Add website</span></button>
          </div>
        </div>

        {(success || error) && (
          <div className={`mt-6 flex items-center gap-3 rounded-2xl border px-5 py-4 text-sm ${error ? 'border-red-500/30 bg-red-500/10 text-red-300' : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'}`}>
            {error ? <AlertCircle size={18} /> : <Check size={18} />}
            <span className="flex-1">{error || success}</span>
            <button type="button" onClick={() => { setSuccess(''); setError('') }} className="text-current opacity-60 hover:opacity-100" aria-label="Dismiss"><X size={16} /></button>
          </div>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[{ label: 'Approved', value: approved.length, icon: Check, color: 'text-emerald-400' }, { label: 'Pending', value: pending.length, icon: Clock3, color: 'text-amber-400' }, { label: 'Total', value: websites.length, icon: Globe2, color: 'text-indigo-400' }].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5"><div className="flex items-center justify-between"><p className="text-sm text-slate-400">{stat.label}</p><stat.icon size={18} className={stat.color} /></div><p className="mt-3 text-3xl font-bold text-white">{stat.value}</p></div>
          ))}
        </div>

        {pending.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 text-lg font-bold text-white">Pending submissions <span className="ml-2 rounded-full bg-amber-500/10 px-2 py-1 text-xs text-amber-300">{pending.length}</span></h2>
            <div className="space-y-3">
              {pending.map((website) => (
                <div key={website.id} className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-center">
                  <Logo website={website} size="small" /><div className="min-w-0 flex-1"><p className="font-semibold text-white">{website.name}</p><p className="mt-1 truncate text-sm text-slate-400">{website.description}</p><p className="mt-2 text-xs font-semibold text-indigo-300">Submitted by: {website.submitted_by || 'Unknown user'}</p></div>
                  <div className="flex gap-2">
                    <button disabled={actionBusy === website.id} onClick={() => deleteWebsite(website.id, website.logo_url, 'Reject and delete this submission?')} className="secondary-button text-red-300"><Trash2 size={15} /> Reject</button>
                    <button disabled={actionBusy === website.id} onClick={() => approve(website.id)} className="primary-button">{actionBusy === website.id ? <LoaderCircle size={15} className="animate-spin" /> : <Check size={15} />} Approve</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold text-white">Manage live websites</h2><button onClick={() => load()} className="secondary-button px-3" disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /><span className="hidden sm:inline">Refresh</span></button></div>
          {loading ? <div className="h-40 animate-pulse rounded-2xl bg-slate-900/50" /> : approved.length ? (
            <div className="overflow-hidden rounded-2xl border border-slate-800"><div className="overflow-x-auto"><table className="w-full text-left"><thead className="border-b border-slate-800 bg-slate-900/70 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-4">Website</th><th className="px-5 py-4">Category</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Actions</th></tr></thead><tbody>{approved.map((website) => (
              <tr key={website.id} className="border-b border-slate-800/70 last:border-0"><td className="px-5 py-4"><div className="flex items-center gap-3"><Logo website={website} size="small" /><div><p className="font-semibold text-slate-200">{website.name}</p><p className="max-w-xs truncate text-xs text-slate-500">{website.url}</p></div></div></td><td className="px-5 py-4 text-sm text-slate-400">{website.category}</td><td className="px-5 py-4"><span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400">Approved</span></td><td className="px-5 py-4"><div className="flex justify-end gap-1"><button onClick={() => setEditWebsite(website)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-indigo-300" aria-label="Edit"><Pencil size={16} /></button><button disabled={actionBusy === website.id} onClick={() => deleteWebsite(website.id, website.logo_url, 'Delete this live website permanently?')} className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-400" aria-label="Delete">{actionBusy === website.id ? <LoaderCircle size={16} className="animate-spin" /> : <Trash2 size={16} />}</button></div></td></tr>
            ))}</tbody></table></div></div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-800 py-16 text-center text-sm text-slate-500">No approved websites yet.</div>
          )}
        </section>
      </main>
      <WebsiteModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={() => load(false)} onSuccess={showSuccess} approvedMode />
      <WebsiteModal open={Boolean(editWebsite)} onClose={() => setEditWebsite(undefined)} onSaved={() => load(false)} onSuccess={showSuccess} initial={editWebsite} approvedMode />
    </div>
  )
}

function AccountModal({ open, initialMode = 'login', onClose, onAuthenticated }: {
  open: boolean
  initialMode?: 'login' | 'signup'
  onClose: () => void
  onAuthenticated: (user: Pick<HubUser, 'id' | 'username'>) => void
}) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setMode(initialMode)
      setUsername('')
      setPassword('')
      setError('')
    }
  }, [open, initialMode])

  if (!open) return null

  function usernameToEmail(value: string) {
    return `${value.toLowerCase()}@proxii-hub.local`
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const cleanUsername = username.trim()
    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanUsername)) {
      setError('Username must be 3–30 characters using letters, numbers, underscores, or hyphens.')
      setBusy(false)
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      setBusy(false)
      return
    }

    try {
      const email = usernameToEmail(cleanUsername)
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username: cleanUsername } },
        })
        if (signUpError) throw signUpError
        if (!data.session) throw new Error('Account created. Check your email or ask the administrator to disable email confirmation for account access.')

        const { data: profile } = await supabase
          .from('hub_profiles')
          .select('id, username')
          .eq('id', data.user!.id)
          .maybeSingle()
        onAuthenticated({ id: data.user!.id, username: profile?.username || cleanUsername })
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
        if (signInError) throw new Error('Invalid username or password.')

        const { data: profile, error: profileError } = await supabase
          .from('hub_profiles')
          .select('id, username')
          .eq('id', data.user.id)
          .maybeSingle()
        if (profileError) throw profileError
        if (!profile) throw new Error('This account has no username profile.')
        onAuthenticated({ id: profile.id, username: profile.username })
      }
      onClose()
    } catch (err) {
      await supabase.auth.signOut()
      setError(err instanceof Error ? err.message : 'Unable to authenticate.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-slate-700/70 bg-slate-900 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400"><UserRound size={20} /></div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close"><X size={20} /></button>
        </div>
        <div className="p-6">
          <div className="mb-6 grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950/50 p-1">
            <button type="button" onClick={() => { setMode('login'); setError('') }} className={`rounded-lg py-2 text-sm font-bold transition ${mode === 'login' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'}`}>Log In</button>
            <button type="button" onClick={() => { setMode('signup'); setError('') }} className={`rounded-lg py-2 text-sm font-bold transition ${mode === 'signup' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'}`}>Sign Up</button>
          </div>
          <h2 className="text-2xl font-bold text-white">{mode === 'login' ? 'Welcome back' : 'Create account'}</h2>
          <p className="mt-2 text-sm text-slate-400">Secure username and password account.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="field-label">Username
              <input required autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} className="field-input" placeholder="your_username" />
            </label>
            <label className="field-label">Password
              <input required type="password" minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="field-input" placeholder="••••••••" />
            </label>
            {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
            <button disabled={busy} type="submit" className="primary-button w-full justify-center">{busy ? 'Please wait...' : mode === 'login' ? 'Log In' : 'Sign Up'}</button>
          </form>
        </div>
      </div>
    </div>
  )
}

export default function HubApp() {
  const [authenticated, setAuthenticated] = useState(false)
  const [user, setUser] = useState<Pick<HubUser, 'id' | 'username'> | null>(null)

  useEffect(() => {
    async function syncSession(sessionUserId?: string) {
      if (!sessionUserId) {
        setUser(null)
        setAuthenticated(false)
        return
      }
      const { data: profile } = await supabase.from('hub_profiles').select('id, username').eq('id', sessionUserId).maybeSingle()
      setUser(profile ? { id: profile.id, username: profile.username } : null)
      const { data: adminRow } = await supabase.from('app_admins').select('user_id').eq('user_id', sessionUserId).maybeSingle()
      setAuthenticated(Boolean(adminRow))
    }

    void supabase.auth.getSession().then(({ data }) => void syncSession(data.session?.user.id))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => void syncSession(session?.user.id))
    return () => listener.subscription.unsubscribe()
  }, [])

  function authenticateUser(nextUser: Pick<HubUser, 'id' | 'username'>) {
    setUser(nextUser)
  }

  async function logoutUser() {
    await supabase.auth.signOut()
    setUser(null)
  }

  async function logoutAdmin() {
    await supabase.auth.signOut()
    setAuthenticated(false)
  }

  return (
    <Routes>
      <Route path="/" element={<PublicHub user={user} onAuthenticated={authenticateUser} onLogout={logoutUser} />} />
      <Route path="/admin" element={authenticated ? <AdminDashboard onLogout={logoutAdmin} /> : <AdminLogin onLogin={() => setAuthenticated(true)} />} />
    </Routes>
  )
}
