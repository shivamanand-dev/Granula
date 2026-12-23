export class ApiError extends Error {
  constructor(
    message,
    { status = 0, code, details = [], requestId, cause } = {},
  ) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = Array.isArray(details) ? details : [];
    this.requestId = requestId;
  }
}
