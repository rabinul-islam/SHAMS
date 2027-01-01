const jwt = require('jsonwebtoken');

/**
 * Verifies Bearer JWT tokens and attaches the decoded user payload to `req.user`.
 *
 * @param {import('express').Request} req Express request.
 * @param {import('express').Response} res Express response.
 * @param {import('express').NextFunction} next Next middleware callback.
 */
function authenticateJwt(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Authentication token is required.' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-change-me');
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
}

/**
 * Creates an Express RBAC guard enforcing allowed role codes.
 *
 * @param {...string} allowedRoles Role codes permitted to access the route.
 * @returns {import('express').RequestHandler} Express middleware handler.
 */
function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Insufficient permissions for this resource.' });
    }
    return next();
  };
}

module.exports = { authenticateJwt, requireRoles };
