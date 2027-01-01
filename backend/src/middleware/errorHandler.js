/**
 * Express error-handling middleware that formats thrown errors as JSON responses.
 *
 * @param {Error & { statusCode?: number }} err Error instance.
 * @param {import('express').Request} req Express request.
 * @param {import('express').Response} res Express response.
 * @param {import('express').NextFunction} next Next middleware callback.
 */
function errorHandler(err, req, res, next) {
  const statusCode = Number(err.statusCode || 500);
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'An unexpected error occurred.';

  if (statusCode >= 500) {
    console.error(`[SHAMS ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  res.status(statusCode).json({
    error: true,
    statusCode,
    message,
  });
}

module.exports = { errorHandler };
