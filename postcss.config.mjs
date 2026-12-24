// Tailwind CSS 4: плагин PostCSS живёт в отдельном пакете,
// префиксы и импорты встроены, поэтому autoprefixer и postcss-import не нужны.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
