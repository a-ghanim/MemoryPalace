// the-memory-palace.pages.dev, the public address. Everything is answered by the memory-palace-api Worker, so this
// never has to be deployed again when Memory Palace changes. How it is put up: README.md, "The public address".
export default { fetch: (request, env) => env.API.fetch(request) };
