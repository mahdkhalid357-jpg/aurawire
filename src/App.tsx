import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type Category = 'Audio' | 'Wearables' | 'Charging' | 'Power' | 'Protection' | 'Essentials'
type Page = 'home' | 'shop' | 'product' | 'wishlist' | 'checkout' | 'orders' | 'profile' | 'admin' | 'track' | 'help' | 'notfound'
type Device = 'All' | 'Apple' | 'Samsung' | 'Google'
type OrderStatus = 'Confirmed' | 'Packed' | 'Shipped' | 'Delivered'
type IconName = 'arrow' | 'arrowUp' | 'search' | 'bag' | 'heart' | 'user' | 'menu' | 'x' | 'plus' | 'minus' | 'check' | 'truck' | 'shield' | 'package' | 'star' | 'filter' | 'trash' | 'chevron' | 'spark' | 'headphones' | 'edit'

type ApiProduct = {
  id: number
  name: string
  tagline: string
  category: string
  price: number
  oldPrice: number | null
  imageUrl: string
  badge: string | null
  stock: number
  rating: number
  description: string
  compatibility: string
}

type Product = {
  id: number
  name: string
  subtitle: string
  category: Category
  price: number
  oldPrice?: number
  image: string
  badge?: string
  tone: string
  rating: number
  stock: number
  devices: Device[]
  colors: string[]
  description: string
  compatibility: string
  features: string[]
  raw: ApiProduct
}

type CartItem = { id: number; qty: number; color: string }
type Order = {
  id: string
  items: CartItem[]
  total: number
  date: string
  status: OrderStatus
  name: string
  address: string
  payment: string
}
type Profile = { name: string; email: string; phone: string; address: string; city: string }
type Session = { email: string; token: string; expiresAt: number }
type ApiOrder = {
  id: number
  customerName: string
  phone: string
  address: string
  city: string
  paymentMethod: string
  total: number
  status: OrderStatus
  createdAtUtc: string
  items: Array<{ productId: number | null; productName: string; color: string; quantity: number; unitPrice: number }>
}
const fromApiOrder = (order: ApiOrder): Order => ({
  id: `AW-${order.id}`,
  items: order.items.map(x => ({ id: x.productId ?? -1, qty: x.quantity, color: x.color })),
  total: Number(order.total),
  date: new Date(order.createdAtUtc).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }),
  status: order.status,
  name: order.customerName,
  address: `${order.address}, ${order.city}`,
  payment: order.paymentMethod,
})

// Set VITE_API_URL on Railway (e.g. https://aurawire-api.up.railway.app). Locally it falls back to the dev API.
const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5085').replace(/\/+$/, '')
const SESSION_KEY = 'aurawire-session'
const expiryFrom = (seconds: number) => Date.now() + seconds * 1000
// A saved session is reused only if it is valid for at least another minute.
const savedSession = (): Session | null => {
  const saved = load<Session | null>(SESSION_KEY, null)
  return saved?.token && saved.expiresAt > expiryFrom(60) ? saved : null
}
const PRODUCTS_API = `${API_BASE}/api/products`
const categories: Category[] = ['Audio', 'Wearables', 'Charging', 'Power', 'Protection', 'Essentials']
// The database stores two categories under older names.
const toDbCategory = (category: Category) =>
  category === 'Protection' ? 'Cases' : category === 'Essentials' ? 'Accessories' : category
const badges = ['', 'NEW', 'SALE', 'BESTSELLER'] as const
type ProductForm = {
  name: string; category: Category; tagline: string; price: string; oldPrice: string; stock: string
  badge: string; rating: string; compatibility: string; description: string
}
const blankForm: ProductForm = {
  name: '', category: 'Audio', tagline: '', price: '', oldPrice: '', stock: '', badge: '', rating: '4.5', compatibility: '', description: '',
}

// ---- Real page addresses (so Back, refresh and shared links work) ----
type Route = { page: Page; id?: number; category: Category | 'All' }
function parseLocation(): Route {
  const [first, second] = window.location.pathname.toLowerCase().split('/').filter(Boolean)
  if (!first) return { page: 'home', category: 'All' }
  if (first === 'shop') {
    if (!second) return { page: 'shop', category: 'All' }
    const match = categories.find(c => c.toLowerCase() === second)
    return match ? { page: 'shop', category: match } : { page: 'notfound', category: 'All' }
  }
  if (first === 'product' && Number(second) > 0) return { page: 'product', id: Number(second), category: 'All' }
  if (first === 'account') return { page: 'profile', category: 'All' }
  const simplePages: Page[] = ['wishlist', 'checkout', 'orders', 'admin', 'track', 'help']
  return simplePages.includes(first as Page) && !second ? { page: first as Page, category: 'All' } : { page: 'notfound', category: 'All' }
}
const pageTitles: Record<Page, string> = {
  home: 'AuraWire | Elevate Your Everyday', shop: 'Shop', product: 'Product', wishlist: 'Wishlist', checkout: 'Checkout',
  orders: 'My orders', profile: 'My account', admin: 'Admin', track: 'Track your order', help: 'Help & FAQ', notfound: 'Page not found',
}
const devices: Device[] = ['All', 'Apple', 'Samsung', 'Google']
const statuses: OrderStatus[] = ['Confirmed', 'Packed', 'Shipped', 'Delivered']
const money = (amount: number) => `Rs. ${amount.toLocaleString('en-PK')}`
const image = (id: string, width = 1000) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`
const heroImage = image('photo-1505740106531-4243f3831c78', 1400)
const editorialImage = image('photo-1645781157706-0d26c38a7458', 1400)
const blankProfile: Profile = { name: '', email: '', phone: '', address: '', city: '' }

// Styling-only catalogue metadata. Prices, names, stock and IDs come from the database.
const looks: Record<string, { tone: string; colors: string[]; features: string[]; photo?: string }> = {
  'Studio One': { tone: 'lilac', colors: ['Graphite', 'Ivory', 'Sand'], features: ['Wireless connection', 'Soft ear cushions', 'Built-in microphone'], photo: 'photo-1505740106531-4243f3831c78' },
  'Pulse Buds': { tone: 'peach', colors: ['Black', 'White'], features: ['Charging case', 'Touch controls', 'Wireless audio'] },
  'MagDock': { tone: 'mint', colors: ['Black', 'White'], features: ['Wireless charging', 'Non-slip base', 'Desk-friendly design'] },
  'Sunset Case': { tone: 'sand', colors: ['Sunset', 'Lavender', 'Black'], features: ['Protective edges', 'Comfortable grip', 'Lightweight construction'] },
  'Core Bank': { tone: 'ice', colors: ['Silver', 'Black'], features: ['Portable battery', 'USB charging', 'Compact design'] },
  'Link Cable': { tone: 'cream', colors: ['Black', 'White'], features: ['Reinforced connection', 'Flexible cable', 'Everyday charging'] },
  'Orbit Speaker': { tone: 'lilac', colors: ['Black', 'Stone'], features: ['Bluetooth connection', 'Rechargeable battery', 'Portable sound'] },
  'Motion Watch': { tone: 'peach', colors: ['Black', 'Silver'], features: ['Activity tracking', 'Smart notifications', 'Comfortable strap'] },
  'Skyline Case': { tone: 'mint', colors: ['Blue', 'Graphite'], features: ['Slim protection', 'Camera protection', 'Precision cutouts'] },
  'Night Charge': { tone: 'cream', colors: ['Black'], features: ['Travel-ready size', 'Simple charging', 'Compact profile'] },
  'Halo Headphones': { tone: 'ice', colors: ['Black', 'Gold'], features: ['Wireless audio', 'Padded ear cups', 'Adjustable fit'] },
  'Arc Stand': { tone: 'sand', colors: ['Graphite', 'Silver'], features: ['Desk-friendly footprint', 'Comfortable viewing angle', 'Stable support'] },
}

function toProduct(raw: ApiProduct): Product {
  const categoryName = raw.category === 'Cases' ? 'Protection'
    : raw.category === 'Accessories' ? 'Essentials' : raw.category
  const category: Category = categories.includes(categoryName as Category)
    ? categoryName as Category : 'Essentials'
  const visual = looks[raw.name]
  const compatible = (raw.compatibility ?? '').toLowerCase()
  const matched: Device[] = []
  if (/iphone|ipad|apple|ios/.test(compatible)) matched.push('Apple')
  if (/samsung|galaxy/.test(compatible)) matched.push('Samsung')
  if (/pixel|google/.test(compatible)) matched.push('Google')
  return {
    id: raw.id,
    name: raw.name,
    subtitle: raw.tagline || 'Everyday tech accessory',
    category,
    price: Number(raw.price),
    oldPrice: raw.oldPrice == null ? undefined : Number(raw.oldPrice),
    image: raw.imageUrl?.trim()
      ? (raw.imageUrl.trim().startsWith('/') ? `${API_BASE}${raw.imageUrl.trim()}` : raw.imageUrl.trim())
      : (visual?.photo ? image(visual.photo) : heroImage),
    badge: raw.badge ?? undefined,
    stock: Number(raw.stock),
    rating: Number(raw.rating),
    tone: visual?.tone ?? 'cream',
    colors: visual?.colors ?? ['Standard'],
    features: visual?.features ?? [],
    compatibility: raw.compatibility || 'Please confirm compatibility before ordering.',
    devices: matched.length ? matched : ['All'],
    description: raw.description || raw.tagline || 'Thoughtfully selected for your everyday.',
    raw,
  }
}

const iconPaths: Record<IconName, string> = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  arrowUp: 'M5 19 19 5M8 5h11v11',
  search: 'm21 21-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
  bag: 'M5 8h14l1 13H4L5 8ZM9 9V6a3 3 0 0 1 6 0v3',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  x: 'M18 6 6 18M6 6l12 12',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'm5 12 4 4L19 6',
  truck: 'M3 5h12v12H3V5Zm12 4h4l3 4v4h-7V9ZM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  shield: 'M12 2 4 5v6c0 5 3.5 8.5 8 11 4.5-2.5 8-6 8-11V5l-8-3Zm-4 10 3 3 5-6',
  package: 'm12 2 9 5-9 5-9-5 9-5ZM3 7v10l9 5 9-5V7m-9 5v10',
  star: 'm12 2 3.1 6.3 6.9 1-5 4.8 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.8 6.9-1L12 2Z',
  filter: 'M4 7h16M7 12h10M10 17h4',
  trash: 'M4 7h16M10 11v7M14 11v7M6 7l1 14h10l1-14M9 7V4h6v3',
  chevron: 'm9 18 6-6-6-6',
  spark: 'm12 2 2 7 7 3-7 2-2 7-2-7-7-2 7-3 2-7Z',
  headphones: 'M3 15v-3a9 9 0 0 1 18 0v3M3 15v4h5v-7H3v3Zm18 0v4h-5v-7h5v3Z',
  edit: 'M4 20h4l12-12-4-4L4 16v4Zm10-14 4 4',
}
function Icon({ name, size = 20, filled = false }: { name: IconName; size?: number; filled?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name]}/></svg>
}
function Photo({ src, alt, className = '', eager = false }: { src: string; alt: string; className?: string; eager?: boolean }) {
  return <img src={src} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} onError={e => {
    const element = e.currentTarget
    if (!element.src.includes('photo-1645781157706')) element.src = editorialImage
  }}/>
}
function load<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}

function ProductCard({ product, liked, open, add, toggle }: {
  product: Product; liked: boolean; open: (id: number) => void;
  add: (p: Product) => void; toggle: (id: number) => void
}) {
  return <article className="product-card">
    <div className={`product-media tone-${product.tone}`}>
      <button className="product-media-link" onClick={() => open(product.id)} aria-label={`View ${product.name}`}>
        <Photo src={product.image} alt={`${product.subtitle} product photo`}/>
      </button>
      {product.badge && <span className="product-badge">{product.badge}</span>}
      <button className={`favourite ${liked ? 'is-liked' : ''}`} onClick={() => toggle(product.id)} aria-label="Toggle wishlist"><Icon name="heart" size={18} filled={liked}/></button>
      <button className="product-add" disabled={product.stock <= 0} onClick={() => add(product)}><Icon name="plus" size={17}/> {product.stock > 0 ? 'Quick add' : 'Sold out'}</button>
    </div>
    <div className="product-meta"><span>{product.category}</span><span><Icon name="star" size={13} filled/> {product.rating.toFixed(1)}</span></div>
    <button className="product-title" onClick={() => open(product.id)}>{product.name}</button>
    <p className="product-subtitle">{product.subtitle}</p>
    <div className="product-price"><strong>{money(product.price)}</strong>{product.oldPrice != null && <del>{money(product.oldPrice)}</del>}{product.oldPrice != null && product.oldPrice > product.price && <span className="price-save">-{Math.round((1 - product.price / product.oldPrice) * 100)}%</span>}</div>
    {product.stock > 0 && product.stock < 25 && <p className="stock-low">Only {product.stock} left</p>}
  </article>
}

function SkeletonCard() {
  return <div className="product-card skeleton-card" aria-hidden="true"><div className="skeleton-media"/><span className="skeleton-line short"/><span className="skeleton-line"/><span className="skeleton-line tiny"/></div>
}

export default function App() {
  const [initialRoute] = useState(parseLocation)
  const [page, setPage] = useState<Page>(initialRoute.page)
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [cart, setCart] = useState<CartItem[]>(() => load('aurawire-guest-cart', []))
  const [wishlist, setWishlist] = useState<number[]>(() => load('aurawire-guest-wishlist', []))
  const [orders, setOrders] = useState<Order[]>([])
  const [profile, setProfile] = useState<Profile>(blankProfile)
  const [session, setSession] = useState<Session | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminOrders, setAdminOrders] = useState<Order[]>([])
  const [adminCheckError, setAdminCheckError] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [device, setDevice] = useState<Device>('All')
  const [category, setCategory] = useState<Category | 'All'>(initialRoute.category)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('featured')
  const [selectedId, setSelectedId] = useState(initialRoute.id ?? 0)
  const [selectedColor, setSelectedColor] = useState('Standard')
  const [qty, setQty] = useState(1)
  const [drawer, setDrawer] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [notice, setNotice] = useState('')
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  // Admin product editor (editingId null = adding a new product)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<ProductForm>(blankForm)
  const formImageInput = useRef<HTMLInputElement>(null)
  const [formImage, setFormImage] = useState<File | null>(null)
  const [formPreview, setFormPreview] = useState('')
  const [formBusy, setFormBusy] = useState(false)
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null)
  // Order tracking
  const [trackNumber, setTrackNumber] = useState('')
  const [trackPhone, setTrackPhone] = useState('')
  const [trackResult, setTrackResult] = useState<Order | null>(null)
  const [trackError, setTrackError] = useState('')
  const [trackBusy, setTrackBusy] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [imageBusyId, setImageBusyId] = useState<number | null>(null)
  const [deleteArmedId, setDeleteArmedId] = useState<number | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)

  const reloadProducts = useCallback(async (signal?: AbortSignal): Promise<void> => {
    try {
      const response = await fetch(PRODUCTS_API, { cache: 'no-store', signal })
      if (!response.ok) throw new Error(`Products API returned ${response.status}`)
      const data: unknown = await response.json()
      if (!Array.isArray(data)) throw new Error('Invalid products data')
      if (signal?.aborted) return
      const result = (data as ApiProduct[]).map(toProduct)
      setProducts(result)
      setCatalogError('')
      const ids = new Set(result.map(p => p.id))
      setCart(previous => previous.filter(item => ids.has(item.id)))
      setWishlist(previous => previous.filter(id => ids.has(id)))
    } catch (error) {
      if (signal?.aborted) return
      console.error('Unable to load products:', error)
      setCatalogError(`Cannot reach the AuraWire API at ${API_BASE}. Please make sure the backend is running.`)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  // Release temporary preview URLs to avoid keeping large images in browser memory.
  useEffect(() => () => {
    if (formPreview) URL.revokeObjectURL(formPreview)
  }, [formPreview])

  useEffect(() => {
    const controller = new AbortController()
    // Async fetch on mount: state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reloadProducts(controller.signal)
    return () => controller.abort()
  }, [reloadProducts])
  // Browser storage is for guests ONLY. Signed-in cart/wishlist/orders use the database.
  useEffect(() => { if (!session) localStorage.setItem('aurawire-guest-cart', JSON.stringify(cart)) }, [cart, session])
  useEffect(() => { if (!session) localStorage.setItem('aurawire-guest-wishlist', JSON.stringify(wishlist)) }, [wishlist, session])
  useEffect(() => {
    if (session) localStorage.setItem(`aurawire-profile:${session.email}`, JSON.stringify(profile))
  }, [profile, session])
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 3500); return () => clearTimeout(timer) }, [notice])
  useEffect(() => {
    if (!session) return
    const delay = Math.max(0, session.expiresAt - Date.now())
    const timer = window.setTimeout(() => { localStorage.removeItem(SESSION_KEY); setSession(null); setIsAdmin(false); setAdminOrders([]); setOrders([]); setCart(load('aurawire-guest-cart', [])); setWishlist(load('aurawire-guest-wishlist', [])); setProfile(blankProfile); setAdminCheckError(''); setPage('profile'); window.history.pushState(null, '', '/account'); setNotice('Your session expired. Please sign in again.') }, delay)
    return () => clearTimeout(timer)
  }, [session])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setDrawer(false); setMobileMenu(false) } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Browser Back/Forward: show the page that matches the address bar.
  useEffect(() => {
    const onPop = () => {
      const route = parseLocation()
      setPage(route.page)
      setCategory(route.category)
      if (route.id) { setSelectedId(route.id); setQty(1) }
      setDrawer(false)
      setMobileMenu(false)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const selected = products.find(p => p.id === selectedId)
  const selectedFinish = selected && selected.colors.includes(selectedColor) ? selectedColor : selected?.colors[0] ?? 'Standard'

  // Browser tab title follows the page, e.g. "Pulse Buds | AuraWire".
  useEffect(() => {
    const name = page === 'product' && selected ? selected.name
      : page === 'shop' && category !== 'All' ? category : pageTitles[page]
    document.title = page === 'home' ? pageTitles.home : `${name} | AuraWire`
  }, [page, selected, category])
  const featured = products.filter(p => device === 'All' || p.devices.includes('All') || p.devices.includes(device)).slice(0, 4)
  const shopProducts = useMemo(() => {
    const list = products.filter(p =>
      (category === 'All' || p.category === category) &&
      (device === 'All' || p.devices.includes('All') || p.devices.includes(device)) &&
      `${p.name} ${p.subtitle} ${p.category}`.toLowerCase().includes(search.trim().toLowerCase())
    )
    if (sort === 'low') list.sort((a, b) => a.price - b.price)
    if (sort === 'high') list.sort((a, b) => b.price - a.price)
    if (sort === 'rating') list.sort((a, b) => b.rating - a.rating)
    if (sort === 'new') list.reverse()
    return list
  }, [products, category, device, search, sort])

  const detailedCart = cart.flatMap(line => { const product = products.find(p => p.id === line.id); return product ? [{ line, product }] : [] })
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0)
  const subtotal = detailedCart.reduce((sum, { line, product }) => sum + line.qty * product.price, 0)
  const shipping = subtotal === 0 || subtotal >= 6000 ? 0 : 250
  const total = subtotal + shipping
  const notify = (message: string) => setNotice(message)

  function urlFor(next: Page, cat: Category | 'All' = 'All', id = selectedId) {
    if (next === 'home') return '/'
    if (next === 'shop') return cat === 'All' ? '/shop' : `/shop/${cat.toLowerCase()}`
    if (next === 'product') return `/product/${id}`
    if (next === 'profile') return '/account'
    return `/${next}`
  }
  function go(next: Page, url = urlFor(next)) {
    if (next === 'admin' && (!session || !isAdmin)) {
      notify('Please sign in with an admin account')
      next = 'profile'
      url = '/account'
    }
    if (window.location.pathname !== url) window.history.pushState(null, '', url)
    setPage(next)
    setMobileMenu(false)
    setDrawer(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function shop(cat: Category | 'All' = 'All') { setCategory(cat); setSearch(''); go('shop', urlFor('shop', cat)) }
  function filterCategory(cat: Category | 'All') {
    setCategory(cat)
    window.history.replaceState(null, '', urlFor('shop', cat))
  }
  function openSearch() { shop(); window.setTimeout(() => searchInput.current?.focus(), 350) }
  function openProduct(id: number) {
    const product = products.find(p => p.id === id)
    if (!product) return
    setSelectedId(id)
    setSelectedColor(product.colors[0] ?? 'Standard')
    setQty(1)
    go('product', urlFor('product', 'All', id))
  }
  function authenticatedHeaders(token: string): HeadersInit {
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  }
  async function apiRequest(url: string, token: string, init: RequestInit = {}): Promise<Response> {
    const response = await fetch(`${API_BASE}${url}`, {
      ...init, headers: { ...authenticatedHeaders(token), ...(init.headers as Record<string, string> ?? {}) },
    })
    if (!response.ok) throw new Error(await readError(response))
    return response
  }
  async function fetchAccountData(token: string, admin: boolean): Promise<{
    cart: CartItem[]; wishlist: number[]; orders: Order[]; adminOrders: Order[]
  }> {
    const requests: Promise<Response>[] = [
      apiRequest('/api/cart', token),
      apiRequest('/api/wishlist', token),
      apiRequest('/api/orders', token),
    ]
    if (admin) requests.push(apiRequest('/api/orders/admin', token))
    // The subscriber count is a nice-to-have; never let it block signing in.
    if (admin) apiRequest('/api/newsletter/count', token)
      .then(response => response.json())
      .then((result: { count?: number }) => setSubscriberCount(result.count ?? 0))
      .catch(() => setSubscriberCount(null))
    const responses = await Promise.all(requests)
    const loadedCart: CartItem[] = await responses[0].json()
    const loadedWish: number[] = await responses[1].json()
    const loadedOrders: ApiOrder[] = await responses[2].json()
    const loadedAdminOrders: ApiOrder[] = admin ? await responses[3].json() : []
    return {
      cart: loadedCart,
      wishlist: loadedWish,
      orders: loadedOrders.map(fromApiOrder),
      adminOrders: loadedAdminOrders.map(fromApiOrder),
    }
  }
  async function toggleWish(id: number) {
    if (!session) {
      setWishlist(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])
      notify(wishlist.includes(id) ? 'Removed from your wishlist' : 'Saved to your wishlist. Sign in to keep it on all your devices.')
      return
    }
    try {
      const liked = wishlist.includes(id)
      await apiRequest(`/api/wishlist/${id}`, session.token, { method: liked ? 'DELETE' : 'PUT' })
      setWishlist(previous => liked ? previous.filter(value => value !== id) : [...previous, id])
      notify(liked ? 'Removed from your wishlist' : 'Saved to your wishlist')
    } catch (error) { notify(error instanceof Error ? error.message : 'Wishlist update failed') }
  }
  function quantityInCart(id: number) { return cart.filter(item => item.id === id).reduce((sum, item) => sum + item.qty, 0) }
  async function addToCart(product: Product, color = product.colors[0] ?? 'Standard', amount = 1) {
    const allowed = Math.min(amount, product.stock - quantityInCart(product.id))
    if (allowed <= 0) { notify('You already have all available stock in your bag'); return }
    if (session) {
      try {
        const currentQty = cart.find(item => item.id === product.id && item.color === color)?.qty ?? 0
        await apiRequest('/api/cart', session.token, {
          method: 'PUT', body: JSON.stringify({ productId: product.id, color, quantity: currentQty + allowed }),
        })
      } catch (error) { notify(error instanceof Error ? error.message : 'Cart update failed'); return }
    }
    setCart(previous => {
      const existing = previous.some(item => item.id === product.id && item.color === color)
      return existing
        ? previous.map(item => item.id === product.id && item.color === color ? { ...item, qty: item.qty + allowed } : item)
        : [...previous, { id: product.id, qty: allowed, color }]
    })
    notify(`${product.name} added to your bag`)
    setDrawer(true)
  }
  async function setCartQuantity(id: number, color: string, quantity: number) {
    if (session) {
      try {
        await apiRequest('/api/cart', session.token, {
          method: 'PUT', body: JSON.stringify({ productId: id, color, quantity }),
        })
      } catch (error) { notify(error instanceof Error ? error.message : 'Cart update failed'); return }
    }
    setCart(previous => previous.map(item => item.id === id && item.color === color ? { ...item, qty: quantity } : item).filter(item => item.qty > 0))
  }
  function changeQty(id: number, color: string, change: number) {
    const product = products.find(p => p.id === id)
    const line = cart.find(item => item.id === id && item.color === color)
    if (!line) return
    const other = cart.filter(x => x.id === id && x.color !== color).reduce((sum, x) => sum + x.qty, 0)
    const quantity = Math.min(Math.max(0, line.qty + change), Math.max(0, (product?.stock ?? 0) - other))
    void setCartQuantity(id, color, quantity)
  }
  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (checkoutBusy || detailedCart.length === 0) return
    setCheckoutBusy(true)
    try {
      const details = {
        customerName: profile.name.trim(),
        phone: profile.phone.trim(),
        address: profile.address.trim(),
        city: profile.city.trim(),
        paymentMethod: 'Cash on Delivery',
      }
      let response: Response
      if (session) {
        // Signed-in checkout uses the account's saved cart.
        response = await apiRequest('/api/orders', session.token, {
          method: 'POST',
          body: JSON.stringify(details),
        })
      } else {
        // Guest checkout sends guest cart lines; the API looks up prices in the database.
        response = await fetch(`${API_BASE}/api/orders/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...details,
            email: profile.email.trim(),
            items: cart.map(item => ({
              productId: item.id,
              color: item.color,
              quantity: item.qty,
            })),
          }),
        })
        if (!response.ok) throw new Error(await readError(response))
      }
      const created: ApiOrder = await response.json()
      const savedOrder = fromApiOrder(created)
      setOrders(previous => session ? [savedOrder, ...previous] : [savedOrder])
      setCart([])
      // A guest receives a visible confirmation but cannot access account order history.
      if (session && isAdmin) {
        try {
          const all = await apiRequest('/api/orders/admin', session.token)
          const adminOrderData: ApiOrder[] = await all.json()
          setAdminOrders(adminOrderData.map(fromApiOrder))
        } catch (error) {
          console.error('The order saved, but the admin list could not refresh:', error)
        }
      }
      void reloadProducts()
      go('orders')
      notify(`Thank you! Order AW-${created.id} is confirmed. Keep this number to track your order.`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Checkout failed')
    } finally {
      setCheckoutBusy(false)
    }
  }
  async function updateOrderStatus(id: string, status: OrderStatus) {
    if (!session || !isAdmin) return
    try {
      const numericId = Number(id.replace(/^AW-/, ''))
      await apiRequest(`/api/orders/${numericId}/status`, session.token, {
        method: 'PUT', body: JSON.stringify({ status }),
      })
      setAdminOrders(previous => previous.map(order => order.id === id ? { ...order, status } : order))
      setOrders(previous => previous.map(order => order.id === id ? { ...order, status } : order))
      notify('Order status updated')
    } catch (error) { notify(error instanceof Error ? error.message : 'Unable to update status') }
  }

  // Turns an API error (JSON problem details or plain text) into a readable message.
  async function readError(response: Response): Promise<string> {
    const fallback = response.status === 401 ? 'Incorrect email or password.' : `Something went wrong (error ${response.status}). Please try again.`
    const text = await response.text().catch(() => '')
    // Sign-in failures come back as short codes ("Failed", "LockedOut"); show them in plain words.
    if (response.status === 401) {
      return text.includes('LockedOut')
        ? 'Too many failed attempts. Please wait 5 minutes and try again.'
        : 'Incorrect email or password.'
    }
    try {
      const body: string | { title?: string; detail?: string; errors?: Record<string, string[]> } = JSON.parse(text)
      if (typeof body === 'string') return body
      return Object.values(body.errors ?? {}).flat()[0] ?? body.detail ?? body.title ?? fallback
    } catch { return text && text.length < 200 ? text : fallback }
  }
  // Loads the signed-in account (used after login and when restoring a saved session on page load).
  async function startSession(token: string, expiresAt: number, fallbackEmail: string) {
    const accountResponse = await fetch(`${API_BASE}/api/auth/manage/info`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!accountResponse.ok) throw new Error(await readError(accountResponse))
    const accountInfo: { email?: string } = await accountResponse.json()
    const email = accountInfo.email ?? fallbackEmail
    // Verify Admin membership on the server; email alone never grants admin access.
    let verifiedAdmin = false
    let adminError = ''
    try {
      const adminResponse = await fetch(`${API_BASE}/api/auth/admin-status`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (adminResponse.ok) {
        const result: { isAdmin?: boolean } = await adminResponse.json()
        verifiedAdmin = result.isAdmin === true
      } else if (adminResponse.status !== 403) {
        adminError = `Admin verification returned HTTP ${adminResponse.status}.`
      }
    } catch {
      adminError = 'Admin verification is unavailable. Check that the API is running.'
    }
    const accountData = await fetchAccountData(token, verifiedAdmin)
    // Set these together so the signed-in user's data never overwrites guest storage.
    setIsAdmin(verifiedAdmin)
    setAdminCheckError(adminError)
    setSession({ email, token, expiresAt })
    localStorage.setItem(SESSION_KEY, JSON.stringify({ email, token, expiresAt }))
    setCart(accountData.cart)
    setWishlist(accountData.wishlist)
    setOrders(accountData.orders)
    setAdminOrders(accountData.adminOrders)
    const savedProfile = load<Profile>(`aurawire-profile:${email}`, blankProfile)
    setProfile({ ...(savedProfile.name || savedProfile.address ? savedProfile : blankProfile), email })
  }
  // Keep the user signed in across page refreshes until the token expires.
  const sessionRestored = useRef(false)
  useEffect(() => {
    if (sessionRestored.current) return
    sessionRestored.current = true
    const saved = savedSession()
    if (!saved) { localStorage.removeItem(SESSION_KEY); return }
    // Async: account state is only set after the API calls resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startSession(saved.token, saved.expiresAt, saved.email).catch(() => localStorage.removeItem(SESSION_KEY))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (authBusy) return
    setAuthBusy(true)
    setAuthError('')
    try {
      const credentials = { email: authEmail.trim(), password: authPassword }
      if (authMode === 'register') {
        const registration = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
        })
        if (!registration.ok) throw new Error(await readError(registration))
      }
      const loginResponse = await fetch(`${API_BASE}/api/auth/login?useCookies=false`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
      })
      if (!loginResponse.ok) throw new Error(await readError(loginResponse))
      const tokenResponse: { accessToken?: string; expiresIn?: number } = await loginResponse.json()
      if (!tokenResponse.accessToken) throw new Error('No access token returned from login API')
      await startSession(tokenResponse.accessToken, expiryFrom(tokenResponse.expiresIn ?? 3600), credentials.email)
      setAuthPassword('')
      notify(authMode === 'register' ? 'Account created successfully!' : 'Welcome back!')
      go('profile')
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Sign-in failed. Please try again.')
    } finally { setAuthBusy(false) }
  }
  function logout() {
    localStorage.removeItem(SESSION_KEY)
    setSession(null)
    setIsAdmin(false)
    setAdminOrders([])
    setOrders([])
    setCart(load('aurawire-guest-cart', []))
    setWishlist(load('aurawire-guest-wishlist', []))
    setAdminCheckError('')
    setPage('profile')
    if (window.location.pathname !== '/account') window.history.pushState(null, '', '/account')
    setAuthPassword('')
    setAuthError('')
    setAuthMode('login')
    setProfile(blankProfile)
    notify('You have been signed out')
  }
  // Supports initial product photos and changing a saved product's photo.
  async function uploadProductImage(file: File, existingProductId?: number): Promise<string> {
    if (!session || !isAdmin) throw new Error('Admin login required.')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      throw new Error('Only JPG, PNG or WebP pictures are supported.')
    if (!file.size || file.size > 5 * 1024 * 1024)
      throw new Error('Choose a non-empty picture smaller than 5 MB.')

    const data = new FormData()
    data.append('file', file)
    if (existingProductId !== undefined) data.append('productId', String(existingProductId))

    const response = await fetch(`${PRODUCTS_API}/upload-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
      body: data, // Browser sets the multipart Content-Type and boundary.
    })
    if (!response.ok) throw new Error(await readError(response))
    const result: { imageUrl?: string } = await response.json()
    if (!result.imageUrl) throw new Error('Image upload returned no URL.')
    return result.imageUrl
  }

  function chooseFormImage(file: File | null) {
    if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024 || file.size === 0)) {
      notify('Choose a JPG, PNG or WebP image (maximum 5 MB).')
      return
    }
    if (!file && formImageInput.current) formImageInput.current.value = ''
    setFormImage(file)
    setFormPreview(file ? URL.createObjectURL(file) : '')
  }
  function openEditor(product?: Product) {
    setEditingId(product?.id ?? null)
    setForm(product ? {
      name: product.raw.name, category: product.category, tagline: product.raw.tagline ?? '',
      price: String(product.raw.price), oldPrice: product.raw.oldPrice == null ? '' : String(product.raw.oldPrice),
      stock: String(product.raw.stock), badge: product.raw.badge ?? '', rating: String(product.raw.rating),
      compatibility: product.raw.compatibility ?? '', description: product.raw.description ?? '',
    } : blankForm)
    chooseFormImage(null)
    setEditorOpen(true)
  }
  function closeEditor() { setEditorOpen(false); chooseFormImage(null) }
  const setField = (field: keyof ProductForm, value: string) => setForm(previous => ({ ...previous, [field]: value }))
  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || !isAdmin || formBusy) return
    const price = Number(form.price)
    const stock = Number(form.stock)
    const rating = Number(form.rating)
    const oldPrice = form.oldPrice.trim() ? Number(form.oldPrice) : null
    if (!form.name.trim() || !(price > 0) || !Number.isInteger(stock) || stock < 0 ||
      !(rating >= 0 && rating <= 5) || (oldPrice !== null && !(oldPrice > 0))) {
      notify('Please check the price, stock and rating fields'); return
    }
    if (editingId === null && !formImage) { notify('Please choose a product photo'); return }
    setFormBusy(true)
    try {
      const imageUrl = editingId === null && formImage ? await uploadProductImage(formImage) : ''
      const payload = {
        name: form.name.trim(), category: toDbCategory(form.category), tagline: form.tagline.trim(),
        price, oldPrice, imageUrl, badge: form.badge || null, stock, rating,
        description: form.description.trim(), compatibility: form.compatibility.trim(),
      }
      await apiRequest(editingId === null ? '/api/products' : `/api/products/${editingId}`, session.token, {
        method: editingId === null ? 'POST' : 'PUT', body: JSON.stringify(payload),
      })
      if (editingId !== null && formImage) await uploadProductImage(formImage, editingId)
      await reloadProducts()
      notify(editingId === null ? 'Product added' : 'Product updated')
      closeEditor()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save the product')
    } finally {
      setFormBusy(false)
    }
  }

  async function trackOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (trackBusy) return
    const id = Number(trackNumber.trim().replace(/^aw-?/i, ''))
    if (!Number.isInteger(id) || id <= 0) { setTrackError('Enter the order number from your confirmation, for example AW-12.'); return }
    setTrackBusy(true)
    setTrackError('')
    setTrackResult(null)
    try {
      const response = await fetch(`${API_BASE}/api/orders/guest/track?orderId=${id}&phone=${encodeURIComponent(trackPhone.trim())}`, { cache: 'no-store' })
      if (!response.ok) throw new Error(await readError(response))
      setTrackResult(fromApiOrder(await response.json()))
    } catch (error) {
      setTrackError(error instanceof Error ? error.message : 'We could not find that order.')
    } finally {
      setTrackBusy(false)
    }
  }

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const email = new FormData(formElement).get('email')?.toString().trim() ?? ''
    try {
      const response = await fetch(`${API_BASE}/api/newsletter`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
      })
      if (!response.ok) throw new Error(await readError(response))
      formElement.reset()
      setSubscribed(true)
      notify("You're subscribed. Welcome to AuraWire!")
    } catch (error) { notify(error instanceof Error ? error.message : 'Subscription failed. Please try again.') }
  }

  async function changeProductPicture(id: number, file: File) {
    if (imageBusyId !== null) return
    setImageBusyId(id)
    try {
      await uploadProductImage(file, id)
      await reloadProducts()
      notify('Product photo updated')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to update product picture')
    } finally {
      setImageBusyId(null)
    }
  }

  // Two-step delete: the first click arms the button, the second click deletes.
  async function deleteProduct(id: number) {
    if (!session || !isAdmin) return
    if (deleteArmedId !== id) { setDeleteArmedId(id); return }
    setDeleteArmedId(null)
    try {
      await apiRequest(`/api/products/${id}`, session.token, { method: 'DELETE' })
      await reloadProducts()
      notify('Product deleted')
    } catch (error) { notify(error instanceof Error ? error.message : 'Unable to delete product') }
  }

  const cards = (items: Product[], skeletons = 4) => <div className="product-grid">{items.length === 0 && loading
    ? Array.from({ length: skeletons }, (_, index) => <SkeletonCard key={index}/>)
    : items.map(p => <ProductCard key={p.id} product={p} liked={wishlist.includes(p.id)} open={openProduct} add={addToCart} toggle={toggleWish}/>)
  }</div>
  const heading = (eyebrow: string, title: string, description: string) => <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
  const empty = (title: string, description: string) => <div className="empty-state"><div className="empty-icon"><Icon name="spark" size={30}/></div><h2>{title}</h2><p>{description}</p><button className="btn btn-dark" onClick={() => shop()}>Explore the collection <Icon name="arrow" size={17}/></button></div>
  const summary = <div className="summary"><span className="eyebrow">ORDER SUMMARY</span><h3>Your order</h3><div><span>Subtotal ({cartCount} {cartCount === 1 ? 'item' : 'items'})</span><strong>{money(subtotal)}</strong></div><div><span>Delivery</span><strong>{shipping ? money(shipping) : 'Free'}</strong></div><div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div><p>{shipping ? `Add ${money(6000 - subtotal)} more for free delivery.` : 'You qualify for free delivery.'}</p><div className="safe-note"><Icon name="shield" size={17}/> Pay in cash when your order arrives</div></div>
  const orderCard = (order: Order) => <article className="order-card" key={order.id}><div className="order-top"><div><span className="eyebrow">ORDER {order.id}</span><h3>{order.date}</h3><p>{order.name} · {order.payment}</p></div><span className="status-chip">{order.status}</span></div><div className="progress-track">{statuses.map((status, index) => <div key={status} className={statuses.indexOf(order.status) >= index ? 'complete' : ''}><span><Icon name="check" size={13}/></span><small>{status}</small></div>)}</div><div className="order-items">{order.items.map((line, index) => <span key={`${order.id}-${index}`}>{products.find(p => p.id === line.id)?.name ?? 'Item'} × {line.qty}</span>)}</div><div className="order-bottom"><span>{order.address}</span><strong>{money(order.total)}</strong></div></article>
  const newsletterForm = (variant: 'large' | 'small') => subscribed
    ? <p className={`subscribed-note subscribed-${variant}`}><Icon name="check" size={18}/> Thanks for subscribing! Look out for our next email.</p>
    : <form onSubmit={subscribe}><input name="email" type="email" aria-label="Email address for newsletter" placeholder={variant === 'large' ? 'Your email address' : 'Email address'} required/><button type="submit" aria-label="Subscribe">{variant === 'large' ? <>SIGN ME UP <Icon name="arrow" size={18}/></> : <Icon name="arrow" size={18}/>}</button></form>
  const navCategories: Category[] = ['Audio', 'Wearables', 'Charging', 'Protection', 'Essentials']

  return <div className="site">
    <div className="announcement"><span><Icon name="truck" size={15}/> Free delivery on orders over Rs. 6,000</span><span className="announcement-extra"><Icon name="shield" size={15}/> Cash on Delivery nationwide</span><button onClick={() => go('track')}>Track your order <Icon name="arrow" size={14}/></button></div>
    <header className="header"><div className="container nav-inner">
      <button className="icon-btn mobile-menu-btn" onClick={() => setMobileMenu(!mobileMenu)} aria-label={mobileMenu ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenu}><Icon name={mobileMenu ? 'x' : 'menu'} size={23}/></button>
      <a className="brand" href="/" onClick={event => { event.preventDefault(); go('home') }}><span className="brand-mark">a<span>.</span></span><span className="brand-text">aura<span>wire</span><small>THE EVERYDAY TECH DOSE</small></span></a>
      <nav className={`nav ${mobileMenu ? 'nav-visible' : ''}`} aria-label="Main navigation">
        <button onClick={() => shop()} className={page === 'shop' && category === 'All' ? 'active' : ''}>Shop all</button>
        {navCategories.map(cat => <button key={cat} onClick={() => shop(cat)} className={page === 'shop' && category === cat ? 'active' : ''}>{cat}</button>)}
      </nav>
      <div className="nav-actions">
        <button className="icon-btn search-icon" onClick={openSearch} aria-label="Search"><Icon name="search"/></button>
        <button className="icon-btn account-icon" onClick={() => go('profile')} aria-label={session ? 'My account' : 'Sign in'}><Icon name="user"/>{session && <span className="auth-online"/>}</button>
        <button className="icon-btn" onClick={() => go('wishlist')} aria-label="Wishlist"><Icon name="heart"/>{wishlist.length > 0 && <i>{wishlist.length}</i>}</button>
        <button className="bag-button" onClick={() => setDrawer(true)}><Icon name="bag" size={19}/> Bag ({cartCount})</button>
      </div>
    </div></header>

    <main>
      {catalogError && <div className="container" role="alert"><p className="demo-alert">We're having trouble loading products right now. Please check your connection and try again. <button onClick={() => { setLoading(true); void reloadProducts() }}>Try again</button></p></div>}

      {page === 'home' && <>
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-kicker"><span className="tiny-dot"/> NEW SEASON ESSENTIALS</span>
            <h1>THE GOOD<br/>STUFF <em>IS</em><br/>HERE<span className="hero-period">.</span></h1>
            <p>Headphones, chargers, cases and everyday tech, chosen to work beautifully with your iPhone, Samsung or Pixel.</p>
            <div className="hero-buttons"><button className="btn btn-dark" onClick={() => shop()}>Shop the collection <Icon name="arrow" size={19}/></button><button className="text-link" onClick={() => shop('Audio')}>Explore audio <Icon name="arrowUp" size={16}/></button></div>
            <div className="hero-caption"><Icon name="truck" size={16}/> FREE DELIVERY OVER RS. 6,000 · CASH ON DELIVERY</div>
          </div>
          <div className="hero-image"><Photo src={heroImage} alt="Wireless headphones" eager/><div className="hero-floating"><span>EDITOR'S CHOICE</span><strong>Sound, with soul.</strong><button onClick={() => shop('Audio')} aria-label="Shop audio"><Icon name="arrowUp" size={19}/></button></div></div>
        </section>

        <section className="section container"><div className="section-head"><div><span className="eyebrow">SHOP BY CATEGORY</span><h2>A better kind of <em>essential.</em></h2></div><button className="text-link" onClick={() => shop()}>VIEW ALL <Icon name="arrowUp" size={17}/></button></div>
          <div className="category-grid">{categories.map((cat, index) => {
            const inCategory = products.filter(p => p.category === cat)
            const picture = inCategory[0]?.image ?? (index % 2 === 0 ? heroImage : editorialImage)
            return <button className={`category-card category-${index}`} key={cat} onClick={() => shop(cat)}><Photo src={picture} alt={`${cat} products`}/><div className="category-overlay"><span className="category-small">{inCategory.length ? `${inCategory.length} ${inCategory.length === 1 ? 'PRODUCT' : 'PRODUCTS'}` : 'COMING SOON'}</span><h3>{cat}</h3><span className="category-arrow"><Icon name="arrowUp" size={20}/></span></div></button>
          })}</div>
        </section>
        <section className="section featured"><div className="container"><div className="section-head"><div><span className="eyebrow">BESTSELLERS</span><h2>Made to be <em>loved.</em></h2><p>The pieces our customers keep coming back for.</p></div><button className="text-link" onClick={() => shop()}>SHOP ALL <Icon name="arrow" size={17}/></button></div>{cards(featured)}</div></section>
        <section className="editorial container"><div className="editorial-photo"><Photo src={editorialImage} alt="Lifestyle accessories"/><span className="editorial-photo-tag">YOUR WORLD, YOUR WAY</span></div><div className="editorial-copy"><span className="eyebrow">NOTHING ORDINARY</span><h2>TECH, WITH<br/><em>A LITTLE</em><br/>FEELING.</h2><p>Beautifully chosen accessories that fit into real lives. Practical things, but a lot more personal.</p><button className="btn btn-dark" onClick={() => shop()}>Find your next favourite <Icon name="arrow" size={18}/></button></div></section>
        <section className="section container"><div className="section-head"><div><span className="eyebrow">NEW IN</span><h2>Fresh <em>arrivals.</em></h2></div><button className="text-link" onClick={() => shop()}>SEE EVERYTHING <Icon name="arrow" size={17}/></button></div>{cards([...products].reverse().slice(0, 4))}</section>
        <section className="manifesto"><div className="container manifesto-inner"><div><Icon name="truck" size={28}/><strong>FREE DELIVERY</strong><span>On every order over Rs. 6,000</span></div><div><Icon name="shield" size={28}/><strong>CASH ON DELIVERY</strong><span>Pay when your order arrives</span></div><div><Icon name="package" size={28}/><strong>EASY RETURNS</strong><span>7 days to change your mind</span></div></div></section>
        <section className="newsletter"><div className="container"><div><span className="eyebrow">JOIN THE LIST</span><h2>GOOD EMAILS.<br/><em>GREAT FINDS.</em></h2><p>New arrivals, restocks and member-only offers. No spam, unsubscribe any time.</p></div>{newsletterForm('large')}</div></section>
      </>}

      {page === 'shop' && <section className="section container inner-page">
        {heading(category === 'All' ? 'THE COMPLETE COLLECTION' : 'SHOP BY CATEGORY', category === 'All' ? 'Shop all.' : `${category}.`, 'Everyday tech accessories, delivered to your door.')}
        <div className="shop-toolbar"><label className="search-field"><Icon name="search" size={19}/><input ref={searchInput} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products..." aria-label="Search products"/></label><select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="rating">Top rated</option><option value="new">Newest</option></select></div>
        <div className="filter-pills">{(['All', ...categories] as (Category | 'All')[]).map(c => <button key={c} className={category === c ? 'selected' : ''} onClick={() => filterCategory(c)}>{c === 'All' ? 'All products' : c}</button>)}</div>
        <div className="shop-results"><span><Icon name="filter" size={16}/> {shopProducts.length} {shopProducts.length === 1 ? 'product' : 'products'}</span><div>{devices.map(d => <button key={d} className={device === d ? 'selected' : ''} onClick={() => setDevice(d)}>{d === 'All' ? 'All devices' : d}</button>)}</div></div>
        {shopProducts.length || loading ? cards(shopProducts, 8) : empty('No products found.', 'Try a different search, category or device.')}
      </section>}

      {page === 'product' && !selected && <section className="section container inner-page">{loading ? cards([], 4) : <div className="empty-state"><div className="empty-icon"><Icon name="search" size={30}/></div><h2>Product not found.</h2><p>This product may have sold out or been removed.</p><button className="btn btn-dark" onClick={() => shop()}>Browse the shop <Icon name="arrow" size={17}/></button></div>}</section>}
      {page === 'product' && selected && <section className="section container inner-page">
        <div className="breadcrumbs"><button onClick={() => shop()}>Shop all</button><Icon name="chevron" size={13}/><button onClick={() => shop(selected.category)}>{selected.category}</button><Icon name="chevron" size={13}/>{selected.name}</div>
        <div className="product-detail"><div className={`detail-photo tone-${selected.tone}`}><Photo src={selected.image} alt={selected.name} eager/>{selected.badge && <span className="product-badge">{selected.badge}</span>}</div>
          <div className="detail-copy"><span className="eyebrow">{selected.category.toUpperCase()}</span><h1>{selected.name}<span>.</span></h1><p className="detail-subtitle">{selected.subtitle}</p><div className="detail-rating"><Icon name="star" size={16} filled/> {selected.rating.toFixed(1)} <span>out of 5</span></div><div className="detail-prices"><strong>{money(selected.price)}</strong>{selected.oldPrice != null && <del>{money(selected.oldPrice)}</del>}{selected.oldPrice != null && selected.oldPrice > selected.price && <span className="price-save">Save {money(selected.oldPrice - selected.price)}</span>}</div><p className="detail-desc">{selected.description}</p>
            {selected.colors.length > 1 && <><div className="detail-label">COLOUR <strong>{selectedFinish}</strong></div><div className="color-buttons">{selected.colors.map(c => <button key={c} className={selectedFinish === c ? 'selected' : ''} onClick={() => setSelectedColor(c)}>{c}</button>)}</div></>}
            <div className="purchase-actions"><div className="qty-stepper"><button aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}><Icon name="minus" size={16}/></button><span>{qty}</span><button aria-label="Increase quantity" onClick={() => setQty(Math.max(1, Math.min(selected.stock, qty + 1)))}><Icon name="plus" size={16}/></button></div><button className="btn btn-dark add-main" disabled={selected.stock <= 0} onClick={() => addToCart(selected, selectedFinish, qty)}><Icon name="bag" size={18}/> {selected.stock ? 'Add to bag' : 'Sold out'} <Icon name="arrow" size={17}/></button><button className={`detail-wish ${wishlist.includes(selected.id) ? 'is-liked' : ''}`} onClick={() => toggleWish(selected.id)} aria-label={wishlist.includes(selected.id) ? 'Remove from wishlist' : 'Add to wishlist'}><Icon name="heart" size={20} filled={wishlist.includes(selected.id)}/></button></div>
            <div className="detail-service"><span><Icon name="check" size={16}/> {selected.stock <= 0 ? 'Out of stock' : selected.stock < 25 ? `Only ${selected.stock} left` : 'In stock, ready to ship'}</span><span><Icon name="truck" size={18}/> Free delivery over Rs. 6,000</span><span><Icon name="shield" size={17}/> Cash on Delivery</span></div>
          </div>
        </div><div className="spec-layout"><div><span className="eyebrow">THE DETAILS</span><h2>Carefully<br/><em>considered.</em></h2><p>{selected.description}</p></div><div>{selected.features.length > 0 && <><h3>Features</h3>{selected.features.map(f => <p key={f}><Icon name="check" size={17}/> {f}</p>)}</>}<h3>Device compatibility</h3><p>{selected.compatibility}</p><h3>Delivery & returns</h3><p className="spec-text">Delivered in 2–5 working days. Free delivery on orders over Rs. 6,000. Returns accepted within 7 days of delivery. <button className="inline-link" onClick={() => go('help')}>Learn more</button></p></div></div>
        <div className="section-head related-head"><div><span className="eyebrow">YOU MAY ALSO LIKE</span><h2>Pairs well <em>with.</em></h2></div></div>{cards([...products.filter(p => p.id !== selected.id && p.category === selected.category), ...products.filter(p => p.id !== selected.id && p.category !== selected.category)].slice(0, 4))}
      </section>}

      {page === 'wishlist' && <section className="section container inner-page">{heading('YOUR WISHLIST', 'Saved for later.', 'Your favourites, all in one place.')}{products.some(p => wishlist.includes(p.id)) ? cards(products.filter(p => wishlist.includes(p.id))) : empty('Your wishlist is empty.', 'Tap the heart on any product to save it here.')}</section>}

      {page === 'checkout' && <section className="section container inner-page">
        {heading('SECURE CHECKOUT', 'Checkout.', session ? 'Confirm your delivery details to place your order.' : 'No account needed. Enter your delivery details to check out as a guest.')}
        {detailedCart.length ? <div className="checkout-layout"><form className="checkout-form" onSubmit={placeOrder}>
          <h3>01 / CONTACT</h3><div className="form-grid"><label>Full name<input required autoComplete="name" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Your name"/></label><label>Email<input type="email" required autoComplete="email" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} placeholder="you@example.com"/></label><label>Phone<input required type="tel" autoComplete="tel" pattern="[0-9 +\-]{10,15}" title="Enter a valid phone number, e.g. 0300 1234567" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} placeholder="03XX XXXXXXX"/></label></div>
          <h3>02 / DELIVERY ADDRESS</h3><div className="form-grid"><label className="full-field">Street address<input required autoComplete="street-address" value={profile.address} onChange={e => setProfile(p => ({ ...p, address: e.target.value }))} placeholder="House, street, area"/></label><label>City<input required autoComplete="address-level2" value={profile.city} onChange={e => setProfile(p => ({ ...p, city: e.target.value }))} placeholder="City"/></label></div>
          <h3>03 / PAYMENT</h3><div className="payment-options"><label className="selected"><input type="radio" checked readOnly/>Cash on Delivery<small>Pay in cash when your order arrives.</small></label></div>
          <p className="checkout-note"><Icon name="shield" size={20}/> {session ? 'You can follow this order in your account.' : "You'll get an order number to track your delivery."} Our team may call to confirm your order before dispatch.</p><button className="btn btn-dark checkout-submit" type="submit" disabled={checkoutBusy}>{checkoutBusy ? 'Placing your order...' : 'Place order'} — {money(total)} <Icon name="arrow" size={18}/></button>
        </form>{summary}</div> : empty('Your bag is empty.', 'Add a few favourites before checking out.')}
      </section>}

      {page === 'orders' && <section className="section container inner-page">
        {heading('MY ORDERS', session ? 'Your orders.' : 'Order confirmed.', session ? 'Follow every order from confirmation to delivery.' : 'Thank you for shopping with us. Save your order number — you can track it any time.')}
        {orders.length ? <div className="orders-list">{orders.map(orderCard)}</div> : empty('No orders yet.', session ? 'When you place an order, it will appear here.' : 'Placed an order as a guest? Use Track your order with your order number.')}
        {!session && <p className="orders-footnote"><button className="inline-link" onClick={() => go('track')}>Track an order</button> · <button className="inline-link" onClick={() => go('profile')}>Sign in</button> to see all your orders in one place.</p>}
      </section>}

      {page === 'track' && <section className="section container inner-page">
        {heading('ORDER TRACKING', 'Track your order.', 'Enter your order number and the phone number you used at checkout.')}
        <div className="track-layout"><form className="track-form" onSubmit={trackOrder}><label>Order number<input required value={trackNumber} onChange={e => setTrackNumber(e.target.value)} placeholder="e.g. AW-12"/></label><label>Phone number<input required type="tel" value={trackPhone} onChange={e => setTrackPhone(e.target.value)} placeholder="03XX XXXXXXX"/></label>{trackError && <p className="auth-error" role="alert">{trackError}</p>}<button className="btn btn-dark" type="submit" disabled={trackBusy}>{trackBusy ? 'Finding your order...' : 'Track order'} <Icon name="arrow" size={17}/></button></form>
          {trackResult ? <div className="orders-list">{orderCard(trackResult)}</div> : <div className="track-hint"><Icon name="package" size={28}/><p>Your order number starts with <strong>AW-</strong> and is shown on your order confirmation.</p></div>}</div>
      </section>}

      {page === 'help' && <section className="section container inner-page">
        {heading('CUSTOMER CARE', 'Help & FAQ.', 'Everything you need to know about ordering from AuraWire.')}
        <div className="help-grid">
          <article><Icon name="truck" size={24}/><h3>Delivery</h3><p>Orders are delivered in 2–5 working days across Pakistan. Delivery is free on orders over Rs. 6,000; otherwise a flat Rs. 250 applies.</p></article>
          <article><Icon name="shield" size={24}/><h3>Payment</h3><p>We accept Cash on Delivery. You pay the courier in cash when your order arrives — no card details needed.</p></article>
          <article><Icon name="package" size={24}/><h3>Returns</h3><p>Changed your mind? Unused items in their original packaging can be returned within 7 days of delivery.</p></article>
          <article><Icon name="search" size={24}/><h3>Order tracking</h3><p>Signed-in customers can see every order in their account. Guests can <button className="inline-link" onClick={() => go('track')}>track an order</button> with the order number and phone number.</p></article>
        </div>
        <div className="faq-list">
          <details><summary>How do I know which accessories fit my phone?</summary><p>Every product page lists device compatibility. You can also filter the shop by Apple, Samsung or Google.</p></details>
          <details><summary>Can I change or cancel my order?</summary><p>Orders can be changed or cancelled until they are marked as Shipped. Use Track your order to check the current status.</p></details>
          <details><summary>Do I need an account to order?</summary><p>No. You can check out as a guest. With an account, your bag, wishlist and order history are saved across devices.</p></details>
          <details><summary>When will my order be confirmed?</summary><p>Straight away — you'll see your order number on screen. Our team may call your phone number to confirm before dispatch.</p></details>
        </div>
      </section>}

      {page === 'notfound' && <section className="section container inner-page"><div className="empty-state"><div className="empty-icon"><Icon name="search" size={30}/></div><h2>Page not found.</h2><p>The page you're looking for doesn't exist or has moved.</p><button className="btn btn-dark" onClick={() => go('home')}>Back to home <Icon name="arrow" size={17}/></button></div></section>}

      {page === 'profile' && (session ? <section className="section container inner-page">
        {heading('MY ACCOUNT', `Hello${profile.name ? `, ${profile.name.split(' ')[0]}` : ''}.`, 'Manage your details, orders and wishlist.')}
        <div className="profile-layout"><aside className="profile-sidebar"><div className="profile-avatar"><Icon name="user" size={30}/></div><h3>{profile.name || 'Welcome back'}</h3><p>{session.email}</p>{isAdmin && <button onClick={() => go('admin')}><Icon name="shield" size={17}/> Admin dashboard <Icon name="chevron" size={16}/></button>}{adminCheckError && <p className="demo-alert" role="alert">{adminCheckError}</p>}<button onClick={() => go('orders')}><Icon name="package" size={17}/> My orders <Icon name="chevron" size={16}/></button><button onClick={() => go('wishlist')}><Icon name="heart" size={17}/> Wishlist <Icon name="chevron" size={16}/></button><button onClick={logout}><Icon name="x" size={17}/> Sign out <Icon name="chevron" size={16}/></button></aside>
          <form className="profile-form" onSubmit={event => { event.preventDefault(); notify('Your details have been saved') }}><span className="eyebrow">DELIVERY DETAILS</span><h2>Keep it current.</h2><p>We'll fill these in for you at checkout.</p><div className="form-grid"><label>Full name<input autoComplete="name" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))}/></label><label>Account email<input type="email" value={session.email} readOnly/></label><label>Phone<input type="tel" autoComplete="tel" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))}/></label><label>City<input autoComplete="address-level2" value={profile.city} onChange={e => setProfile(p => ({ ...p, city: e.target.value }))}/></label><label className="full-field">Address<input autoComplete="street-address" value={profile.address} onChange={e => setProfile(p => ({ ...p, address: e.target.value }))}/></label></div><button className="btn btn-dark" type="submit">Save details <Icon name="arrow" size={17}/></button></form>
        </div>
      </section> : <section className="section container inner-page">
        {heading('MY ACCOUNT', authMode === 'login' ? 'Sign in.' : 'Create an account.', 'Save your bag, wishlist and orders across all your devices.')}
        <div className="auth-layout"><div className="auth-story"><span className="eyebrow">MEMBER BENEFITS</span><h2>Good things<br/><em>start here.</em></h2><p>Faster checkout, order tracking in one place, and first access to new arrivals and offers.</p><div className="auth-story-foot"><Icon name="shield" size={22}/> Your details are kept private and secure</div></div>
          <div className="auth-panel"><span className="eyebrow">AURAWIRE ACCOUNT</span><h2>{authMode === 'login' ? 'Welcome back.' : 'Join AuraWire.'}</h2><p>{authMode === 'login' ? 'Sign in to your account.' : 'It only takes a few seconds.'}</p><div className="auth-tabs" role="group" aria-label="Sign in or create account"><button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setAuthError('') }}>Sign in</button><button type="button" className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); setAuthError('') }}>Create account</button></div>
            <form className="auth-form" onSubmit={submitAuth}><label>Email address<input required type="email" autoComplete="email" placeholder="you@example.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)}/></label><label>Password<input required type="password" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} minLength={authMode === 'register' ? 8 : undefined} placeholder="Enter password" value={authPassword} onChange={e => setAuthPassword(e.target.value)}/></label>{authMode === 'register' && <small className="auth-help">Use 8+ characters with an uppercase letter, a lowercase letter, a number and a symbol.</small>}{authError && <p className="auth-error" role="alert">{authError}</p>}<button className="btn btn-dark auth-submit" disabled={authBusy} type="submit">{authBusy ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'} <Icon name="arrow" size={17}/></button><p className="auth-footnote">Items you saved before signing in stay on this device.</p></form>
          </div>
        </div>
      </section>)}

      {page === 'admin' && !(session && isAdmin) && <section className="section container inner-page"><div className="empty-state"><div className="empty-icon"><Icon name="shield" size={30}/></div><h2>Admins only.</h2><p>Please sign in with an admin account to open the dashboard.</p><button className="btn btn-dark" onClick={() => go('profile')}>Sign in <Icon name="arrow" size={17}/></button></div></section>}
      {page === 'admin' && session && isAdmin && <section className="section container inner-page">
        {heading('ADMIN', 'Store dashboard.', 'Manage products, stock and customer orders.')}
        <div className="stats-grid"><div><small>PRODUCTS</small><strong>{products.length}</strong><span>{products.filter(p => p.stock <= 0).length} sold out</span></div><div><small>ORDERS</small><strong>{adminOrders.length}</strong><span>{adminOrders.filter(o => o.status !== 'Delivered').length} in progress</span></div><div><small>REVENUE</small><strong>{money(adminOrders.reduce((sum, order) => sum + order.total, 0))}</strong><span>All orders</span></div><div><small>LOW STOCK</small><strong>{products.filter(p => p.stock < 25).length}</strong><span>Under 25 units</span></div><div><small>SUBSCRIBERS</small><strong>{subscriberCount ?? '—'}</strong><span>Newsletter sign-ups</span></div></div>
        <section className="admin-panel"><div className="admin-panel-heading"><div><span className="eyebrow">CATALOGUE</span><h2>Products</h2></div><button className="btn btn-dark" onClick={() => openEditor()}><Icon name="plus" size={16}/> Add product</button></div>
          <div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>STOCK</th><th>MANAGE</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td><div className="table-product"><Photo src={p.image} alt={p.name}/><div><strong>{p.name}</strong><small>#{p.id}{p.badge ? ` · ${p.badge}` : ''}</small></div></div></td><td>{p.category}</td><td>{money(p.price)}{p.oldPrice != null && <small className="table-old-price">{money(p.oldPrice)}</small>}</td><td className={p.stock <= 0 ? 'stock-out' : p.stock < 25 ? 'stock-warn' : ''}>{p.stock}</td><td><button className="table-action" onClick={() => openEditor(p)}><Icon name="edit" size={15}/> Edit</button><label className="table-action admin-picture-action">{imageBusyId === p.id ? 'Uploading...' : 'Change photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={imageBusyId !== null} aria-label={`Change ${p.name} photo`} onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void changeProductPicture(p.id, file); event.currentTarget.value = '' }}/></label><button className={`table-action table-delete ${deleteArmedId === p.id ? 'is-armed' : ''}`} onClick={() => void deleteProduct(p.id)} onBlur={() => setDeleteArmedId(null)}><Icon name="trash" size={15}/> {deleteArmedId === p.id ? 'Confirm delete' : 'Delete'}</button></td></tr>)}</tbody></table></div>
        </section>
        <section className="admin-panel"><div className="admin-panel-heading"><div><span className="eyebrow">FULFILMENT</span><h2>Orders</h2></div></div>{adminOrders.length ? <div className="table-scroll"><table><thead><tr><th>ORDER</th><th>DATE</th><th>CUSTOMER</th><th>ITEMS</th><th>VALUE</th><th>STATUS</th></tr></thead><tbody>{adminOrders.map(order => <tr key={order.id}><td>{order.id}</td><td>{order.date}</td><td>{order.name}<small className="table-sub">{order.address}</small></td><td>{order.items.reduce((sum, line) => sum + line.qty, 0)}</td><td>{money(order.total)}</td><td><select aria-label={`Status for ${order.id}`} value={order.status} onChange={e => void updateOrderStatus(order.id, e.target.value as OrderStatus)}>{statuses.map(status => <option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div> : <div className="admin-empty">No orders yet. New orders will appear here.</div>}</section>
      </section>}
    </main>

    <footer className="footer"><div className="container footer-grid"><div className="footer-brand"><a className="brand" href="/" onClick={event => { event.preventDefault(); go('home') }}><span className="brand-mark">a<span>.</span></span><span className="brand-text">aura<span>wire</span><small>THE EVERYDAY EDIT</small></span></a><h2>Good design.<br/><em>Great everyday.</em></h2><p>Thoughtfully selected technology and accessories for the way you live.</p></div><div className="footer-links"><h4>SHOP</h4><button onClick={() => shop()}>Shop all</button>{categories.map(cat => <button key={cat} onClick={() => shop(cat)}>{cat}</button>)}</div><div className="footer-links"><h4>CUSTOMER CARE</h4><button onClick={() => go('track')}>Track your order</button><button onClick={() => go('help')}>Delivery & returns</button><button onClick={() => go('help')}>Help & FAQ</button><button onClick={() => go('profile')}>{session ? 'My account' : 'Sign in'}</button>{isAdmin && <button onClick={() => go('admin')}>Admin dashboard</button>}</div><div className="footer-news"><h4>STAY IN THE LOOP</h4><p>New arrivals, restocks and member-only offers, straight to your inbox.</p>{newsletterForm('small')}</div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} AuraWire. All rights reserved.</span><span>Cash on Delivery · Free delivery over Rs. 6,000</span><span>Made for the everyday.</span></div></footer>

    {editorOpen && <div className="drawer-layer"><button className="drawer-backdrop" onClick={closeEditor} aria-label="Close product editor"/><aside className="cart-drawer editor-drawer" role="dialog" aria-modal="true" aria-label={editingId === null ? 'Add product' : 'Edit product'}><div className="drawer-head"><div><span className="eyebrow">CATALOGUE</span><h2>{editingId === null ? 'Add product' : 'Edit product'}</h2></div><button className="drawer-close" onClick={closeEditor} aria-label="Close"><Icon name="x" size={22}/></button></div>
      <form className="editor-form" onSubmit={saveProduct}>
        <label>Product name<input required maxLength={150} value={form.name} onChange={e => setField('name', e.target.value)} placeholder="e.g. Pulse Buds"/></label>
        <label>Short tagline<input value={form.tagline} onChange={e => setField('tagline', e.target.value)} placeholder="e.g. True wireless earbuds"/></label>
        <div className="editor-row"><label>Category<select value={form.category} onChange={e => setField('category', e.target.value)}>{categories.map(cat => <option key={cat}>{cat}</option>)}</select></label><label>Badge<select value={form.badge} onChange={e => setField('badge', e.target.value)}>{badges.map(badge => <option key={badge} value={badge}>{badge || 'None'}</option>)}</select></label></div>
        <div className="editor-row"><label>Price (Rs.)<input required type="number" min="1" step="1" value={form.price} onChange={e => setField('price', e.target.value)}/></label><label>Was price (optional)<input type="number" min="1" step="1" value={form.oldPrice} onChange={e => setField('oldPrice', e.target.value)} placeholder="For sale items"/></label></div>
        <div className="editor-row"><label>Stock<input required type="number" min="0" step="1" value={form.stock} onChange={e => setField('stock', e.target.value)}/></label><label>Rating (0–5)<input required type="number" min="0" max="5" step="0.1" value={form.rating} onChange={e => setField('rating', e.target.value)}/></label></div>
        <label>Device compatibility<input value={form.compatibility} onChange={e => setField('compatibility', e.target.value)} placeholder="e.g. iPhone, Samsung Galaxy, Google Pixel"/></label>
        <label>Description<textarea rows={4} value={form.description} onChange={e => setField('description', e.target.value)} placeholder="What makes this product great?"/></label>
        <label className="admin-photo-picker"><Icon name="plus" size={16}/>{formImage ? formImage.name : editingId === null ? 'Choose product photo *' : 'Replace photo (optional)'}<input ref={formImageInput} type="file" accept="image/jpeg,image/png,image/webp" disabled={formBusy} aria-label="Product photo" onChange={event => chooseFormImage(event.currentTarget.files?.[0] ?? null)}/></label>
        {formPreview && <div className="admin-upload-preview"><img src={formPreview} alt="Selected product photo preview"/><span>New photo selected</span><button type="button" onClick={() => chooseFormImage(null)}>Remove</button></div>}
        <div className="editor-actions"><button className="btn btn-dark" type="submit" disabled={formBusy}>{formBusy ? 'Saving...' : editingId === null ? 'Add product' : 'Save changes'}</button><button type="button" className="drawer-continue" onClick={closeEditor}>Cancel</button></div>
      </form></aside></div>}

    {drawer && <div className="drawer-layer"><button className="drawer-backdrop" onClick={() => setDrawer(false)} aria-label="Close shopping bag"/><aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping bag"><div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Shopping bag <span>({cartCount})</span></h2></div><button className="drawer-close" onClick={() => setDrawer(false)} aria-label="Close bag"><Icon name="x" size={22}/></button></div>{detailedCart.length ? <><div className="drawer-items">{detailedCart.map(({ line, product }) => <div className="drawer-item" key={`${line.id}-${line.color}`}><Photo src={product.image} alt={product.name}/><div><strong>{product.name}</strong><small>{line.color}</small><span>{money(product.price)}</span><div className="drawer-qty"><button aria-label="Decrease" onClick={() => changeQty(line.id, line.color, -1)}><Icon name="minus" size={14}/></button>{line.qty}<button aria-label="Increase" onClick={() => changeQty(line.id, line.color, 1)}><Icon name="plus" size={14}/></button></div></div><button className="remove-item" aria-label="Remove item" onClick={() => void setCartQuantity(line.id, line.color, 0)}><Icon name="trash" size={17}/></button></div>)}</div><div className="drawer-bottom"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><p>{shipping ? `Delivery: ${money(shipping)}` : 'Complimentary delivery unlocked'}</p><button className="btn btn-dark" onClick={() => go('checkout')}>Continue to checkout <Icon name="arrow" size={18}/></button><button className="drawer-continue" onClick={() => setDrawer(false)}>Continue shopping</button></div></> : <div className="drawer-empty"><Icon name="bag" size={32}/><h3>Your bag is waiting.</h3><p>A few good choices are all it takes.</p><button className="btn btn-dark" onClick={() => shop()}>Explore products <Icon name="arrow" size={17}/></button></div>}</aside></div>}
    {notice && <div className="toast" role="status"><Icon name="check" size={17}/>{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="x" size={17}/></button></div>}
  </div>
}
