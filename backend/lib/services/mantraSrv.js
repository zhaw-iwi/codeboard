/**
 * Created by Martin on 14/07/14.
 *
 * Calls Mantra, the server that compiles and runs the student code.
 */
const config = require('../config/config.js');

// ids come from the client, encoded so they can't change the path
const mantraUrl = (...ids) => `${config.mantra.url}:${config.mantra.port}/${ids.map(encodeURIComponent).join('/')}`;

/**
 * Posts to Mantra.
 * @param {String} url
 * @param {String} [mantraNode] load balancer node that holds the container, sent as cookie
 * @param {Object} [body] JSON payload
 * @returns {Promise<{body: Object, cookies: String[]}>} the JSON answer and the set-cookie headers;
 *   rejects with an error that has Mantra's statusCode and msg as message
 */
const postToMantra = async (url, mantraNode, body) => {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (mantraNode) headers.Cookie = `${config.mantra.cookieName}=${mantraNode}`;

  const res = await fetch(url, { method: 'POST', headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  const isJson = Boolean(text) && Boolean(res.headers.get('content-type')?.includes('application/json'));
  const data = isJson ? JSON.parse(text) : undefined;

  if (!res.ok) {
    const error = new Error(data?.msg);
    error.statusCode = res.status;
    throw error;
  }
  return { body: data, cookies: res.headers.getSetCookie() };
};

/**
 * Splits "<mantraNode>~<mantraId>"; an id without node gets mantraNode ''.
 * @param {String} id
 * @returns {{mantraId: String, mantraNode: String}}
 */
const splitMantraId = (id) => {
  if (!id) return { mantraId: '', mantraNode: '' };

  const parts = id.split('~');
  if (parts.length === 2) return { mantraId: parts[1], mantraNode: parts[0] };
  return { mantraId: id, mantraNode: '' };
};

// load balancer cookie "<cookieName>=<mantraNode>~…"
const getMantraNode = (cookies) => {
  const cookie = cookies.findLast((c) => c.startsWith(`${config.mantra.cookieName}=`));
  const value = cookie?.split('=')[1] ?? '';
  return value.includes('~') ? value.split('~')[0] : '';
};

/**
 * Sends an action (compile, run, test …) to Mantra.
 * @param data payload with data.action; data.id is "<mantraNode>~<mantraId>", "<mantraId>" or empty
 * @returns {Promise<Object>} without stream { id, output, compilationError, compilationOutputArray },
 *   with stream { id, streamUrl, startUrl, stopUrl }
 */
const executeCommand = async (data) => {
  const { mantraId, mantraNode } = splitMantraId(data.id);
  const { body, cookies } = await postToMantra(mantraUrl(mantraId), mantraNode, data);
  const resNode = getMantraNode(cookies);
  const payload = { id: resNode ? `${resNode}~${body.id}` : body.id };

  if (body.stream === false) {
    payload.output = body.output;
    // submissions compile and run in one action
    if ('compilationError' in body) {
      payload.compilationError = body.compilationError;
      payload.compilationOutputArray = body.compilationOutputArray;
    }
  } else {
    payload.streamUrl = config.codeboard.wsHostname + body.stream.pathname + body.stream.search;
    payload.startUrl = '/api/startContainer' + body.start.pathname;
    payload.stopUrl = '/api/stopContainer' + body.stop.pathname;

    if (resNode) {
      payload.streamUrl += '&mantra=' + resNode;
      payload.startUrl += '?mantra=' + resNode;
      payload.stopUrl += '?mantra=' + resNode;
    }
  }

  return payload;
};

/**
 * Starts or stops a streamed container.
 * @param {String} requestUrl the start/stop url of the payload; its ?mantra= is the node
 * @param {String} mantraId
 * @param {String} containerId
 * @param {String} action 'start' or 'stop'
 * @returns {Promise<void>}
 */
const postContainerAction = async (requestUrl, mantraId, containerId, action) => {
  const mantraNode = new URL(requestUrl, 'http://codeboard').searchParams.get('mantra');
  await postToMantra(mantraUrl(mantraId, containerId, action), mantraNode);
};

const startContainer = (requestUrl, mantraId, containerId) =>
  postContainerAction(requestUrl, mantraId, containerId, 'start');

const stopContainer = (requestUrl, mantraId, containerId) =>
  postContainerAction(requestUrl, mantraId, containerId, 'stop');

module.exports = {
  executeCommand,
  startContainer,
  stopContainer,
};
