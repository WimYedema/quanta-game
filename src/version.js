/* Quanta — the version shown on screen (menu, and faintly in the corner while playing), so you can tell whether a change has arrived.
   Bump it with every change that ships; index.html and editor.html load the scripts with ?v=<version>, so a browser cannot mix old and new files. */
(function (root) { root.Quanta = Object.assign(root.Quanta || {}, { version: '0.17.0', versionDate: '2026-12-24' }); })(typeof window !== 'undefined' ? window : globalThis);
