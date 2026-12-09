// Tailwind CSS 4: the PostCSS plugin lives in a separate package,
// prefixing and imports are built in, so autoprefixer and postcss-import are not needed.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
