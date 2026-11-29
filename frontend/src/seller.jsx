import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Boxes, ClipboardList, MessageCircle, Plus, ShoppingBag } from 'lucide-react';
import { allPages } from './api';
import { useSession } from './session';
import { Badge, Confirm, Empty, Load, Notice, Pager, Title, money, useAction, useLoad } from './ui';

export function Dashboard({ admin = false }) {
  const cards = admin ? [
    ['/admin/categories', Boxes, 'Categories', 'Manage marketplace categories.'],
    ['/admin/orders', ClipboardList, 'All orders', 'Review orders and update fulfilment.'],
    ['/admin/products', ShoppingBag, 'Products', 'Maintain marketplace listings.'],
  ] : [
    ['/seller/listings', Boxes, 'My listings', 'Create and manage your listings.'],
    ['/seller/orders', ClipboardList, 'Seller orders', 'Review orders for your products.'],
    ['/messages', MessageCircle, 'Messages', 'Talk with buyers and sellers.'],
  ];
  return <main className="shell"><Title eyebrow="NexCart" title={admin ? 'Admin dashboard' : 'Seller dashboard'}>
    {!admin && <Link className="button" to="/seller/listings/new"><Plus size={18}/> New listing</Link>}
  </Title><div className="features">{cards.map(([path, Icon, title, description]) => <Link to={path} key={path}><Icon/><h2>{title}</h2><p>{description}</p></Link>)}</div></main>;
}

export function Listings({ admin = false }) {
  const { api } = useSession();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const action = useAction();
  const results = useLoad(signal => api.products[admin ? 'list' : 'mine']({ page, size: 10, sort: 'id,desc' }, signal), [api, page, admin]);
  const base = admin ? '/admin/products' : '/seller/listings';
  return <main className="shell"><Title eyebrow={admin ? 'Administration' : 'Seller workspace'} title={admin ? 'Manage products' : 'My listings'}>
    {!admin && <Link className="button" to={base + '/new'}><Plus size={18}/> New listing</Link>}
  </Title><Notice notice={action.notice}/>
  <Load state={results}>{result => <>{result.content.length ? <div className="panel">{result.content.map(p => <div className="manageLine" key={p.id}>
    <div><Link to={'/products/' + p.id}><strong>{p.name}</strong></Link><p className="muted">{p.categoryName} · {money(p.price)} · {p.stock} in stock</p></div>
    <Badge status={p.status}/><div className="row"><Link className="button secondary" to={base + '/' + p.id + '/edit'}>Edit</Link>
    <button className="secondary" disabled={action.pending} onClick={() => setSelected(p)}>Delete</button></div>
  </div>)}</div> : <Empty title="No listings on this page"/>}<Pager page={page} setPage={setPage} hasNext={!result.last}/></>}</Load>
  {selected && <Confirm title="Delete listing?" button="Delete listing" close={() => setSelected(null)} pending={action.pending} accept={() => action.run(async () => {
    try { await api.products.remove(selected.id); results.reload(); } finally { setSelected(null); }
  }, 'Listing deleted.')}><p>{selected.name} will be removed if it has no dependent records.</p></Confirm>}</main>;
}

function ListingFields({ product, categories, submit, pending }) {
  return <form className="formGrid" onSubmit={event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    submit({ ...values, price: Number(values.price), stock: Number(values.stock), categoryId: Number(values.categoryId), ...(product ? { version: product.version } : {}) });
  }}>
    <label>Product name<input name="name" required maxLength={100} defaultValue={product?.name}/></label>
    <label>Category<select name="categoryId" required defaultValue={categories.find(c => c.name === product?.categoryName)?.id || ''}>
      <option value="">Select a category</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Price<input name="price" type="number" step="0.01" min="0.01" max="99999999.99" required defaultValue={product?.price}/></label>
    <label>Stock<input name="stock" type="number" min="0" max="2147483647" required defaultValue={product?.stock ?? 1}/></label>
    <label>Visibility<select name="status" defaultValue={product?.status || 'ACTIVE'}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="DISCONTINUED">Discontinued</option></select></label>
    <label className="full">Description<textarea name="description" maxLength={1000} rows={5} defaultValue={product?.description || ''}/></label>
    <div className="full"><button disabled={pending || categories.length === 0}>{pending ? 'Saving…' : product ? 'Save changes' : 'Create listing'}</button></div>
  </form>;
}

function ImageEditor({ id }) {
  const { api } = useSession();
  const images = useLoad(signal => api.products.images(id, signal), [api, id]);
  const [selected, setSelected] = useState(null);
  const action = useAction();
  return <section className="panel imageEditor"><h2>Listing images</h2>
    <Notice notice={action.notice}/>
    <form className="row bottom" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const file = new FormData(form).get('image');
      action.run(async () => { const result = await api.products.upload(id, file); images.updateData(previous => [...previous, result]); form.reset(); }, 'Image uploaded.');
    }}><label>Image<input name="image" type="file" accept="image/*" required/></label><button disabled={action.pending || !images.data}>Upload</button></form>
    <Load state={images}>{rows => rows.length ? <div className="images">{rows.map(image => <div key={image.id}><img src={image.imageUrl} alt="Listing photo"/>
      <button className="secondary" onClick={() => setSelected(image)} disabled={action.pending}>Delete image</button></div>)}</div> : <p className="muted">No listing images yet.</p>}</Load>
    {selected && <Confirm title="Delete image?" pending={action.pending} close={() => setSelected(null)} accept={() => action.run(async () => {
      try { await api.products.removeImage(id, selected.id); images.updateData(previous => previous.filter(image => image.id !== selected.id)); } finally { setSelected(null); }
    }, 'Image deleted.')}><p>The uploaded image will be removed from this listing.</p></Confirm>}
  </section>;
}

export function ListingEditor({ admin = false }) {
  const { id } = useParams();
  const { api } = useSession();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(null);
  const action = useAction();
  const categories = useLoad(signal => allPages(api.categories.list, signal), [api]);
  const listing = useLoad(signal => id ? api.products.get(id, signal) : null, [api, id]);
  const base = admin ? '/admin/products' : '/seller/listings';
  return <main className="shell narrow"><Link className="back" to={base}>Return to listings</Link><Title eyebrow={admin ? 'Administration' : 'Seller workspace'} title={id ? 'Edit listing' : 'Create a listing'}/>
    <Notice notice={action.notice}/>
    {action.notice?.error?.status === 400 && action.notice.message.includes('version') && <button className="secondary" disabled={action.pending} onClick={() => { setSaved(null); listing.reload(); }}>Reload listing and review stock</button>}
    <Load state={listing}>{original => <Load state={categories}>{rows => {
      const product = String(saved?.id) === id ? saved : original;
      return <><section className="panel">
        {rows.length === 0 && <p>No categories are available. A category is required before creating a listing.</p>}
        <ListingFields key={product?.version ?? 'new'} product={product} categories={rows} pending={action.pending} submit={body => action.run(async () => {
          if (id) setSaved(await api.products.update(id, body));
          else { const result = await api.products.create(body); navigate(base + '/' + result.id + '/edit', { replace: true, state: { created: true } }); }
        }, 'Listing saved.')}/>
      </section>{id && <ImageEditor key={id} id={id}/>}</>;
    }}</Load>}</Load></main>;
}
