import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ShoppingBag, X } from 'lucide-react';

export function useLoad(loader, dependencies) {
  const [state, setState] = useState({ loading: true });
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    Promise.resolve().then(() => loader(controller.signal)).then(
      data => { if (!controller.signal.aborted) setState({ data }); },
      error => { if (!controller.signal.aborted) setState({ error }); },
    );
    return () => controller.abort();
  }, [...dependencies, revision]);
  return {
    ...state,
    reload: () => refresh(value => value + 1),
    updateData: update => setState(current => ({ ...current, data: update(current.data) })),
  };
}

export function useAction() {
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);
  async function run(task, message) {
    if (active.current) return;
    active.current = true;
    setPending(true);
    setNotice(null);
    try {
      await task();
      if (message) setNotice({ message });
    } catch (error) { setNotice({ message: error.message, error }); }
    finally { active.current = false; setPending(false); }
  }
  return { run, pending, notice };
}

export const money = value => new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
export const date = value => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
export const label = value => value?.toLowerCase().replaceAll('_', ' ');

export function Title({ eyebrow, title, children }) {
  return <header className="pageTitle"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1></div>{children}</header>;
}

export function Notice({ notice }) {
  if (!notice) return null;
  return <p className={'notice' + (notice.error ? ' error' : '')} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>;
}

export function Load({ state, children }) {
  if (state.loading) return <p className="loading" role="status">Loading…</p>;
  if (state.error) return <div className="panel"><Notice notice={{ error: true, message: state.error.message }} /><button className="secondary" onClick={state.reload}>Retry</button></div>;
  return children(state.data);
}

export function Empty({ title, children }) {
  return <div className="empty"><Package size={30} aria-hidden="true"/><h2>{title}</h2>{children}</div>;
}

export function Pager({ page, setPage, hasNext }) {
  if (page === 0 && !hasNext) return null;
  return <nav className="pagination" aria-label="Pagination"><button className="secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1}</span><button className="secondary" disabled={!hasNext} onClick={() => setPage(page + 1)}>Next</button></nav>;
}

export function Badge({ status }) {
  return <span className={'badge ' + (status || '').toLowerCase()}>{label(status)}</span>;
}

export function ProductCard({ product }) {
  return <Link className="productCard" to={'/products/' + product.id}>
    <div className="productVisual"><ShoppingBag size={42} aria-hidden="true"/></div>
    <div className="productInfo"><p className="muted">{product.categoryName}</p><h2>{product.name}</h2>
      <p>{product.sellerName && <span>{product.sellerName} · </span>}{product.stock ? product.stock + ' in stock' : 'Out of stock'}</p>
      <div className="row spread"><strong>{money(product.price)}</strong><Badge status={product.status}/></div>
    </div></Link>;
}

export function Confirm({ title, children, close, accept, pending, button = 'Confirm' }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <div className="row spread"><h2>{title}</h2><button className="iconButton" disabled={pending} onClick={close} aria-label="Close"><X size={20}/></button></div>
    <div className="dialogBody">{children}</div>
    <div className="row end"><button className="secondary" disabled={pending} onClick={close}>Back</button><button disabled={pending} onClick={accept}>{pending ? 'Working…' : button}</button></div>
  </dialog>;
}
