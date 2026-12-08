// ==========================================
// API 404 AND GLOBAL ERROR HANDLERS
// ==========================================
//
// Every API response stays JSON ({ success, message }) even when a route
// does not exist or a handler throws. Internal details (stack traces,
// database messages) are logged on the server and never sent to clients.

export const CORS_REJECTION_MESSAGE = "Origin is not allowed by CORS.";

// Unknown /api/* routes.
export const apiNotFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found.",
  });
};

// Final error handler. Express recognises it by its four arguments.
// eslint-disable-next-line no-unused-vars
export const globalErrorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error?.message === CORS_REJECTION_MESSAGE) {
    return res.status(403).json({
      success: false,
      message: "Origin is not allowed.",
    });
  }

  // Errors raised by express.json() carry a "type" and a client status.
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Request body is not valid JSON.",
    });
  }

  if (error?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request body is too large.",
    });
  }

  const status = Number(error?.status || error?.statusCode);

  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return res.status(status).json({
      success: false,
      message: "The request could not be processed.",
    });
  }

  console.error(
    `Unhandled API error on ${req.method} ${req.originalUrl}:`,
    error,
  );

  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again later.",
  });
};
