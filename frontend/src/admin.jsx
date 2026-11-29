import { useState } from 'react';
import { useSession } from './session';
import { Confirm, Empty, Load, Notice, Pager, Title, useAction, useLoad } from './ui';

export function CategoriesAdmin() {
  const { api } = useSession();
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [revision, reset] = useState(0);
  const action = useAction();
  const results = useLoad(signal => api.categories.list({ page, size: 10 }, signal), [api, page]);

  return <main className="shell"><Title eyebrow="Administration" title="Categories"/><Notice notice={action.notice}/>
    <div className="manageLayout"><div><Load state={results}>{result => <>
      {result.content.length ? <section className="panel">{result.content.map(category => <div className="manageLine" key={category.id}>
        <div><strong>{category.name}</strong><p className="muted">{category.description}</p></div>
        <div className="row"><button className="secondary" disabled={action.pending} onClick={() => setEditing(category)}>Edit</button>
          <button className="secondary" disabled={action.pending} onClick={() => setDeleting(category)}>Delete</button></div>
      </div>)}</section> : <Empty title="No categories on this page"/>}
      <Pager page={page} setPage={setPage} hasNext={!result.last}/></>}</Load></div>
    <section className="panel"><h2>{editing ? 'Edit category' : 'Create category'}</h2>
      <form key={editing?.id || revision} onSubmit={event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        action.run(async () => {
          if (editing) await api.categories.update(editing.id, values);
          else await api.categories.create(values);
          setEditing(null);
          reset(value => value + 1);
          results.reload();
        }, editing ? 'Category updated.' : 'Category created.');
      }}>
        <label>Name<input name="name" required maxLength={100} defaultValue={editing?.name}/></label>
        <label>Description<textarea name="description" maxLength={500} rows={4} defaultValue={editing?.description || ''}/></label>
        <div className="row"><button disabled={action.pending}>{editing ? 'Save category' : 'Create category'}</button>
          {editing && <button type="button" className="secondary" disabled={action.pending} onClick={() => setEditing(null)}>Cancel edit</button>}</div>
      </form>
    </section></div>
    {deleting && <Confirm title="Delete category?" button="Delete category" pending={action.pending} close={() => setDeleting(null)} accept={() => action.run(async () => {
      try { await api.categories.remove(deleting.id); if (editing?.id === deleting.id) setEditing(null); results.reload(); }
      finally { setDeleting(null); }
    }, 'Category deleted.')}><p>{deleting.name} can be deleted if no listings use it.</p></Confirm>}
  </main>;
}
