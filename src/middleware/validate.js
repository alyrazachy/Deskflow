import { ZodError } from 'zod';

/**
 * validate({ body, query, params }) - parses the parts of the request with zod.
 * Parsed (typed, defaulted, stripped) values are stored in req.valid.*
 * (Express 5 makes req.query a read-only getter, so we do not overwrite it.)
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      req.valid = req.valid || {};
      for (const part of ['params', 'query', 'body']) {
        if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) return next(err);
      next(err);
    }
  };
}
