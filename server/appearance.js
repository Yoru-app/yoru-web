// При регистрации сохраняем только настройки интерфейса. Изменения администратора
// не должны менять вид главной у уже зарегистрированных пользователей.
const rows = ['continue', 'newEps', 'ongoing', 'recs', 'fresh', 'anons', 'missedTv', 'missedMovies', 'catchUpTv', 'catchUpMovies'];
const patterns = ['dots', 'grid', 'diagonal', 'diamonds', 'ornament', 'lunar', 'fans', 'rosette', 'crosses'];
const flag = (value, fallback) => typeof value === 'boolean' ? value : fallback;
const choice = (value, options) => options.includes(value) ? value : options[0];

module.exports = function appearance(input = {}) {
  const home = input.home || {};
  const width = Number(input.contentWidth);
  return {
    theme: choice(input.theme, ['yoru-web-new', 'web']),
    colorScheme: choice(input.colorScheme, ['dark', 'light']),
    contentWidth: Number.isInteger(width) && width >= 960 && width <= 3840 ? String(width) : 'full',
    menu: choice(input.menu, ['h', 'full']),
    navLabels: flag(input.navLabels, false),
    metadataIcons: flag(input.metadataIcons, true),
    patternBackground: flag(input.patternBackground, true),
    backgroundPattern: choice(input.backgroundPattern, patterns),
    patternOutsideContent: flag(input.patternOutsideContent, false),
    animationMode: choice(input.animationMode, ['full', 'simple']),
    hoverMode: choice(input.hoverMode, ['cards', 'classic']),
    titleLogo: flag(input.titleLogo, true),
    heroPicker: choice(input.heroPicker, ['dots', 'banners']),
    heroLogo: flag(input.heroLogo, true),
    bannerFit: choice(input.bannerFit, ['blur', 'stretch']),
    bannerAlign: choice(input.bannerAlign, ['right', 'center']),
    rowsMode: choice(input.rowsMode, ['scroll', 'page', 'expand']),
    home: {
      heroOn: flag(home.heroOn, true),
      hero: rows.includes(home.hero) ? home.hero : 'ongoing',
      metaOnHover: flag(home.metaOnHover, false),
      titlesOnPoster: flag(home.titlesOnPoster, false),
      rows: Object.fromEntries(rows.map(key => [key, flag(home.rows?.[key], true)])),
    },
  };
};
