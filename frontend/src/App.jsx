import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LogOut, Menu, ShoppingBag, ShoppingCart, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSession } from './session';
import { AuthPage } from './auth';
import { Catalog, Home, ProductDetails } from './catalog';
import { Cart, OrderDetails, Orders } from './orders';
import { Dashboard, ListingEditor, Listings } from './seller';
import { CategoriesAdmin } from './admin';
import { Messages } from './messaging';
import { Empty } from './ui';

function Layout() {
  const { user, signOut } = useSession();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [location.pathname]);
  return <><a className="skipLink" href="#content">Skip to content</a>
    <header className="topbar"><div className="shell navWrap">
      <Link to="/" className="brand"><span className="brandIcon"><ShoppingBag size={21}/></span>Nex<span>Cart</span></Link>
      <button className="iconButton mobileMenu" type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
      <nav className={open ? 'navLinks open' : 'navLinks'} aria-label="Main navigation">
        <NavLink to="/catalog">Browse</NavLink>
        {user && <><NavLink to="/orders">Orders</NavLink><NavLink to="/messages">Messages</NavLink><NavLink to="/seller">Sell</NavLink>
          {user.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}</>}
        <div className="navActions">{user ? <><NavLink className="cartLink" to="/cart"><ShoppingCart size={18}/> Cart</NavLink><button className="secondary" onClick={signOut}><LogOut size={16}/> Sign out</button></>
          : <><NavLink to="/login">Sign in</NavLink><Link className="button" to="/register">Create account</Link></>}</div>
      </nav>
    </div></header>
    <div id="content" className="siteContent" tabIndex={-1}><Outlet/></div>
    <footer><div className="shell row spread"><Link to="/" className="brand">Nex<span>Cart</span></Link><span>Student marketplace</span><Link to="/catalog">Browse listings</Link></div></footer>
  </>;
}

function Guard({ admin = false }) {
  const { user } = useSession();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }}/>;
  if (admin && user.role !== 'ADMIN') return <main className="shell"><Empty title="Administrator access required"><Link to="/catalog">Return to catalog</Link></Empty></main>;
  return <Outlet/>;
}

export function App() {
  return <Routes><Route element={<Layout/>}>
    <Route index element={<Home/>}/><Route path="login" element={<AuthPage key="login"/>}/><Route path="register" element={<AuthPage register key="register"/>}/>
    <Route element={<Guard/>}>
      <Route path="catalog" element={<Catalog/>}/><Route path="products/:id" element={<ProductDetails/>}/>
      <Route path="cart" element={<Cart/>}/><Route path="orders" element={<Orders/>}/>
      <Route path="orders/:id" element={<OrderDetails/>}/><Route path="orders/:id/placed" element={<OrderDetails placed/>}/>
      <Route path="messages" element={<Messages/>}/><Route path="messages/:id" element={<Messages/>}/>
      <Route path="seller" element={<Dashboard/>}/><Route path="seller/listings" element={<Listings/>}/>
      <Route path="seller/listings/new" element={<ListingEditor key="create"/>}/><Route path="seller/listings/:id/edit" element={<ListingEditor key="edit"/>}/>
      <Route path="seller/orders" element={<Orders mode="seller" key="seller"/>}/>
    </Route>
    <Route element={<Guard admin/>}>
      <Route path="admin" element={<Dashboard admin/>}/><Route path="admin/categories" element={<CategoriesAdmin/>}/>
      <Route path="admin/orders" element={<Orders mode="admin" key="admin"/>}/><Route path="admin/products" element={<Listings admin key="admin"/>}/>
      <Route path="admin/products/:id/edit" element={<ListingEditor admin key="admin"/>}/>
    </Route>
    <Route path="*" element={<main className="shell"><Empty title="Page not found"><Link className="button" to="/">Return home</Link></Empty></main>}/>
  </Route></Routes>;
}

