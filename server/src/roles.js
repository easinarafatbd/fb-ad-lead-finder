// Which work this process does (index.js sets it).
//   'all'    one process does everything (the default, and every test)
//   'engine' the background work: server reader, Ad Library collector, credits, notifications, janitor
//   'web'    answers the dashboard and the extensions; no background work — that runs in the engine only once
// With WEB_PROCESSES=N in the environment, index.js starts one engine and N web processes (all on the same port).
let role = 'all';
export const setRole = (r) => {
  role = r;
};
export const getRole = () => role;
export const isEngine = () => role !== 'web';
