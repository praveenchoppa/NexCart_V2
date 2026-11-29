export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function request(path, { method = 'GET', body, token, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch('/api' + path, {
      method, headers, signal,
      body: body === undefined || multipart ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'Could not reach NexCart. Check your connection and retry.');
  }
  const raw = await response.text();
  let data;
  if (raw && response.headers.get('content-type')?.includes('json')) {
    try { data = JSON.parse(raw); } catch { /* Handled as an invalid response below. */ }
  }
  if (!response.ok) {
    if (response.status === 401 && token) {
      window.dispatchEvent(new CustomEvent('nexcart:unauthorized', { detail: token }));
    }
    throw new ApiError(response.status, data?.message ||
      ({ 401: 'Check your email and password or sign in again.', 403: 'You do not have access to this action.', 404: 'This resource could not be found.' }[response.status] ||
        'Request failed (' + response.status + ').'));
  }
  if (raw && data === undefined) throw new ApiError(response.status, 'The server returned an unexpected response.');
  return data;
}

export function query(params = {}) {
  const values = Object.entries(params ?? {}).filter(([, value]) => value !== '' && value != null);
  return values.length ? '?' + new URLSearchParams(values) : '';
}

export const authApi = {
  login: body => request('/auth/login', { method: 'POST', body }),
  register: body => request('/auth/register', { method: 'POST', body }),
};

export function createApi(token) {
  const get = (path, params, signal) => request(path + query(params), { token, signal });
  const write = (method, path, body) => request(path, { token, method, body });
  return {
    products: {
      list: (params, signal) => get('/products', params, signal),
      mine: (params, signal) => get('/products/my', params, signal),
      get: (id, signal) => get('/products/' + id, null, signal),
      images: (id, signal) => get('/products/' + id + '/images', null, signal),
      create: body => write('POST', '/products', body),
      update: (id, body) => write('PUT', '/products/' + id, body),
      remove: id => write('DELETE', '/products/' + id),
      upload: (id, file) => {
        const body = new FormData();
        body.append('image', file);
        return write('POST', '/products/' + id + '/images', body);
      },
      removeImage: (id, image) => write('DELETE', '/products/' + id + '/images/' + image),
    },
    categories: {
      list: (params, signal) => get('/categories', params, signal),
      get: (id, signal) => get('/categories/' + id, null, signal),
      create: body => write('POST', '/categories', body),
      update: (id, body) => write('PUT', '/categories/' + id, body),
      remove: id => write('DELETE', '/categories/' + id),
    },
    cart: {
      get: async signal => {
        try { return await get('/cart', null, signal); }
        catch (error) {
          if (error.status === 404) return { items: [], totalPrice: 0 };
          throw error;
        }
      },
      add: (productId, quantity) => write('POST', '/cart/items', { productId, quantity }),
      update: (id, quantity) => write('PUT', '/cart/items/' + id, { quantity }),
      remove: id => write('DELETE', '/cart/items/' + id),
    },
    orders: {
      list: (params, signal) => get('/orders', params, signal),
      seller: (params, signal) => get('/orders/seller', params, signal),
      admin: (params, signal) => get('/orders/admin', params, signal),
      get: (id, signal) => get('/orders/' + id, null, signal),
      checkout: () => write('POST', '/orders'),
      status: (id, status) => write('PUT', '/orders/' + id + '/status', { status }),
    },
    conversations: {
      list: (params, signal) => get('/conversations', params, signal),
      open: productId => write('POST', '/conversations', { productId }),
      history: (id, params, signal) => get('/conversations/' + id + '/messages', params, signal),
    },
  };
}

export async function allPages(load, signal) {
  const rows = [];
  let page = 0;
  let result;
  do {
    result = await load({ page, size: 50 }, signal);
    rows.push(...result.content);
    page++;
  } while (page < result.totalPages);
  return rows;
}
