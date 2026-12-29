// Settings for Vite, with a lock on the dev server: it serves private/ as well.
const THIS_COMPUTER_ONLY = [undefined, false, "localhost", "127.0.0.1", "::1"];

const notOnTheNetwork = {
  name: "not-on-the-network",
  apply: (_, { command, isPreview }) => command === "serve" && !isPreview,
  configResolved({ server }) {
    if (server.middlewareMode || !THIS_COMPUTER_ONLY.includes(server.host)) throw new Error("The dev server also serves the private/ folder and so may not be on the network. To look on your phone, run: yarn build, and then: yarn vite preview --host");
  },
};

// base "./" lets the site also work in a subfolder, as on GitHub Pages
export default { base: "./", plugins: [notOnTheNetwork], build: { target: "es2022", chunkSizeWarningLimit: 900 } };
