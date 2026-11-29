import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSession } from './session';
import { Badge, Confirm, Empty, Load, Notice, Pager, Title, date, money, useAction, useLoad } from './ui';

function CartLine({ item, action, update, remove }) {
  return <div className="cartLine"><div><Link to={'/products/' + item.productId}><strong>{item.productName}</strong></Link><p className="muted">{money(item.price)} each</p></div>
    <form className="row bottom" onSubmit={event => { event.preventDefault(); update(Number(new FormData(event.currentTarget).get('quantity'))); }}>
      <label>Quantity<input className="quantity" name="quantity" type="number" min={1} required defaultValue={item.quantity}/></label>
      <button className="secondary" disabled={action.pending}>Update</button>
    </form>
    <strong>{money(item.subtotal)}</strong><button className="secondary" disabled={action.pending} onClick={remove}>Remove</button></div>;
}

export function Cart() {
  const { api } = useSession();
  const navigate = useNavigate();
  const cart = useLoad(signal => api.cart.get(signal), [api]);
  const action = useAction();
  const [confirm, setConfirm] = useState(null);
  return <main className="shell"><Title eyebrow="Marketplace" title="Your cart"/><Notice notice={action.notice}/><Load state={cart}>{data =>
    data.items.length ? <div className="cartLayout"><section className="panel">{data.items.map(item => <CartLine key={item.itemId} item={item} action={action}
      update={quantity => action.run(async () => { await api.cart.update(item.itemId, quantity); cart.reload(); }, 'Quantity updated.')}
      remove={() => setConfirm({ item })}/>)}</section>
      <aside className="panel summary"><h2>Order summary</h2><div className="row spread"><span>Total</span><strong>{money(data.totalPrice)}</strong></div><button disabled={action.pending} onClick={() => setConfirm({ checkout: true })}>Continue to checkout</button></aside></div>
    : <Empty title="Your cart is empty"><Link className="button" to="/catalog">Browse listings</Link></Empty>
  }</Load>
    {confirm && <Confirm title={confirm.checkout ? 'Place your order?' : 'Remove this item?'} close={() => setConfirm(null)} pending={action.pending}
      button={confirm.checkout ? 'Place order' : 'Remove item'} accept={() => action.run(async () => {
        try {
          if (confirm.checkout) {
            const order = await api.orders.checkout();
            navigate('/orders/' + order.orderId + '/placed', { replace: true, state: { order } });
          } else {
            await api.cart.remove(confirm.item.itemId);
            cart.reload();
          }
        } finally { setConfirm(null); }
      }, confirm.checkout ? undefined : 'Item removed.')}>
        {confirm.checkout ? <p>Availability and the final total are confirmed when you place the order.</p> : <p>{confirm.item.productName} will be removed from your cart.</p>}
    </Confirm>}
  </main>;
}

const transitions = { PLACED: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['SHIPPED', 'CANCELLED'], SHIPPED: ['DELIVERED'] };
export function OrderSummary({ order, expanded = false }) {
  return <article className="panel orderCard"><div className="row spread"><div><h2>Order #{order.orderId}</h2><p className="muted">{date(order.createdAt)}</p></div><Badge status={order.status}/></div>
    {(expanded ? order.items : []).map(item => <div className="orderLine row spread" key={item.itemId}>
      <div><strong>{item.productName}</strong><p className="muted">{item.quantity} × {money(item.price)}{item.sellerName && ' · ' + item.sellerName}</p></div><strong>{money(item.subtotal)}</strong>
    </div>)}
    <div className="row spread orderTotal"><span>Total</span><strong>{money(order.totalAmount)}</strong></div>
  </article>;
}

export function Orders({ mode = 'buyer' }) {
  const { api } = useSession();
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const action = useAction();
  const state = useLoad(signal => api.orders[mode === 'buyer' ? 'list' : mode]({ page, size: 10, sort: 'id,desc' }, signal), [api, page, mode]);
  function go(next) { setExpanded(null); setPage(next); }
  return <main className="shell"><Title eyebrow={mode === 'admin' ? 'Administration' : mode === 'seller' ? 'Seller workspace' : 'Your account'} title={{ buyer: 'My orders', seller: 'Seller orders', admin: 'All orders' }[mode]}/>
    {mode === 'seller' && <p className="muted">Each order shows the items and total for your listings.</p>}
    <Notice notice={action.notice}/>
    <Load state={state}>{result => <>{result.content.length ? <div className="stack">{result.content.map(order => <section key={order.orderId}>
      <OrderSummary order={order} expanded={expanded === order.orderId}/>
      <div className="row orderActions">{mode === 'buyer' ? <Link to={'/orders/' + order.orderId}>View order</Link> :
        <button className="secondary" aria-expanded={expanded === order.orderId} onClick={() => setExpanded(expanded === order.orderId ? null : order.orderId)}>{expanded === order.orderId ? 'Hide items' : 'View items'}</button>}
      {mode === 'admin' && (transitions[order.status] || []).map(status => <button className="secondary" key={status} disabled={action.pending}
        onClick={() => setConfirm({ order, status })}>Mark {status.toLowerCase()}</button>)}</div>
    </section>)}</div> : <Empty title="No orders on this page"/>}
    <Pager page={page} setPage={go} hasNext={!result.last}/></>}</Load>
    {confirm && <Confirm title={'Update order #' + confirm.order.orderId + '?'} close={() => setConfirm(null)} pending={action.pending} accept={() => action.run(async () => {
      try { await api.orders.status(confirm.order.orderId, confirm.status); state.reload(); } finally { setConfirm(null); }
    }, 'Order status updated.')}><p>New status: {confirm.status.toLowerCase()}.</p></Confirm>}
  </main>;
}

export function OrderDetails({ placed = false }) {
  const { id } = useParams();
  const { api } = useSession();
  const { state } = useLocation();
  const checkoutOrder = placed && String(state?.order?.orderId) === id ? state.order : null;
  const order = useLoad(signal => checkoutOrder || api.orders.get(id, signal), [api, id, checkoutOrder]);
  return <main className="shell"><Title eyebrow="Orders" title={placed ? 'Order placed' : 'Order details'}/>
    <Load state={order}>{result => <><OrderSummary order={result} expanded/><div className="row orderActions">
      <Link className="button" to="/orders">My orders</Link><Link className="button secondary" to="/catalog">Continue shopping</Link>
    </div></>}</Load></main>;
}
