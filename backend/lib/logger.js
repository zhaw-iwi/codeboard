/**
 * Logs an error with what failed
 * @param message what failed
 * @param err the error or the reason
 */
const logError = (message, err) => console.error(`${new Date().toISOString()} ${message}:`, err);

/**
 * Logs an error of a request with its route and user; without the query, it can contain the LTI nonce
 * @param req
 * @param err
 */
const logRequestError = (req, err) =>
  logError(`${req.method} ${req.originalUrl?.split('?')[0]} (user ${req.user?.id ?? '-'})`, err);

module.exports = {
  logError,
  logRequestError,
};
