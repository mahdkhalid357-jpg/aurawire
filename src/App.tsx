import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type Category = 'Audio' | 'Charging' | 'Protection' | 'Power' | 'Essentials'
type Page = 'home' | 'shop' | 'product' | 'wishlist' | 'checkout' | 'orders' | 'profile' | 'admin'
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
const categories: Category[] = ['Audio', 'Charging', 'Protection', 'Power', 'Essentials']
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
    features: visual?.features ?? ['See product details', 'Check compatibility before ordering'],
    compatibility: raw.compatibility || 'Please confirm compatibility before ordering.',
    devices: matched.length ? matched : ['All'],
    description: raw.description || raw.tagline || 'Thoughtfully selected for your everyday.',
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
  const [page, setPage] = useState<Page>('home')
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
  const [category, setCategory] = useState<Category | 'All'>('All')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('featured')
  const [selectedId, setSelectedId] = useState(1)
  const [selectedColor, setSelectedColor] = useState('Standard')
  const [qty, setQty] = useState(1)
  const [drawer, setDrawer] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [notice, setNotice] = useState('')
  const [payment, setPayment] = useState('Cash on Delivery')
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [adminEdit, setAdminEdit] = useState<number | null>(null)
  const [adminPrice, setAdminPrice] = useState('')
  const [adminStock, setAdminStock] = useState('')
  const [newName, setNewName] = useState('')
  const [newCategory, setNewCategory] = useState<Category>('Audio')
  const [newPrice, setNewPrice] = useState('')
  const [newStock, setNewStock] = useState('')
  const newImageInput = useRef<HTMLInputElement>(null)
  const [newImageFile, setNewImageFile] = useState<File | null>(null)
  const [newImagePreview, setNewImagePreview] = useState('')
  const [newProductBusy, setNewProductBusy] = useState(false)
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
    if (newImagePreview) URL.revokeObjectURL(newImagePreview)
  }, [newImagePreview])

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
    const timer = window.setTimeout(() => { localStorage.removeItem(SESSION_KEY); setSession(null); setIsAdmin(false); setAdminOrders([]); setOrders([]); setCart(load('aurawire-guest-cart', [])); setWishlist(load('aurawire-guest-wishlist', [])); setProfile(blankProfile); setAdminCheckError(''); setPage('profile'); setNotice('Session expired. Please sign in again.') }, delay)
    return () => clearTimeout(timer)
  }, [session])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setDrawer(false); setMobileMenu(false) } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const selected = products.find(p => p.id === selectedId) ?? products[0]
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

  function go(next: Page) {
    if (next === 'admin' && (!session || !isAdmin)) {
      notify('Admin login required to open the dashboard')
      setPage('profile')
      return
    }
    setPage(next)
    setMobileMenu(false)
    setDrawer(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function shop(cat: Category | 'All' = 'All') { setCategory(cat); setSearch(''); go('shop') }
  function openSearch() { shop(); window.setTimeout(() => searchInput.current?.focus(), 350) }
  function openProduct(id: number) {
    const product = products.find(p => p.id === id)
    if (!product) return
    setSelectedId(id)
    setSelectedColor(product.colors[0] ?? 'Standard')
    setQty(1)
    go('product')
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
      notify('Saved locally. Sign in to save a wishlist in the database.')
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
    if (allowed <= 0) { notify('Maximum available stock is already in your bag'); return }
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
    if (payment !== 'Cash on Delivery') {
      notify('Only Cash on Delivery is available')
      return
    }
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
      notify(`Order AW-${created.id} saved in the database. Keep your order number. Cash on Delivery.`)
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
      notify('Order status updated in the database')
    } catch (error) { notify(error instanceof Error ? error.message : 'Unable to update status') }
  }

  async function readError(response: Response): Promise<string> {
    try {
      const body: { title?: string; detail?: string; errors?: Record<string, string[]> } = await response.json()
      return Object.values(body.errors ?? {}).flat()[0] ?? body.detail ?? body.title ?? `HTTP ${response.status}`
    } catch { return `HTTP ${response.status}` }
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
      setAuthError(error instanceof Error ? error.message : 'Authentication failed')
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
    setAuthPassword('')
    setAuthError('')
    setAuthMode('login')
    setProfile(blankProfile)
    notify('Signed out successfully')
  }
  async function updateInventory(id: number) {
    if (!session || !isAdmin) { notify('Admin login required'); return }
    const nextPrice = Number(adminPrice)
    const nextStock = Number(adminStock)
    if (nextPrice <= 0 || !Number.isFinite(nextPrice) || !Number.isInteger(nextStock) || nextStock < 0) {
      notify('Enter valid price and stock'); return
    }
    try {
      const response = await fetch(`${PRODUCTS_API}/${id}/inventory`, {
        method: 'PUT', headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ price: nextPrice, stock: nextStock }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      await reloadProducts()
      setAdminEdit(null)
      notify('Inventory updated in the database')
    } catch (error) { console.error(error); notify('Inventory update failed. Check the backend controller.') }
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

  function chooseNewProductPicture(file: File | null) {
    if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024 || file.size === 0)) {
      notify('Choose a JPG, PNG or WebP image (maximum 5 MB).')
      return
    }
    if (!file && newImageInput.current) newImageInput.current.value = ''
    setNewImageFile(file)
    setNewImagePreview(file ? URL.createObjectURL(file) : '')
  }

  async function changeProductPicture(id: number, file: File) {
    if (imageBusyId !== null) return
    setImageBusyId(id)
    try {
      await uploadProductImage(file, id)
      await reloadProducts()
      notify('Product picture updated in the database')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to update product picture')
    } finally {
      setImageBusyId(null)
    }
  }

  async function addNewProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || !isAdmin) { notify('Admin login required'); return }
    if (newProductBusy) return
    const nextPrice = Number(newPrice)
    const nextStock = Number(newStock)
    if (!newName.trim() || !Number.isFinite(nextPrice) || nextPrice <= 0 || !Number.isInteger(nextStock) || nextStock < 0) {
      notify('Please enter valid product information'); return
    }
    if (!newImageFile) { notify('Please select a product picture before saving.'); return }
    const sqlCategory = newCategory === 'Protection' ? 'Cases' : newCategory === 'Essentials' ? 'Accessories' : newCategory
    setNewProductBusy(true)
    try {
      const imageUrl = await uploadProductImage(newImageFile)
      const payload = {
        name: newName.trim(), category: sqlCategory,
        tagline: `New ${newCategory.toLowerCase()} accessory`, price: nextPrice, oldPrice: null,
        imageUrl, badge: 'NEW', stock: nextStock, rating: 5,
        description: 'New product added to the AuraWire collection.', compatibility: 'Check your device before ordering.',
      }
      const response = await fetch(PRODUCTS_API, {
        method: 'POST', headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        }, body: JSON.stringify(payload),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      await reloadProducts()
      setNewName(''); setNewPrice(''); setNewStock('')
      setNewImageFile(null); setNewImagePreview('')
      if (newImageInput.current) newImageInput.current.value = ''
      notify('Product and picture saved to the database')
    } catch (error) {
      console.error(error)
      notify(error instanceof Error ? error.message : 'Failed to add product')
    } finally {
      setNewProductBusy(false)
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
  const summary = <div className="summary"><span className="eyebrow">THE DETAILS</span><h3>Order summary</h3><div><span>Subtotal ({cartCount} items)</span><strong>{money(subtotal)}</strong></div><div><span>Delivery</span><strong>{shipping ? money(shipping) : 'Complimentary'}</strong></div><div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div><p>Free delivery on orders above Rs. 6,000.</p><div className="safe-note"><Icon name="shield" size={17}/> Cash on Delivery · no payment charged online</div></div>

  return <div className="site">
    <header className="header"><div className="container nav-inner">
      <button className="icon-btn mobile-menu-btn" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Open navigation"><Icon name={mobileMenu ? 'x' : 'menu'} size={23}/></button>
      <button className="brand" onClick={() => go('home')}><span className="brand-mark">a<span>.</span></span><span className="brand-text">aura<span>wire</span><small>THE EVERYDAY TECH DOSE</small></span></button>
      <nav className={`nav ${mobileMenu ? 'nav-visible' : ''}`} aria-label="Main navigation">
        <button onClick={() => go('home')} className={page === 'home' ? 'active' : ''}>Home</button>
        <button onClick={() => shop()} className={page === 'shop' ? 'active' : ''}>Shop all</button>
        <button onClick={() => shop('Audio')}>Audio</button>
        <button onClick={() => shop('Charging')}>Charging</button>
        <button onClick={() => shop('Protection')}>Protection</button>
        <button onClick={() => shop('Essentials')}>Essentials</button>
      </nav>
      <div className="nav-actions">
        <button className="icon-btn search-icon" onClick={openSearch} aria-label="Search"><Icon name="search"/></button>
        <button className="icon-btn account-icon" onClick={() => go('profile')} aria-label="Account"><Icon name="user"/>{session && <span className="auth-online"/>}</button>
        <button className="icon-btn" onClick={() => go('wishlist')} aria-label="Wishlist"><Icon name="heart"/>{wishlist.length > 0 && <i>{wishlist.length}</i>}</button>
        <button className="bag-button" onClick={() => setDrawer(true)}><Icon name="bag" size={19}/> Bag ({cartCount})</button>
      </div>
    </div></header>

    <main>
      {catalogError && <div className="container" role="alert"><p className="demo-alert">{catalogError} <button onClick={() => { setLoading(true); void reloadProducts() }}>Retry</button></p></div>}

      {page === 'home' && <>
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-kicker"><span className="tiny-dot"/> THE EVERYDAY EDIT — 2026</span>
            <h1>THE GOOD<br/>STUFF <em>IS</em><br/>HERE<span className="hero-period">.</span></h1>
            <p>Thoughtful tech, fresh energy. The accessories you reach for every day, designed to make every moment better.</p>
            <div className="hero-buttons"><button className="btn btn-dark" onClick={() => shop()}>Explore the collection <Icon name="arrow" size={19}/></button><button className="text-link" onClick={() => openProduct(products[0]?.id ?? 1)}>Discover our edit <Icon name="arrowUp" size={16}/></button></div>
            <div className="hero-caption"><Icon name="spark" size={16}/> GOOD DESIGN, GOOD EVERYDAY.</div>
          </div>
          <div className="hero-image"><Photo src={heroImage} alt="Wireless headphones" eager/><div className="hero-floating"><span>01 / EDITOR'S CHOICE</span><strong>Sound, with soul.</strong><button onClick={() => shop('Audio')}><Icon name="arrowUp" size={19}/></button></div><span className="hero-corner">AURAWIRE / 2026</span></div>
        </section>
        
        <section className="section container"><div className="section-head"><div><span className="eyebrow">FIND YOUR TYPE</span><h2>A better kind of <em>essential.</em></h2></div><button className="text-link" onClick={() => shop()}>VIEW ALL <Icon name="arrowUp" size={17}/></button></div>
          <div className="category-grid">{categories.map((cat, index) => {
            const item = products.find(p => p.category === cat)
            const picture = item?.image ?? (index % 2 === 0 ? heroImage : editorialImage)
            return <button className={`category-card category-${index}`} key={cat} onClick={() => shop(cat)}><Photo src={picture} alt={`${cat} products`}/><div className="category-overlay"><span className="category-small">0{index + 1} / THE EDIT</span><h3>{cat}</h3><span className="category-arrow"><Icon name="arrowUp" size={20}/></span></div></button>
          })}</div>
        </section>
        <section className="section featured"><div className="container"><div className="section-head"><div><span className="eyebrow">THE CURRENT OBSESSIONS</span><h2>Made to be <em>loved.</em></h2><p>Everyday upgrades worth making room for.</p></div><button className="text-link" onClick={() => shop()}>SHOP THE EDIT <Icon name="arrow" size={17}/></button></div>{cards(featured)}</div></section>
        <section className="editorial container"><div className="editorial-photo"><Photo src={editorialImage} alt="Lifestyle accessories"/><span className="editorial-photo-tag">YOUR WORLD, YOUR WAY</span></div><div className="editorial-copy"><span className="eyebrow">NOTHING ORDINARY</span><h2>TECH, WITH<br/><em>A LITTLE</em><br/>FEELING.</h2><p>Beautifully chosen accessories that fit into real lives. Practical things, but a lot more personal.</p><button className="btn btn-dark" onClick={() => shop()}>Find your next favourite <Icon name="arrow" size={18}/></button><span className="editorial-index">002 — THE EVERYDAY COLLECTION</span></div></section>
        <section className="section container"><div className="section-head"><div><span className="eyebrow">MORE TO EXPLORE</span><h2>Keep your <em>options open.</em></h2></div><button className="text-link" onClick={() => shop()}>SEE EVERYTHING <Icon name="arrow" size={17}/></button></div>{cards(products.slice(4, 8))}</section>
        <section className="manifesto"><div className="container manifesto-inner"><div><Icon name="truck" size={28}/><strong>DELIVERED WITH CARE.</strong><span>Free delivery above Rs. 6,000</span></div><div><Icon name="shield" size={28}/><strong>SHOP WITH CONFIDENCE.</strong><span>Clear product information</span></div><div><Icon name="spark" size={28}/><strong>EVERYDAY, ELEVATED.</strong><span>Thoughtful accessories</span></div></div></section>
        <section className="newsletter"><div className="container"><div><span className="eyebrow">A LITTLE SOMETHING EXTRA</span><h2>GOOD EMAILS.<br/><em>GREAT FINDS.</em></h2><p>Be the first to hear about new pieces. Newsletter is a demo.</p></div><form onSubmit={e => { e.preventDefault(); notify('Newsletter is a frontend demo') }}><input type="email" aria-label="Newsletter email" placeholder="Your email address" required/><button type="submit">SIGN ME UP <Icon name="arrow" size={18}/></button></form></div></section>
      </>}

      {page === 'shop' && <section className="section container inner-page">
        {heading('THE COMPLETE EDIT', 'Find your next favourite.', 'Beautifully considered accessories for every side of your day.')}
        <div className="shop-toolbar"><label className="search-field"><Icon name="search" size={19}/><input ref={searchInput} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products or categories..."/></label><select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="rating">Top rated</option><option value="new">Newest</option></select></div>
        <div className="filter-pills">{(['All', ...categories] as (Category | 'All')[]).map(c => <button key={c} className={category === c ? 'selected' : ''} onClick={() => setCategory(c)}>{c === 'All' ? 'All products' : c}</button>)}</div>
        <div className="shop-results"><span><Icon name="filter" size={16}/> {shopProducts.length} products</span><div>{devices.map(d => <button key={d} className={device === d ? 'selected' : ''} onClick={() => setDevice(d)}>{d === 'All' ? 'All devices' : d}</button>)}</div></div>
        {shopProducts.length || loading ? cards(shopProducts, 8) : empty('Nothing like that yet.', 'Try a different search or category.')}
      </section>}

      {page === 'product' && selected && <section className="section container inner-page">
        <div className="breadcrumbs"><button onClick={() => shop()}>Shop all</button><Icon name="chevron" size={13}/><button onClick={() => shop(selected.category)}>{selected.category}</button><Icon name="chevron" size={13}/>{selected.name}</div>
        <div className="product-detail"><div className={`detail-photo tone-${selected.tone}`}><Photo src={selected.image} alt={selected.name} eager/>{selected.badge && <span className="product-badge">{selected.badge}</span>}</div>
          <div className="detail-copy"><span className="eyebrow">AURAWIRE / {selected.category.toUpperCase()}</span><h1>{selected.name}<span>.</span></h1><p className="detail-subtitle">{selected.subtitle}</p><div className="detail-rating"><Icon name="star" size={16} filled/> {selected.rating.toFixed(1)} <span>Sample rating</span></div><div className="detail-prices"><strong>{money(selected.price)}</strong>{selected.oldPrice != null && <del>{money(selected.oldPrice)}</del>}</div><p className="detail-desc">{selected.description}</p>
            <div className="detail-label">CHOOSE FINISH <strong>{selectedColor}</strong></div><div className="color-buttons">{selected.colors.map(c => <button key={c} className={selectedColor === c ? 'selected' : ''} onClick={() => setSelectedColor(c)}>{c}</button>)}</div>
            <div className="purchase-actions"><div className="qty-stepper"><button aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}><Icon name="minus" size={16}/></button><span>{qty}</span><button aria-label="Increase quantity" onClick={() => setQty(Math.min(selected.stock, qty + 1))}><Icon name="plus" size={16}/></button></div><button className="btn btn-dark add-main" disabled={selected.stock <= 0} onClick={() => addToCart(selected, selectedColor, qty)}><Icon name="bag" size={18}/> {selected.stock ? 'Add to bag' : 'Sold out'} <Icon name="arrow" size={17}/></button><button className={`detail-wish ${wishlist.includes(selected.id) ? 'is-liked' : ''}`} onClick={() => toggleWish(selected.id)} aria-label="Toggle wishlist"><Icon name="heart" size={20} filled={wishlist.includes(selected.id)}/></button></div>
            <div className="detail-service"><span><Icon name="check" size={16}/> {selected.stock} in stock</span><span><Icon name="truck" size={18}/> Free shipping over Rs. 6,000</span></div>
          </div>
        </div><div className="spec-layout"><div><span className="eyebrow">THE DETAILS</span><h2>Carefully<br/><em>considered.</em></h2><p>{selected.description}</p></div><div><h3>Features</h3>{selected.features.map(f => <p key={f}><Icon name="check" size={17}/> {f}</p>)}<h3>Device compatibility</h3><p>{selected.compatibility}</p></div></div>
        <div className="section-head related-head"><div><span className="eyebrow">WHILE YOU'RE HERE</span><h2>You might also <em>like.</em></h2></div></div>{cards(products.filter(p => p.id !== selected.id).slice(0, 4))}
      </section>}

      {page === 'wishlist' && <section className="section container inner-page">{heading('YOUR PERSONAL EDIT', 'Saved for later.', 'Your favourites, all in one place.')}{products.some(p => wishlist.includes(p.id)) ? cards(products.filter(p => wishlist.includes(p.id))) : empty('Nothing saved just yet.', 'Tap the heart on products you love and find them here.')}</section>}

      {page === 'checkout' && <section className="section container inner-page">
        {heading('ALMOST YOURS', 'Checkout.', session ? 'Confirm your delivery details for your account order.' : 'No account needed. Complete your delivery details and continue as a guest.')}
        {detailedCart.length ? <div className="checkout-layout"><form className="checkout-form" onSubmit={placeOrder}>
          <h3>01 / YOUR CONTACT</h3><div className="form-grid"><label>Full name<input required value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Your name"/></label><label>Email<input type="email" required value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} placeholder="you@example.com"/></label><label>Phone<input required value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} placeholder="03XX XXXXXXX"/></label></div>
          <h3>02 / DELIVERY ADDRESS</h3><div className="form-grid"><label className="full-field">Street address<input required value={profile.address} onChange={e => setProfile(p => ({ ...p, address: e.target.value }))} placeholder="House, street, area"/></label><label>City<input required value={profile.city} onChange={e => setProfile(p => ({ ...p, city: e.target.value }))} placeholder="City"/></label></div>
          <h3>03 / PAYMENT METHOD</h3><div className="payment-options">{['Cash on Delivery', 'Online Payment (Demo)'].map(method => <label key={method} className={payment === method ? 'selected' : ''}><input type="radio" disabled={method !== 'Cash on Delivery'} checked={payment === method} onChange={() => setPayment(method)}/>{method}</label>)}</div>
          <p className="demo-alert"><Icon name="shield" size={20}/> {session ? 'Your account order will be saved in the database.' : 'Guest checkout: No account required. Save your order number after placing the order.'} Cash on Delivery only; no online payment is processed.</p><button className="btn btn-dark checkout-submit" type="submit" disabled={checkoutBusy}>{checkoutBusy ? 'Placing order...' : 'Place Cash on Delivery order'} — {money(total)} <Icon name="arrow" size={18}/></button>
        </form>{summary}</div> : empty('Your bag is empty.', 'Discover a few favourites before checking out.')}
      </section>}

      {page === 'orders' && <section className="section container inner-page">
        {heading('YOUR ORDER HISTORY', session ? 'On its way.' : 'Order received.', session ? 'Orders saved securely in your account.' : 'Guest order confirmed. Save your order number; guest history will disappear when you refresh.')}
        {orders.length ? <div className="orders-list">{orders.map(order => <article className="order-card" key={order.id}><div className="order-top"><div><span className="eyebrow">ORDER {order.id}</span><h3>{order.date}</h3><p>{order.name} · {order.payment}</p></div><span className="status-chip">{order.status}</span></div><div className="progress-track">{statuses.map((status, index) => <div key={status} className={statuses.indexOf(order.status) >= index ? 'complete' : ''}><span><Icon name="check" size={13}/></span><small>{status}</small></div>)}</div><div className="order-items">{order.items.map((line, index) => <span key={`${order.id}-${index}`}>{products.find(p => p.id === line.id)?.name ?? 'Accessory'} × {line.qty}</span>)}</div><div className="order-bottom"><span>{order.address}</span><strong>{money(order.total)}</strong></div></article>)}</div> : empty('No orders yet.', session ? 'Place a Cash on Delivery order to see it here.' : 'You can check out as a guest without creating an account.')}
      </section>}

      {page === 'profile' && (session ? <section className="section container inner-page">
        {heading('YOUR SPACE', 'Your account.', 'Your login is verified using ASP.NET Core Identity.')}
        <div className="profile-layout"><aside className="profile-sidebar"><div className="profile-avatar"><Icon name="user" size={30}/></div><h3>{profile.name || 'Hello there.'}</h3><p>{session.email}</p>{isAdmin && <button onClick={() => go('admin')}><Icon name="shield" size={17}/> Admin dashboard <Icon name="chevron" size={16}/></button>}{adminCheckError && <p className="demo-alert" role="alert">{adminCheckError}</p>}<button onClick={() => go('orders')}><Icon name="package" size={17}/> Orders <Icon name="chevron" size={16}/></button><button onClick={() => go('wishlist')}><Icon name="heart" size={17}/> Wishlist <Icon name="chevron" size={16}/></button><button onClick={logout}><Icon name="x" size={17}/> Sign out <Icon name="chevron" size={16}/></button></aside>
          <form className="profile-form" onSubmit={event => { event.preventDefault(); notify('Profile saved in this browser') }}><span className="eyebrow">PERSONAL DETAILS</span><h2>Keep it current.</h2><p>Signed in as {session.email}. Your delivery profile is saved only in this browser. Cart, wishlist and orders use the database.</p><div className="form-grid"><label>Full name<input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))}/></label><label>Account email<input type="email" value={session.email} readOnly/></label><label>Phone<input value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))}/></label><label>City<input value={profile.city} onChange={e => setProfile(p => ({ ...p, city: e.target.value }))}/></label><label className="full-field">Address<input value={profile.address} onChange={e => setProfile(p => ({ ...p, address: e.target.value }))}/></label></div><button className="btn btn-dark" type="submit">Save profile <Icon name="arrow" size={17}/></button></form>
        </div>
      </section> : <section className="section container inner-page">
        {heading('YOUR AURAWIRE ACCOUNT', 'Your space.', 'Sign in or create an account to continue.')}
        <div className="auth-layout"><div className="auth-story"><span className="eyebrow">A LITTLE MORE PERSONAL</span><h2>Good things<br/><em>start here.</em></h2><p>Your products, your picks, your everyday edit. Sign in to see your account.</p><div className="auth-story-foot"><Icon name="shield" size={22}/> Secured with ASP.NET Core Identity</div></div>
          <div className="auth-panel"><span className="eyebrow">AURAWIRE ACCOUNT</span><h2>{authMode === 'login' ? 'Welcome back.' : 'Join AuraWire.'}</h2><p>{authMode === 'login' ? 'Sign in to access your account.' : 'Create an account in a few seconds.'}</p><div className="auth-tabs" role="group" aria-label="Login or register"><button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setAuthError('') }}>Sign in</button><button type="button" className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); setAuthError('') }}>Create account</button></div>
            <form className="auth-form" onSubmit={submitAuth}><label>Email address<input required type="email" autoComplete="email" placeholder="you@example.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)}/></label><label>Password<input required type="password" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} minLength={authMode === 'register' ? 8 : undefined} placeholder="Enter password" value={authPassword} onChange={e => setAuthPassword(e.target.value)}/></label>{authMode === 'register' && <small className="auth-help">Use 8+ characters, uppercase, lowercase, a number and a special character.</small>}{authError && <p className="auth-error" role="alert">{authError}</p>}<button className="btn btn-dark auth-submit" disabled={authBusy} type="submit">{authBusy ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'} <Icon name="arrow" size={17}/></button><p className="auth-footnote">Signed-in cart, wishlist and orders use the database. Guest selections stay in this browser and do not automatically transfer when you log in.</p></form>
          </div>
        </div>
      </section>)}

      {page === 'admin' && session && isAdmin && <section className="section container inner-page">
        {heading('THE CONTROL ROOM', 'Admin overview.', 'Products and customer orders are saved in the database.')}
        <div className="admin-warning"><Icon name="shield" size={20}/> Admin access is server verified. Testing only; configure production payments and security before public deployment.</div>
        <div className="stats-grid"><div><small>PRODUCTS</small><strong>{products.length}</strong><span>In the database</span></div><div><small>ORDERS</small><strong>{adminOrders.length}</strong><span>In the database</span></div><div><small>ORDER VALUE</small><strong>{money(adminOrders.reduce((sum, order) => sum + order.total, 0))}</strong><span>Database order totals</span></div><div><small>LOW STOCK</small><strong>{products.filter(p => p.stock < 25).length}</strong><span>Under 25 units</span></div></div>
        <section className="admin-panel"><div className="admin-panel-heading"><div><span className="eyebrow">CATALOG MANAGEMENT</span><h2>Products</h2></div></div><form className="admin-add" onSubmit={addNewProduct}><input required placeholder="Product name" aria-label="Product name" value={newName} onChange={e => setNewName(e.target.value)}/><select value={newCategory} aria-label="Product category" onChange={e => setNewCategory(e.target.value as Category)}>{categories.map(cat => <option key={cat}>{cat}</option>)}</select><input required type="number" min="1" placeholder="Price" aria-label="Price" value={newPrice} onChange={e => setNewPrice(e.target.value)}/><input required type="number" min="0" placeholder="Stock" aria-label="Stock" value={newStock} onChange={e => setNewStock(e.target.value)}/><label className="admin-photo-picker"><Icon name="plus" size={16}/>{newImageFile ? newImageFile.name : 'Choose product picture *'}<input ref={newImageInput} type="file" accept="image/jpeg,image/png,image/webp" disabled={newProductBusy} aria-label="Upload new product picture" onChange={event => chooseNewProductPicture(event.currentTarget.files?.[0] ?? null)}/></label><button className="btn btn-dark" disabled={newProductBusy || !newImageFile} type="submit"><Icon name="plus" size={16}/>{newProductBusy ? 'Saving...' : 'Add product'}</button>{newImagePreview && <div className="admin-upload-preview"><img src={newImagePreview} alt="New product picture preview"/><span>Selected picture ready to upload</span><button type="button" onClick={() => chooseNewProductPicture(null)}>Remove</button></div>}</form>
          <div className="table-scroll"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>STOCK</th><th>MANAGE</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td><div className="table-product"><Photo src={p.image} alt={p.name}/><div><strong>{p.name}</strong><small>#{p.id}</small></div></div></td><td>{p.category}</td><td>{adminEdit === p.id ? <input className="table-input" type="number" value={adminPrice} onChange={e => setAdminPrice(e.target.value)}/> : money(p.price)}</td><td>{adminEdit === p.id ? <input className="table-input" type="number" value={adminStock} onChange={e => setAdminStock(e.target.value)}/> : p.stock}</td><td>{adminEdit === p.id ? <><button className="table-action" onClick={() => void updateInventory(p.id)}>Save</button><button className="table-action" onClick={() => setAdminEdit(null)}>Cancel</button></> : <button className="table-action" onClick={() => { setAdminEdit(p.id); setAdminPrice(String(p.price)); setAdminStock(String(p.stock)) }}><Icon name="edit" size={15}/> Edit</button>}<label className="table-action admin-picture-action">{imageBusyId === p.id ? 'Uploading...' : 'Change photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={imageBusyId !== null} aria-label={`Change ${p.name} picture`} onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void changeProductPicture(p.id, file); event.currentTarget.value = '' }}/></label><button className={`table-action table-delete ${deleteArmedId === p.id ? 'is-armed' : ''}`} onClick={() => void deleteProduct(p.id)} onBlur={() => setDeleteArmedId(null)}><Icon name="trash" size={15}/> {deleteArmedId === p.id ? 'Confirm delete' : 'Delete'}</button></td></tr>)}</tbody></table></div>
        </section>
        <section className="admin-panel"><div className="admin-panel-heading"><div><span className="eyebrow">ORDER MANAGEMENT</span><h2>Orders</h2></div></div>{adminOrders.length ? <div className="table-scroll"><table><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>VALUE</th><th>STATUS</th></tr></thead><tbody>{adminOrders.map(order => <tr key={order.id}><td>{order.id}</td><td>{order.name}</td><td>{money(order.total)}</td><td><select value={order.status} onChange={e => void updateOrderStatus(order.id, e.target.value as OrderStatus)}>{statuses.map(status => <option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div> : <div className="admin-empty">No database orders yet.</div>}</section>
      </section>}
    </main>

    <footer className="footer"><div className="container footer-grid"><div className="footer-brand"><button className="brand" onClick={() => go('home')}><span className="brand-mark">a<span>.</span></span><span className="brand-text">aura<span>wire</span><small>THE EVERYDAY EDIT</small></span></button><h2>Good design.<br/><em>Great everyday.</em></h2><p>Thoughtfully selected technology and accessories for the way you live.</p></div><div className="footer-links"><h4>EXPLORE</h4><button onClick={() => shop()}>Shop all</button>{categories.map(cat => <button key={cat} onClick={() => shop(cat)}>{cat}</button>)}</div><div className="footer-links"><h4>YOUR AURAWIRE</h4><button onClick={() => go('profile')}>My profile</button><button onClick={() => go('wishlist')}>Saved items</button><button onClick={() => go('orders')}>Track orders</button>{isAdmin && <button onClick={() => go('admin')}>Admin dashboard</button>}</div><div className="footer-news"><h4>STAY IN THE LOOP</h4><p>Just the interesting stuff — new arrivals, fresh ideas and better essentials.</p><form onSubmit={event => { event.preventDefault(); notify('Newsletter is a demo feature') }}><input type="email" placeholder="Email address" required aria-label="Footer newsletter email"/><button type="submit" aria-label="Subscribe"><Icon name="arrow" size={18}/></button></form></div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} AURAWIRE. DEVELOPMENT DEMO.</span><span>PHOTOGRAPHY VIA UNSPLASH</span><span>MADE TO FEEL DIFFERENT.</span></div></footer>

    {drawer && <div className="drawer-layer"><button className="drawer-backdrop" onClick={() => setDrawer(false)} aria-label="Close shopping bag"/><aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping bag"><div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Shopping bag <span>({cartCount})</span></h2></div><button className="drawer-close" onClick={() => setDrawer(false)} aria-label="Close bag"><Icon name="x" size={22}/></button></div>{detailedCart.length ? <><div className="drawer-items">{detailedCart.map(({ line, product }) => <div className="drawer-item" key={`${line.id}-${line.color}`}><Photo src={product.image} alt={product.name}/><div><strong>{product.name}</strong><small>{line.color}</small><span>{money(product.price)}</span><div className="drawer-qty"><button aria-label="Decrease" onClick={() => changeQty(line.id, line.color, -1)}><Icon name="minus" size={14}/></button>{line.qty}<button aria-label="Increase" onClick={() => changeQty(line.id, line.color, 1)}><Icon name="plus" size={14}/></button></div></div><button className="remove-item" aria-label="Remove item" onClick={() => void setCartQuantity(line.id, line.color, 0)}><Icon name="trash" size={17}/></button></div>)}</div><div className="drawer-bottom"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><p>{shipping ? `Delivery: ${money(shipping)}` : 'Complimentary delivery unlocked'}</p><button className="btn btn-dark" onClick={() => go('checkout')}>Continue to checkout <Icon name="arrow" size={18}/></button><button className="drawer-continue" onClick={() => setDrawer(false)}>Continue shopping</button></div></> : <div className="drawer-empty"><Icon name="bag" size={32}/><h3>Your bag is waiting.</h3><p>A few good choices are all it takes.</p><button className="btn btn-dark" onClick={() => shop()}>Explore products <Icon name="arrow" size={17}/></button></div>}</aside></div>}
    {notice && <div className="toast" role="status"><Icon name="check" size={17}/>{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="x" size={17}/></button></div>}
  </div>
}
