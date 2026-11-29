import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Headphones, Search, ShoppingBag, Armchair, MessageCircle } from 'lucide-react';
import { allPages } from './api';
import { useSession } from './session';
import { Badge, Empty, Load, Notice, Pager, ProductCard, Title, money, useAction, useLoad } from './ui';

export function Home() {
  const { user, api } = useSession();
  const top = useLoad(signal => user ? api.products.list({ size: 8 }, signal) : [], [api, user]);
  const [term, setTerm] = useState('');
  const navigate = useNavigate();
  return <main className="shell">
    <section className="hero">
      <div className="heroCopy"><p className="eyebrow">The student marketplace</p><h1>Find what you need.<br/><em>Pass on what you don’t.</em></h1>
        <p>Shop student essentials, list what you no longer use, and connect with sellers directly.</p>
        <form className="heroSearch" onSubmit={event => { event.preventDefault(); navigate('/catalog' + (term.trim() ? '?' + new URLSearchParams({ name: term.trim() }) : '')); }}>
          <Search size={21} aria-hidden="true"/><input aria-label="Search marketplace" placeholder="Search textbooks, tech, furniture…" value={term} onChange={event => setTerm(event.target.value)}/><button>Search</button>
        </form>
      </div>
      <div className="heroArt" aria-hidden="true"><div className="orbit"></div><div className="artTile books"><BookOpen/></div><div className="artTile audio"><Headphones/></div><div className="artTile chair"><Armchair/></div><div className="artTile bag"><ShoppingBag/></div></div>
    </section>
    <section className="homeSection"><div className="row spread"><h2>{user ? 'From the marketplace' : 'Explore NexCart'}</h2><Link className="button secondary" to="/catalog">Browse catalog</Link></div>
      {user ? <Load state={top}>{result => { const products = result.content.filter(p => p.status === 'ACTIVE'); return products.length ? <div className="grid">{products.map(p => <ProductCard key={p.id} product={p}/>)}</div> : <Empty title="No active listings on this page"/>; }}</Load>
        : <div className="features"><Link to="/catalog"><ShoppingBag/><h3>Shop the catalog</h3><p>Search listings and find what fits your budget.</p></Link><Link to="/seller/listings/new"><BookOpen/><h3>List an item</h3><p>Set your price and manage your own listings.</p></Link><Link to="/messages"><MessageCircle/><h3>Message sellers</h3><p>Ask questions before placing an order.</p></Link></div>}
    </section>
  </main>;
}

export function Catalog() {
  const { api } = useSession();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 0;
  const filters = { name: params.get('name') || '', categoryId: params.get('categoryId') || '', minPrice: params.get('minPrice') || '', maxPrice: params.get('maxPrice') || '', sort: params.get('sort') || 'id,desc' };
  const categories = useLoad(signal => allPages(api.categories.list, signal), [api]);
  const listings = useLoad(signal => api.products.list({ ...filters, page, size: 12 }, signal), [api, params.toString()]);
  return <main className="shell"><Title eyebrow="Marketplace" title="Browse listings"/>
    <Load state={categories}>{rows => <form className="filters panel" key={JSON.stringify(filters)} onSubmit={event => {
      event.preventDefault();
      const values = new URLSearchParams(new FormData(event.currentTarget));
      for (const [key, value] of [...values]) if (!value) values.delete(key);
      setParams(values);
    }}>
      <label>Search<input name="name" defaultValue={filters.name} placeholder="Product name"/></label>
      <label>Category<select name="categoryId" defaultValue={filters.categoryId}><option value="">All categories</option>{rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label>Min price<input type="number" name="minPrice" min="0" step="0.01" defaultValue={filters.minPrice}/></label>
      <label>Max price<input type="number" name="maxPrice" min="0" step="0.01" defaultValue={filters.maxPrice}/></label>
      <label>Sort<select name="sort" defaultValue={filters.sort}><option value="id,desc">Recently listed</option><option value="price,asc">Price low to high</option><option value="price,desc">Price high to low</option><option value="name,asc">Name A–Z</option></select></label>
      <button>Apply filters</button>
    </form>}</Load>
    <Load state={listings}>{result => {
      const visible = result.content.filter(p => p.status === 'ACTIVE');
      return <>{visible.length ? <div className="grid">{visible.map(p => <ProductCard key={p.id} product={p}/>)}</div> : <Empty title="No active listings on this page"><p>Try different filters or browse the next page.</p></Empty>}
        <Pager page={page} hasNext={!result.last} setPage={next => setParams(previous => { const values = new URLSearchParams(previous); values.set('page', next); return values; })}/></>;
    }}</Load></main>;
}

function ProductGallery({ product }) {
  const { api } = useSession();
  const images = useLoad(signal => api.products.images(product.id, signal), [api, product.id]);
  return <Load state={images}>{rows => rows.length ? (
    <div className="detailGallery" aria-label="Product photos">
      {rows.map((image, index) => <img key={image.id} src={image.imageUrl}
        alt={product.name + ' photo ' + (index + 1)} loading={index ? 'lazy' : 'eager'}/>)}
    </div>
  ) : <div className="productVisual" aria-label="No product photos"><ShoppingBag size={76} aria-hidden="true"/></div>}</Load>;
}

export function ProductDetails() {
  const { id } = useParams();
  const { api } = useSession();
  const navigate = useNavigate();
  const listing = useLoad(signal => api.products.get(id, signal), [api, id]);
  const action = useAction();
  return <main className="shell"><Link className="back" to="/catalog">Browse listings</Link><Load state={listing}>{p => <div className="detail">
    <ProductGallery key={p.id} product={p}/>
    <section><p className="eyebrow">{p.categoryName}</p><h1>{p.name}</h1>
      <div className="row"><Badge status={p.status}/><span>{p.stock ? p.stock + ' in stock' : 'Out of stock'}</span></div>
      <p className="detailPrice">{money(p.price)}</p><p className="description">{p.description || 'No description provided.'}</p>{p.sellerName && <p>Listed by <strong>{p.sellerName}</strong></p>}
      <Notice notice={action.notice}/>
      <form className="row bottom" onSubmit={event => { event.preventDefault(); const qty = Number(new FormData(event.currentTarget).get('quantity')); action.run(() => api.cart.add(p.id, qty), 'Added to your cart.'); }}>
        <label>Quantity<input className="quantity" type="number" name="quantity" required min={1} max={p.stock || 1} defaultValue={1} disabled={p.status !== 'ACTIVE' || !p.stock}/></label>
        <button disabled={action.pending || p.status !== 'ACTIVE' || !p.stock}>Add to cart</button>
      </form>
      {p.sellerId && <button className="secondary" disabled={action.pending} onClick={() => action.run(async () => {
        const conversation = await api.conversations.open(p.id);
        navigate('/messages/' + conversation.id, { state: { conversation } });
      })}>Message seller</button>}
    </section></div>}</Load></main>;
}
