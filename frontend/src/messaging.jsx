import { useEffect, useState } from 'react';
import { Client } from '@stomp/stompjs';
import { Link, NavLink, useLocation, useParams } from 'react-router-dom';
import { Send } from 'lucide-react';
import { allPages } from './api';
import { useSession } from './session';
import { Empty, Load, Notice, Pager, Title, date, useLoad } from './ui';

function useChat(id, token, api) {
  const [state, setState] = useState({ connection: 'Connecting', messages: [], historyLoading: true });
  const [client, setClient] = useState(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const messages = new Map();
    const emit = fields => {
      if (!controller.signal.aborted) setState(previous => ({ ...previous, ...fields }));
    };
    const merge = batch => {
      batch.forEach(message => messages.set(message.id, message));
      emit({ messages: [...messages.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id) });
    };
    async function refreshHistory() {
      emit({ historyError: null, historyLoading: true });
      try { merge(await allPages((params, signal) => api.conversations.history(id, params, signal), controller.signal)); }
      catch (error) { if (!controller.signal.aborted) emit({ historyError: error.message }); }
      finally { emit({ historyLoading: false }); }
    }
    const broker = new URL('/ws', window.location.href);
    broker.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new Client({
      brokerURL: broker.href,
      connectHeaders: { Authorization: 'Bearer ' + token },
      reconnectDelay: 3000,
      connectionTimeout: 8000,
      onConnect() {
        if (controller.signal.aborted) return;
        socket.subscribe('/topic/conversations/' + id, frame => {
          try {
            const message = JSON.parse(frame.body);
            if (String(message.conversationId) === id) merge([message]);
          } catch { emit({ error: 'A message could not be read.' }); }
        });
        emit({ connection: 'Connected', error: null });
        refreshHistory();
      },
      onStompError() { emit({ connection: 'Disconnected', error: 'Chat was rejected by the server. Check your session and conversation access.' }); },
      onWebSocketClose() { emit({ connection: 'Reconnecting' }); },
    });
    setState({ connection: 'Connecting', messages: [], historyLoading: true, retryHistory: refreshHistory });
    setClient(socket);
    refreshHistory();
    socket.activate();
    return () => { controller.abort(); void socket.deactivate(); };
  }, [id, token, api]);

  function send(content) {
    if (!client?.connected) return false;
    client.publish({ destination: '/app/chat.send', body: JSON.stringify({ conversationId: Number(id), content }) });
    return true;
  }

  return { ...state, send };
}

function Chat({ id, conversation }) {
  const { api, token, user } = useSession();
  const chat = useChat(id, token, api);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState(null);
  return <section className="panel chat"><div className="row spread"><h2>{conversation?.productName || 'Conversation #' + id}</h2><span className="badge" role="status">{chat.connection}</span></div>
    {chat.historyError && <div><Notice notice={{ error: true, message: chat.historyError }}/><button className="secondary" onClick={chat.retryHistory}>Retry history</button></div>}
    <Notice notice={chat.error || sendError ? { error: true, message: chat.error || sendError } : null}/>
    <div className="messages" role="log" aria-label="Message history">
      {chat.historyLoading && !chat.messages.length && <p className="muted" role="status">Loading history?</p>}
      {!chat.historyLoading && !chat.messages.length && !chat.historyError && <p className="muted">No messages yet.</p>}
      {chat.messages.map(message => <article className="bubble" key={message.id}>
        <div className="row spread"><strong>{message.senderName}</strong><time dateTime={message.createdAt}>{date(message.createdAt)}</time></div><p>{message.content}</p>
      </article>)}
    </div>
    <form className="row bottom chatForm" onSubmit={event => {
      event.preventDefault();
      if (!draft.trim()) return;
      try {
        if (!chat.send(draft.trim())) throw new Error('Chat is reconnecting. Please try again in a moment.');
        setDraft('');
        setSendError(null);
      } catch (error) { setSendError(error.message); }
    }}>
      <label>Message<textarea rows={2} maxLength={2000} required value={draft} onChange={event => setDraft(event.target.value)}/></label>
      <button disabled={chat.connection !== 'Connected' || !draft.trim()}><Send size={17}/> Send</button>
    </form>
    <p className="muted">Signed in as {user.email}</p>
  </section>;
}

export function Messages() {
  const { id } = useParams();
  const { api } = useSession();
  const { state } = useLocation();
  const [page, setPage] = useState(0);
  const conversations = useLoad(signal => api.conversations.list({ page, size: 10, sort: 'id,desc' }, signal), [api, page, id]);
  const conversation = conversations.data?.content.find(item => String(item.id) === id) ||
    (String(state?.conversation?.id) === id ? state.conversation : null);
  return <main className="shell"><Title eyebrow="Your account" title="Messages"/><div className="chatLayout">
    <aside className="panel inbox"><h2>Conversations</h2><Load state={conversations}>{result =>
      <>{result.content.map(item => <NavLink key={item.id} to={'/messages/' + item.id} state={{ conversation: item }}>
        <strong>{item.productName}</strong><span>{item.buyerName} · {item.sellerName}</span>
      </NavLink>)}{!result.content.length && <p className="muted">No conversations on this page.</p>}
      <Pager page={page} setPage={setPage} hasNext={!result.last}/></>
    }</Load></aside>
    {id ? <Chat key={id} id={id} conversation={conversation}/> : <Empty title="Choose a conversation"><p>Start a new conversation from a listing.</p><Link className="button secondary" to="/catalog">Browse listings</Link></Empty>}
  </div></main>;
}
