// Everything under /api goes to the server as it came, visitor's address included.
export default {
  fetch: (request, env) => env.API.fetch(request),
};
