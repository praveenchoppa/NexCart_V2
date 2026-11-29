import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from './api';
import { useSession } from './session';
import { Notice, useAction } from './ui';

export function AuthPage({ register = false }) {
  const { signIn, user } = useSession();
  const action = useAction();
  const navigate = useNavigate();
  const location = useLocation();
  if (user) return <Navigate to="/catalog" replace />;

  function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    action.run(async () => {
      if (register) {
        await authApi.register(body);
        navigate('/login', { replace: true, state: { registered: true } });
      } else {
        const result = await authApi.login(body);
        signIn(result.token);
        navigate(location.state?.from || '/catalog', { replace: true });
      }
    });
  }

  return <main className="shell authPage"><section className="authSide"><p className="eyebrow">NexCart marketplace</p><h1>Good finds.<br/>Closer to campus.</h1><p>Find student essentials, give your listings a new home, and talk directly with sellers.</p></section>
    <section className="panel authForm"><h2>{register ? 'Create your account' : 'Welcome back'}</h2>
      <Notice notice={action.notice || (location.state?.registered ? { message: 'Account created. Sign in to continue.' } : null)}/>
      <form onSubmit={submit}>
        {register && <label>Name<input name="name" required maxLength={100} autoComplete="name"/></label>}
        <label>Email<input name="email" type="email" required autoComplete="email"/></label>
        <label>Password<input name="password" type="password" required minLength={6} maxLength={100} autoComplete={register ? 'new-password' : 'current-password'}/></label>
        <button disabled={action.pending}>{action.pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
      </form>
      <p>{register ? 'Already have an account? ' : 'New to NexCart? '}<Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
    </section></main>;
}
